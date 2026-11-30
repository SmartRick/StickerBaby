import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import * as Network from 'expo-network';
import { Button, Card, Icon, StickerArt, T, s } from '../components/ui';
import { discover, request, waitForApproval } from '../lib/network';
import { Device } from '../lib/protocol';
import { useApp } from '../lib/store';
import { colors as c } from '../lib/theme';

const PHONE_NAME = Platform.OS === 'ios' ? '我的 iPhone' : Platform.OS === 'android' ? '我的 Android 手机' : '浏览器预览';
type PairPhase = 'requesting' | 'waiting' | 'error';

export function Devices() {
  const { session, online, connect, disconnect, toast, navigate, refresh } = useApp();
  const [scanning, setScanning] = useState(false); const [progress, setProgress] = useState(0);
  const [devices, setDevices] = useState<Device[]>([]); const [localIp, setLocalIp] = useState('');
  const [error, setError] = useState('');
  const [target, setTarget] = useState<Device | null>(null);
  const [phase, setPhase] = useState<PairPhase>('requesting'); const [pairError, setPairError] = useState('');
  const scanRef = useRef<AbortController | null>(null); const pairRef = useRef<AbortController | null>(null);
  const pendingRef = useRef<{ device: Device; id: string; pollToken: string } | null>(null);
  const cleanupRef = useRef<Promise<unknown> | null>(null);
  useEffect(() => () => {
    scanRef.current?.abort(); pairRef.current?.abort();
    const pending = pendingRef.current;
    if (pending) void request(pending.device, `/pair/${encodeURIComponent(pending.id)}`, { token: pending.pollToken, method: 'DELETE', timeout: 1200 }).catch(() => {});
  }, []);
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : '连接失败，请重试');
  const scan = async () => {
    scanRef.current?.abort(); const ctl = new AbortController(); scanRef.current = ctl;
    setScanning(true); setDevices([]); setProgress(0); setError('');
    try {
      if (Platform.OS === 'web') throw new Error('浏览器预览无法连接电脑；请用手机 App 的自动发现。');
      const ip = await Network.getIpAddressAsync(); setLocalIp(ip);
      await discover(ip, ctl.signal, device => { if (!ctl.signal.aborted) setDevices(old => old.some(x => x.id === device.id) ? old : [...old, device]); }, done => { if (!ctl.signal.aborted) setProgress(done); });
    } catch (e) { if (!ctl.signal.aborted) fail(e); }
    finally { if (scanRef.current === ctl) setScanning(false); }
  };
  const abandonPending = () => {
    const pending = pendingRef.current; pendingRef.current = null;
    if (!pending) return cleanupRef.current ?? Promise.resolve();
    const task = request(pending.device, `/pair/${encodeURIComponent(pending.id)}`, { token: pending.pollToken, method: 'DELETE', timeout: 1200 }).catch(() => {});
    cleanupRef.current = task;
    return task;
  };
  const closePair = () => {
    pairRef.current?.abort(); pairRef.current = null;
    void abandonPending();
    setTarget(null); setPhase('requesting'); setPairError('');
  };
  const startPair = async (device: Device) => {
    pairRef.current?.abort();
    const ctl = new AbortController(); pairRef.current = ctl;
    setTarget(device); setPhase('requesting'); setPairError('');
    // Wait for the old pending to disappear before asking again; otherwise
    // the desktop could hand back the same request just before deletion.
    await abandonPending();
    if (ctl.signal.aborted || pairRef.current !== ctl) return;
    try {
      const pending = await request<{ id: string; pollToken: string }>(device, '/pair', { body: { name: PHONE_NAME }, signal: ctl.signal });
      if (ctl.signal.aborted) return;
      pendingRef.current = { device, id: pending.id, pollToken: pending.pollToken };
      setPhase('waiting');
      const token = await waitForApproval(device, pending, ctl.signal);
      if (pairRef.current !== ctl) return;
      pendingRef.current = null;
      await connect(device, token);
      if (pairRef.current !== ctl) return;
      setTarget(null); setPhase('requesting'); toast('连接成功！把可爱送到电脑吧');
    } catch (e) {
      if (ctl.signal.aborted) return;
      setPhase('error'); setPairError(e instanceof Error ? e.message : '配对失败，请重试');
    }
  };
  return <>
    {session && <Card style={{ borderColor: online ? '#BDE4D8' : c.border, marginBottom: 10 }}><View style={s.row}><View style={[d.deviceIcon, { backgroundColor: online ? '#E7F6EF' : c.pale }]}><Icon name="desktop-outline" color={online ? c.green : c.soft} size={23} /></View><View style={{ flex: 1 }}><T bold style={{ fontSize: 13 }}>{session.device.name}</T><T style={[s.hint, { marginTop: 1 }]}>{session.device.host}:{session.device.port}</T></View><T style={{ color: online ? c.green : c.soft, fontSize: 11 }}>{online ? '已连接' : '已离线'}</T></View>
      <View style={[s.row, { marginTop: 10 }]}><Button label={online ? '打开遥控台' : '重新连接'} style={{ flex: 1 }} onPress={() => { if (online) navigate('remote'); else void refresh().then(() => toast(useApp.getState().online ? '已重新连接' : '电脑暂未响应；电脑端启动后会自动恢复，直接重连即可')); }} /><Button label="解除配对" secondary onPress={() => void disconnect()} /></View>
    </Card>}

    <Card style={{ padding: 0, overflow: 'hidden' }}><View style={d.illustration}><View style={d.computer}><Icon name="desktop-outline" size={46} color="#739AD0" /><View style={d.computerSticker}><StickerArt id="shiba" size={38} /></View></View><T style={{ color: '#94B4DC', letterSpacing: 5, fontSize: 18 }}>···</T><View style={d.phone}><Icon name="phone-portrait-outline" size={35} /><View style={d.heart}><Icon name="heart" size={14} color="#ED9DAF" /></View></View></View>
      <View style={{ padding: 14, paddingTop: 0 }}><T bold style={{ fontSize: 15, textAlign: 'center' }}>找到你的电脑</T><T style={[s.hint, { textAlign: 'center', marginTop: 3, marginBottom: 10 }]}>先在电脑版「设置 → 手机遥控」中{ '\n' }开启连接，保持电脑端运行。</T>
        <Button label={scanning ? `正在寻找 · ${Math.round(progress / 254 * 100)}%` : '发现附近的电脑'} icon="wifi-outline" loading={scanning} onPress={() => void scan()} />
        {scanning && <Pressable accessibilityRole="button" onPress={() => { scanRef.current?.abort(); setScanning(false); }} style={{ alignItems: 'center', paddingTop: 13 }}><T style={{ fontSize: 12, color: c.soft }}>停止搜索</T></Pressable>}
        {localIp ? <T style={{ fontSize: 10, color: c.faint, textAlign: 'center', marginTop: 11 }}>本机 {localIp} · 搜索当前 /24 网段</T> : null}
      </View>
    </Card>
    {devices.map(device => <Pressable accessibilityRole="button" disabled={!!target} key={device.id} onPress={() => void startPair(device)} style={d.found}><Icon name="desktop-outline" size={25} /><View style={{ flex: 1 }}><T bold>{device.name}</T><T style={[s.hint, { marginTop: 3 }]}>{device.host}:{device.port}</T></View><View style={d.foundAction}><T bold style={{ color: c.blue, fontSize: 12 }}>连接</T><Icon name="chevron-forward" size={12} color={c.blue} /></View></Pressable>)}
    {!scanning && progress === 254 && devices.length === 0 && <T style={[s.hint, { marginTop: 14 }]}>没有找到电脑。确认电脑端已开启手机遥控，并且手机和电脑在同一个 Wi-Fi；如果还是找不到，检查电脑的 Windows 防火墙是否放行。</T>}

    {!!error && <View accessibilityRole="alert" style={d.error}><Icon name="information-circle-outline" size={16} color="#B37446" /><T style={{ flex: 1, color: '#93613D', fontSize: 11, lineHeight: 15 }}>{error}</T></View>}
    <T style={{ color: '#A0B2C9', fontSize: 9.5, textAlign: 'center', marginTop: 14 }}>贴纸宝宝 · 手机端 0.1.0</T>

    <Modal transparent visible={!!target} animationType="fade" onRequestClose={closePair}>
      <View style={d.modalBackdrop}>
        <View style={d.pairCard}>
          <View style={s.between}><T bold style={{ fontSize: 20 }}>{phase === 'error' ? '没有连上' : '连接到电脑'}</T><Pressable accessibilityLabel="关闭配对" hitSlop={14} onPress={closePair}><Icon name="close" color={c.soft} /></Pressable></View>
          {target && <View style={d.pairTarget}><View style={d.pairIcon}><Icon name="desktop-outline" size={24} /></View><View style={{ flex: 1 }}><T bold>{target.name}</T><T style={[s.hint, { marginTop: 3 }]}>{target.host}:{target.port}</T></View></View>}
          {phase === 'error'
            ? <T accessibilityRole="alert" style={[s.hint, { marginTop: 17, color: c.red }]}>{pairError}</T>
            : <View style={d.pairStatus}><ActivityIndicator color={c.blue} /><View style={{ flex: 1 }}><T bold style={{ fontSize: 14 }}>{phase === 'requesting' ? '正在发送配对请求…' : '请在电脑上确认'}</T><T style={[s.hint, { marginTop: 5 }]}>{phase === 'requesting' ? '稍等一下，马上就好。' : '电脑上会弹出「允许这台手机遥控桌面？」，点“允许连接”即可。'}</T></View></View>}
          <View style={{ marginTop: 18 }}>{phase === 'error'
            ? <><Button label="再试一次" onPress={() => { if (target) void startPair(target); }} /><Button label="取消" secondary style={{ marginTop: 9 }} onPress={closePair} /></>
            : <Button label="取消配对" secondary onPress={closePair} />}</View>
        </View>
      </View>
    </Modal>
  </>;
}
const d = StyleSheet.create({
  deviceIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  illustration: { height: 100, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, backgroundColor: '#F0F6FF', margin: 7, marginBottom: 10, borderRadius: 15 },
  computer: { position: 'relative' }, computerSticker: { position: 'absolute', bottom: 9, left: 7 }, phone: { position: 'relative' }, heart: { position: 'absolute', top: 9, left: 10 },
  found: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, backgroundColor: 'white', borderWidth: 1, borderColor: '#CBDEF8', padding: 12, borderRadius: 15 },
  foundAction: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: '#EAF3FF', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 9 },
  error: { flexDirection: 'row', gap: 6, padding: 10, borderRadius: 12, backgroundColor: '#FFF3E3', marginTop: 10 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(28,48,78,.34)', alignItems: 'center', justifyContent: 'center', padding: 22 },
  pairCard: { width: '100%', maxWidth: 380, backgroundColor: c.background, borderRadius: 22, padding: 18, borderWidth: 1, borderColor: '#D7E6F8' },
  pairTarget: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 10, backgroundColor: 'white', borderRadius: 13, padding: 10, borderWidth: 1, borderColor: c.border },
  pairIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: c.pale, alignItems: 'center', justifyContent: 'center' },
  pairStatus: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 12, backgroundColor: '#EAF4FF', borderRadius: 13, padding: 10 },
});
