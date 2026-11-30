import type { AppStore, PetInstance, Settings } from './store';
import type {
  DistortKind, EffectKind, OverlayCommand, PlayOptions, PrankKind, WindowFxKind, WindowFxTarget,
} from '@/shared/protocol';

// The LAN boundary only exposes the operations the mobile UI can perform.
// It never forwards arbitrary Tauri invokes, paths, event names, or OS effects.
export const LAN_EFFECTS = [
  'fireworks', 'coin-rain', 'money-rain', 'money-burst', 'money-gun', 'meteor-shower', 'heart-rain', 'magic',
  'smoke', 'confetti', 'missile', 'ingot-rain', 'ultraman', 'ultraman-tiga', 'hacker', 'tv-static',
  'snow', 'rain', 'thunderstorm', 'sakura', 'fireflies', 'fire', 'flood', 'freeze', 'sandstorm', 'ripple',
] as const;
export const LAN_PRANKS = [
  'crack', 'shatter', 'stain', 'glitch-screen', 'graffiti', 'tape',
  'horror-blood', 'horror-eyes', 'horror-hands', 'horror-ghost', 'horror-scrawl',
  'error-popups', 'panda-virus',
  'centipede', 'millipede', 'cockroach', 'maggot', 'gecko', 'fly', 'ant',
  'goldfish', 'butterfly',
] as const;
export const LAN_DISTORTS = [
  'shake', 'explosion-shake', 'sway', 'bob', 'tilt', 'wave', 'bulge', 'stretch', 'swirl',
  'rgb-shift', 'tear', 'noise', 'flash', 'digital-glitch', 'flip', 'color-shift', 'blur',
] as const;
export const LAN_WINDOWS = ['shake', 'bounce', 'offset', 'wobble'] as const;
const LAN_COMBOS = ['missile-strike'] as const;

type Services = {
  state: AppStore;
  hasSticker: (id: string) => boolean;
  overlay: (command: OverlayCommand) => Promise<unknown>;
  windowFx: (request: { kind: WindowFxKind; target: WindowFxTarget; durationMs: number; intensity: number }) => Promise<unknown>;
  windowCancel: () => Promise<unknown>;
};

