import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import { emit, emitTo } from '@tauri-apps/api/event';
import { inTauri } from './tauri';
import { findSticker, useAppStore } from './store';
import { STICKERS } from './stickers';
import { useOverlayRuntime } from './overlay-client';
import { EV } from '@/shared/protocol';
import { dispatchLanCommand } from './lan-command';
import type { OverlayCommand } from '@/shared/protocol';
export interface LanAddress { ip: string; port: number; name: string; primary: boolean; virtual: boolean }
export interface LanStatus {
  enabled: boolean; port: number; address: string | null; addresses: LanAddress[]; name: string;
  pending: { id: string; name: string; ip: string }[]; sessions: { id: string; name: string; ip: string }[];
}
export const useLan = create<{ status: LanStatus | null }>(() => ({ status: null }));
export async function refreshLan() {
  if (inTauri) useLan.setState({ status: await invoke<LanStatus>('lan_status') });
}
export async function publishLan() {
  if (!inTauri) return;
  const { pets, settings, createdStickers } = useAppStore.getState();
  const runtime = useOverlayRuntime.getState();
  await invoke('lan_publish', { snapshot: {
    pets: pets.map(p => ({ id: p.id, stickerId: p.stickerId, name: findSticker(p.stickerId, createdStickers)?.name ?? '我的贴纸', scale: p.scale, flipped: !!p.flipped, passthrough: !!p.passthrough })),
    catalog: [...STICKERS.filter(s => s.state === 'default'), ...createdStickers].map(s => ({ id: s.id, name: s.name })),
    settings: { stickerMode: settings.stickerMode, overlayVisible: settings.overlayVisible, passthrough: settings.passthrough },
    effects: runtime.effects,
    pranks: runtime.pranks,
    distorting: runtime.distorting,
    capabilities: { windowFx: true },
  } });
}
export async function executeLan(id: string, command: unknown) {
  try {
    await dispatchLanCommand(command, {
      state: useAppStore.getState(), hasSticker: id => !!findSticker(id, useAppStore.getState().createdStickers),
      overlay: (cmd: OverlayCommand) => cmd.type.startsWith('sticker.') ? emit(EV.command, cmd) : emitTo('pet', EV.command, cmd),
      windowFx: req => invoke('window_fx', { req }),
      windowCancel: () => invoke('window_fx_cancel'),
    });
    await publishLan();
    await invoke('lan_command_result', { id, error: null });
  } catch (error) {
    await invoke('lan_command_result', { id, error: error instanceof Error ? error.message : String(error) });
  }
}
