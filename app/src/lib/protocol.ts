export const PORT = 38471;
export const SERVICE = 'stickerbaby-lan';
export type Mode = 'float' | 'desk' | 'gravity' | 'space';
export type PlayDomain = 'effects' | 'pranks' | 'disturb';
export interface Device { id: string; name: string; host: string; port: number; protocol: number }
export interface Session { device: Device; token: string }
export interface Pet { id: string; stickerId: string; name: string; scale: number; flipped: boolean; passthrough: boolean }
export interface RunningItem { id: string; kind: string }
export interface PlayOptions { count?: number; intensity?: number; durationMs?: number }
export interface DesktopState {
  pets: Pet[];
  catalog: { id: string; name: string }[];
  settings: { stickerMode: Mode; overlayVisible: boolean; passthrough: boolean };
  effects: RunningItem[];
  pranks: RunningItem[];
  distorting: string | null;
  capabilities: { windowFx: boolean };
}
export type Command =
  | { type: 'pet.add'; stickerId: string }
  | { type: 'pet.remove'; petId: string }
  | { type: 'pet.clear' }
  | { type: 'pet.update'; petId: string; patch: Partial<Pick<Pet, 'scale' | 'flipped' | 'passthrough'>> }
  | { type: 'settings'; patch: Partial<DesktopState['settings']> }
  | { type: 'sticker.gesture'; petId: string; gesture: string }
  | { type: 'effect.play'; kind: string; options?: PlayOptions }
  | { type: 'effect.stop'; kind?: string }
  | { type: 'prank.start'; kind: string; options?: PlayOptions }
  | { type: 'prank.stop'; kind?: string }
  | { type: 'distort.play'; kind: string; options?: PlayOptions }
  | { type: 'distort.stop' }
  | { type: 'combo.play'; kind: string; options?: PlayOptions }
  | { type: 'window.fx'; kind: string; target?: 'foreground' | 'all'; options?: PlayOptions }
  | { type: 'window.cancel' }
  | { type: 'domain.stop'; domain: PlayDomain }
  | { type: 'clear.all' };