export async function dispatchLanCommand(input: unknown, services: Services): Promise<void> {
  if (!input || typeof input !== 'object') throw new Error('无效指令');
  const c = input as Record<string, unknown>; const { state } = services;
  const pet = () => { const p = state.pets.find(p => p.id === c.petId); if (!p) throw new Error('这张贴纸已不在桌面上'); return p; };
  const options = playOptions(c.options);
  switch (c.type) {
    case 'pet.add':
      if (typeof c.stickerId !== 'string' || !services.hasSticker(c.stickerId)) throw new Error('电脑端没有这张贴纸');
      if (state.pets.length >= 100) throw new Error('桌面贴纸已达 100 张，请先移除一些');
      state.addPet(c.stickerId); return;
    case 'pet.remove': state.removePet(pet().id); return;
    case 'pet.clear': state.clearPets(); return;
    case 'pet.update': {
      const p = pet(); const patch = object(c.patch); const safe: Partial<PetInstance> = {};
      for (const [key, value] of Object.entries(patch)) {
        if (key === 'scale' && typeof value === 'number' && Number.isFinite(value) && value >= .2 && value <= 2.5) safe.scale = value;
        else if (key === 'flipped' && typeof value === 'boolean') safe.flipped = value;
        else if (key === 'passthrough' && typeof value === 'boolean') safe.passthrough = value;
        else throw new Error('不允许修改该贴纸属性');
      }
      state.updatePet(p.id, safe); return;
    }
    case 'settings': {
      const patch = object(c.patch); const safe: Partial<Settings> = {};
      for (const [key, value] of Object.entries(patch)) {
        if (key === 'stickerMode' && ['float','desk','gravity','space'].includes(String(value))) safe.stickerMode = value as Settings['stickerMode'];
        else if (key === 'overlayVisible' && typeof value === 'boolean') safe.overlayVisible = value;
        else if (key === 'passthrough' && typeof value === 'boolean') safe.passthrough = value;
        else throw new Error('不允许修改该设置');
      }
      state.setSettings(safe); return;
    }
    case 'sticker.gesture':
      if (!['pet','poke','scoop','pinch','high-five','beckon'].includes(String(c.gesture))) throw new Error('未知互动动作');
      await services.overlay({ type: 'sticker.gesture', petId: pet().id, gesture: c.gesture as string }); return;
    case 'effect.play': {
      const kind = valid(c.kind, LAN_EFFECTS, '该特效未向手机开放');
      await services.overlay({ type: 'effect.play', kind: kind as EffectKind, options }); return;
    }
    case 'effect.stop': {
      const kind = c.kind === undefined ? undefined : valid(c.kind, LAN_EFFECTS, '该特效未向手机开放');
      await services.overlay({ type: 'effect.stop', ...(kind ? { kind: kind as EffectKind } : {}) }); return;
    }
    case 'prank.start': {
      const kind = valid(c.kind, LAN_PRANKS, '该恶作剧未向手机开放');
      await services.overlay({ type: 'prank.start', kind: kind as PrankKind, options }); return;
    }
    case 'prank.stop': {
      const kind = c.kind === undefined ? undefined : valid(c.kind, LAN_PRANKS, '该恶作剧未向手机开放');
      await services.overlay({ type: 'prank.stop', ...(kind ? { kind: kind as PrankKind } : {}) }); return;
    }
    case 'distort.play': {
      const kind = valid(c.kind, LAN_DISTORTS, '该屏幕扰动未向手机开放');
      await services.overlay({ type: 'distort.play', kind: kind as DistortKind, options }); return;
    }
    case 'distort.stop':
      await services.overlay({ type: 'distort.stop' }); return;
    case 'combo.play': {
      const kind = valid(c.kind, LAN_COMBOS, '该组合玩法未向手机开放');
      await services.overlay({ type: 'combo.play', kind: kind as 'missile-strike', options }); return;
    }
    case 'window.fx': {
      const kind = valid(c.kind, LAN_WINDOWS, '该窗口扰动未向手机开放');
      const target: WindowFxTarget = c.target === 'all' ? 'all' : 'foreground';
      const durationMs = clamp(options?.durationMs ?? 900, 100, 10000);
      const intensity = clamp(options?.intensity ?? .6, .15, 1);
      await services.windowFx({ kind: kind as WindowFxKind, target, durationMs, intensity }); return;
    }
    case 'window.cancel':
      await services.windowCancel(); return;
    case 'domain.stop': {
      const domain = c.domain;
      if (domain === 'effects') await services.overlay({ type: 'effect.stop' });
      else if (domain === 'pranks') await services.overlay({ type: 'prank.stop' });
      else if (domain === 'disturb') {
        await Promise.all([services.overlay({ type: 'distort.stop' }), services.windowCancel()]);
      } else throw new Error('未知玩法领域');
      return;
    }
    case 'clear.all':
      // Stop everything the phone can start, but never run the desktop's
      // system-wide panic clear (desktop icons / unrelated windows).
      await Promise.all([
        services.overlay({ type: 'effect.stop' }),
        services.overlay({ type: 'prank.stop' }),
        services.overlay({ type: 'distort.stop' }),
        services.windowCancel(),
      ]);
      return;
    default: throw new Error('不支持的遥控指令');
  }
}
function valid<T extends string>(value: unknown, allowed: readonly T[], message: string): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) throw new Error(message);
  return value as T;
}
function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
function playOptions(value: unknown): PlayOptions | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const source = value as Record<string, unknown>; const result: PlayOptions = {};
  if (typeof source.count === 'number' && Number.isFinite(source.count)) result.count = clamp(Math.round(source.count), 1, 200);
  if (typeof source.intensity === 'number' && Number.isFinite(source.intensity)) result.intensity = clamp(source.intensity, .15, 1);
  if (typeof source.durationMs === 'number' && Number.isFinite(source.durationMs)) result.durationMs = clamp(Math.round(source.durationMs), 100, 10000);
  return Object.keys(result).length ? result : undefined;
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length === 0) throw new Error('无效属性');
  return value as Record<string, unknown>;
}
