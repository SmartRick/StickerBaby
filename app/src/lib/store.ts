import { create } from 'zustand';
import { ApiError, request } from './network';
import { Command, DesktopState, Device, Session } from './protocol';
import { loadSession, saveSession } from './storage';

type Tab = 'home' | 'library' | 'remote' | 'devices';
interface AppStore {
  tab: Tab; preview: string; session: Session | null; desktop: DesktopState | null;
  online: boolean; busy: boolean; notice: string | null; hydrated: boolean;
  navigate: (tab: Tab) => void; select: (id: string) => void; toast: (message: string) => void;
  hydrate: () => Promise<void>; connect: (device: Device, token: string) => Promise<void>;
  refresh: () => Promise<void>; send: (command: Command) => Promise<boolean>; disconnect: () => Promise<void>;
}
let noticeTimer: ReturnType<typeof setTimeout>;
let refreshVersion = 0;
let appliedRefreshVersion = 0;
export const useApp = create<AppStore>((set, get) => ({
  tab: 'home', preview: 'penguin', session: null, desktop: null, online: false, busy: false, notice: null, hydrated: false,
  navigate: tab => set({ tab }), select: preview => set({ preview }),
  toast: notice => { clearTimeout(noticeTimer); set({ notice }); noticeTimer = setTimeout(() => set({ notice: null }), 3500); },
  hydrate: async () => {
    const session = await loadSession(); set({ session, hydrated: true });
    if (session) await get().refresh();
  },
  connect: async (device, token) => {
    const session = { device, token };
    const desktop = await request<DesktopState>(device, '/state', { token });
    // Keep the usable session even if native secure storage is unavailable.
    set({ session, desktop, online: true });
    try { await saveSession(session); } catch { get().toast('已连接，本次配对未能保存'); }
  },
  refresh: async () => {
    const session = get().session; if (!session) return;
    const version = ++refreshVersion;
    try {
      const desktop = await request<DesktopState>(session.device, '/state', { token: session.token, timeout: 3000 });
      if (get().session?.token === session.token && version >= appliedRefreshVersion) {
        appliedRefreshVersion = version; set({ desktop, online: true });
      }
    } catch (error) {
      if (get().session?.token !== session.token || version < appliedRefreshVersion) return;
      appliedRefreshVersion = version;
      set({ online: false });
      if (error instanceof ApiError && error.status === 401) {
        set({ session: null, desktop: null }); await saveSession(null).catch(() => {});
        get().toast('配对已失效，请重新连接电脑');
      }
    }
  },
  send: async command => {
    const { session, online, busy } = get();
    if (!session || !online) { get().toast('先连接电脑，就能把可爱送到桌面'); set({ tab: 'devices' }); return false; }
    if (busy) return false;
    set({ busy: true });
    try {
      await request(session.device, '/command', { token: session.token, body: { id: `m-${Date.now()}-${Math.random().toString(36).slice(2)}`, command } });
      await get().refresh(); return true;
    } catch (error) {
      get().toast(error instanceof Error ? error.message : '发送失败');
      await get().refresh(); return false;
    } finally { set({ busy: false }); }
  },
  disconnect: async () => {
    const session = get().session;
    set({ session: null, desktop: null, online: false });
    await saveSession(null).catch(() => {});
    if (session) await request(session.device, '/session', { token: session.token, method: 'DELETE', timeout: 1500 }).catch(() => {});
  },
}));
