import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Smartphone, Wifi, X } from 'lucide-react';
import { Switch } from './ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { inTauri, onAppEvent } from '@/lib/tauri';
import { executeLan, publishLan, refreshLan, useLan } from '@/lib/lan';
import { useAppStore } from '@/lib/store';
import { useOverlayRuntime } from '@/lib/overlay-client';
import { toast } from '@/lib/toast';

async function action(command: string, args?: Record<string, unknown>) {
  try { await invoke(command, args); await refreshLan(); }
  catch (error) { toast(String(error), 'warn'); }
}
/** Mounted once in MainWindow: commands keep working while the settings page is closed. */
export function LanConnectionHost() {
  const status = useLan(s => s.status); const pending = status?.pending[0];
  const [deciding, setDeciding] = useState(false);
  useEffect(() => {
    if (!inTauri) return;
    let disposed = false; let timer: ReturnType<typeof setTimeout>;
    const schedule = () => { clearTimeout(timer); timer = setTimeout(() => { if (!disposed) void publishLan().catch(console.warn); }, 80); };
    const unlisten = onAppEvent<{ id: string; command: unknown }>('lan://command', p => { void executeLan(p.id, p.command).catch(console.warn); });
    const unsubStore = useAppStore.subscribe(schedule); const unsubRuntime = useOverlayRuntime.subscribe(schedule);
    const sync = async () => { try { await publishLan(); await refreshLan(); } catch (e) { console.warn('[lan]', e); } };
    void sync(); const interval = setInterval(() => { void sync(); }, 1000);
    return () => { disposed = true; clearTimeout(timer); clearInterval(interval); unlisten(); unsubStore(); unsubRuntime(); };
  }, []);
  const decide = async (approved: boolean) => { if (!pending || deciding) return; setDeciding(true); await action('lan_decide', { id: pending.id, approved }); setDeciding(false); };
  return <Dialog open={!!pending} onOpenChange={open => { if (!open) void decide(false); }}><DialogContent className="sm:max-w-[420px]"><DialogHeader><DialogTitle>允许这台手机遥控桌面？</DialogTitle><DialogDescription>「{pending?.name}」正在请求连接这台电脑。确认后，它可以管理桌面贴纸、播放互动和特效。</DialogDescription></DialogHeader><p className="rounded-2xl bg-sky/30 p-4 text-sm text-ink-soft">手机地址：{pending?.ip}<br />仅在你认识这台设备时允许连接。</p><DialogFooter><button disabled={deciding} className="rounded-full bg-secondary px-5 py-2 text-sm" onClick={() => void decide(false)}>拒绝</button><button disabled={deciding} className="rounded-full bg-primary px-5 py-2 text-sm text-white" onClick={() => void decide(true)}>允许连接</button></DialogFooter></DialogContent></Dialog>;
}
export function LanControl() {
  const status = useLan(s => s.status); const [busy, setBusy] = useState(false);
  // Older dev backends only returned a single `address`; keep the UI usable
  // until the Rust process is restarted.
  const addresses = status?.addresses?.length ? status.addresses : status?.address
    ? [{ ip: status.address.replace(/:\d+$/, ''), port: status.port, name: '当前网络', primary: true, virtual: false }]
    : [];
  const toggle = async (enabled: boolean) => { setBusy(true); await action('lan_set_enabled', { enabled }); setBusy(false); };
  return <section className="rounded-[22px] border border-border bg-white/80 p-5">
    <div className="flex items-center justify-between gap-4"><div className="flex items-center gap-3"><div className="rounded-2xl bg-sky/40 p-2.5 text-primary"><Smartphone className="h-5 w-5" /></div><div><h3 className="text-sm font-bold">手机遥控</h3><p className="mt-1 text-[11px] text-ink-soft">让手机控制同一 Wi-Fi 下的桌面贴纸</p></div></div><Switch aria-label="开启手机遥控" checked={status?.enabled ?? false} disabled={busy || !inTauri || !status} onCheckedChange={value => void toggle(value)} /></div>
    {!inTauri && <p className="mt-4 text-xs text-ink-soft">请在桌面客户端中开启局域网连接。</p>}
    {status?.enabled && <div className="mt-5 space-y-4">
      <div className="rounded-2xl bg-[#edf5ff] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[11px] text-ink-soft"><Wifi className="h-3.5 w-3.5" />电脑地址</p>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#4b8b73]"><span className="h-1.5 w-1.5 rounded-full bg-[#49aa8d]" />{status.sessions.length > 0 ? `已连接 ${status.sessions.length} 台手机` : '等待手机连接'}</span>
        </div>
        {addresses.length > 0 ? <div className="mt-2 select-text space-y-1">{addresses.map(addr => <div key={`${addr.ip}:${addr.port}`} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5"><strong className="text-sm">{addr.ip}:{addr.port}</strong><span className="text-[10px] text-ink-soft">{addr.primary ? '首选 · ' : ''}{addr.virtual ? '虚拟网卡' : addr.name}</span></div>)}</div> : <p className="mt-2 text-sm font-bold">未检测到局域网 IPv4 地址</p>}
        <p className="mt-2 text-[10px] text-ink-soft">手机和电脑连同一 Wi-Fi 后，在手机「连接」页点选这台电脑，这里会弹出确认。电脑有多块网卡时，请让手机连到与「首选」地址同一网段的 Wi-Fi。</p>
      </div>
      <p className="text-[11px] leading-relaxed text-ink-soft">如检测不到，请检查 Windows 防火墙是否允许本程序访问专用网络的 TCP {status.port} 端口，并确认 Wi-Fi 没有开启「访客隔离 / AP 隔离」。</p>
      {status.sessions.length > 0 && <div className="space-y-2"><p className="text-xs font-bold">已配对的手机</p>{status.sessions.map(device => <div key={device.id} className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2"><Smartphone className="h-4 w-4 text-primary" /><span className="flex-1 text-xs">{device.name}<span className="ml-2 text-[10px] text-ink-soft">{device.ip}</span></span><button title="移除配对" aria-label={`移除${device.name}`} onClick={() => void action('lan_revoke', { id: device.id })}><X className="h-3.5 w-3.5 text-ink-soft" /></button></div>)}</div>}
    </div>}
  </section>;
}
