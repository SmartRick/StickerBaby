import { Device, PORT, SERVICE } from './protocol';

export const DISCOVERY_CONCURRENCY = 24;
export const DISCOVERY_PROBE_TIMEOUT = 500;
export const PAIRING_TIMEOUT = 90_000;
export class ApiError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}
export function isPrivateIp(host: string): boolean {
  if (!/^(0|[1-9]\d{0,2})(\.(0|[1-9]\d{0,2})){3}$/.test(host)) return false;
  const a = host.split('.').map(Number);
  if (a.length !== 4 || !a.every(n => Number.isInteger(n) && n >= 0 && n <= 255)) return false;
  return a[0] === 10 || (a[0] === 192 && a[1] === 168) || (a[0] === 172 && a[1] >= 16 && a[1] <= 31);
}
export function parseAddress(value: string): { host: string; port: number } {
  const match = value.trim().match(/^(?:http:\/\/)?(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?\/?$/);
  if (!match || !isPrivateIp(match[1])) throw new ApiError('请输入电脑的局域网 IPv4 地址，例如 192.168.1.8');
  const port = match[2] ? Number(match[2]) : PORT;
  if (port < 1024 || port > 65535) throw new ApiError('端口应在 1024 到 65535 之间');
  return { host: match[1], port };
}
export async function request<T>(device: Pick<Device, 'host' | 'port'>, path: string, options: {
  token?: string; body?: unknown; timeout?: number; signal?: AbortSignal; method?: string;
} = {}): Promise<T> {
  if (!isPrivateIp(device.host)) throw new ApiError('只能连接局域网中的电脑');
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  options.signal?.addEventListener('abort', cancel);
  const timeout = setTimeout(() => { timedOut = true; cancel(); }, options.timeout ?? 5000);
  try {
    const response = await fetch(`http://${device.host}:${device.port}${path}`, {
      method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
      headers: { Accept: 'application/json', ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}) },
      body: options.body === undefined ? undefined : JSON.stringify(options.body), signal: controller.signal,
    });
    let json: { error?: unknown } & Record<string, unknown> = {};
    try {
      const parsed: unknown = await response.json();
      if (parsed && typeof parsed === 'object') json = parsed as typeof json;
    } catch { /* A blank or HTML error page still becomes a useful status error. */ }
    if (!response.ok) throw new ApiError(typeof json.error === 'string' ? json.error : `电脑端返回错误（${response.status}）`, response.status);
    return json as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (options.signal?.aborted) throw new ApiError('已取消');
    throw new ApiError(timedOut ? '连接超时，请检查 Wi-Fi、电脑端开关和防火墙' : '连接失败，请确认手机与电脑仍在同一 Wi-Fi');
  } finally {
    clearTimeout(timeout); options.signal?.removeEventListener('abort', cancel);
  }
}
export async function probe(host: string, port = PORT, signal?: AbortSignal, timeout = 5000): Promise<Device> {
  const result = await request<{service: string; protocol: number; id: string; name: string}>({ host, port }, '/health', { timeout, signal });
  if (result.service !== SERVICE || result.protocol !== 1) throw new ApiError('该地址不是兼容的贴纸宝宝电脑端');
  if (typeof result.id !== 'string' || typeof result.name !== 'string') throw new ApiError('电脑端返回了不完整的设备信息');
  return { id: result.id, name: result.name, protocol: result.protocol, host, port };
}
// HTTP probing works in Expo Go without a custom UDP/mDNS native module.
// Scan the local /24 only; manual IPv4 entry supports other subnet layouts.
export async function discover(localIp: string, signal: AbortSignal, found: (device: Device) => void, progress: (done: number) => void) {
  if (!isPrivateIp(localIp)) throw new ApiError('未获取到 Wi-Fi 地址，请使用下方手动连接');
  const prefix = localIp.split('.').slice(0, 3).join('.');
  let next = 1, done = 0;
  await Promise.all(Array.from({ length: DISCOVERY_CONCURRENCY }, async () => {
    while (!signal.aborted) {
      const i = next++; if (i > 254) return;
      try { found(await probe(`${prefix}.${i}`, PORT, signal, DISCOVERY_PROBE_TIMEOUT)); } catch { /* A closed port is expected. */ }
      progress(++done);
    }
  }));
}
// The phone polls while the desktop shows its approve/reject dialog. A single
// dropped poll must not throw away a pairing the user is still confirming.
export async function waitForApproval(
  device: Pick<Device, 'host' | 'port'>,
  pending: { id: string; pollToken: string },
  signal: AbortSignal,
  options: { interval?: number; expiresAt?: number; maxFailures?: number } = {},
): Promise<string> {
  const interval = options.interval ?? 1200;
  const maxFailures = options.maxFailures ?? 6;
  const expiresAt = options.expiresAt ?? Date.now() + PAIRING_TIMEOUT;
  let failures = 0;
  while (!signal.aborted && Date.now() < expiresAt) {
    try {
      const result = await request<{ status: 'pending' | 'approved' | 'rejected'; token?: string }>(device, `/pair/${encodeURIComponent(pending.id)}`, { token: pending.pollToken, signal, timeout: 3000 });
      failures = 0;
      if (result.status === 'rejected') throw new ApiError('电脑端拒绝了配对请求，可以重新发起。', 403);
      if (result.status === 'approved') {
        if (result.token) return result.token;
        throw new ApiError('电脑端返回的会话无效，请重新配对。', 400);
      }
    } catch (error) {
      if (signal.aborted) throw new ApiError('已取消');
      // Expired requests and explicit decisions are final; transient Wi-Fi
      // errors are retried until the pairing window closes.
      if (error instanceof ApiError && [400, 401, 403, 404].includes(error.status)) throw error;
      if (++failures >= maxFailures) throw new ApiError('和电脑的连接中断了，请确认手机与电脑仍在同一 Wi-Fi');
    }
    await pause(interval, signal);
  }
  if (signal.aborted) throw new ApiError('已取消');
  throw new ApiError('确认已超时，请重新输入电脑当前的配对码');
}
function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    if (signal.aborted) { resolve(); return; }
    const done = () => { clearTimeout(timer); signal.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
  });
}
