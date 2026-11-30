import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName, T } from '../src/components/ui';
import { AppHeader } from '../src/components/layout';
import { colors as c } from '../src/lib/theme';
import { useApp } from '../src/lib/store';
import { Home } from '../src/screens/home';
import { Library } from '../src/screens/library';
import { Remote } from '../src/screens/remote';
import { Devices } from '../src/screens/devices';
const TABS: { id: 'home' | 'library' | 'remote' | 'devices'; label: string; icon: IconName; active: IconName }[] = [
  { id: 'home', label: '小窝', icon: 'home-outline', active: 'home' },
  { id: 'library', label: '贴纸库', icon: 'albums-outline', active: 'albums' },
  { id: 'remote', label: '遥控台', icon: 'game-controller-outline', active: 'game-controller' },
  { id: 'devices', label: '连接', icon: 'link-outline', active: 'link' },
];
export default function App() {
  const { tab, navigate, notice, hydrate, refresh, online } = useApp(); const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollView>(null);
  const [headerOverride, setHeaderOverride] = useState<string | null>(null);
  useEffect(() => { void hydrate(); }, [hydrate]);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); setHeaderOverride(null); }, [tab]);
  useEffect(() => {
    let active = AppState.currentState === 'active';
    const listener = AppState.addEventListener('change', state => { active = state === 'active'; if (active) void refresh(); });
    const interval = setInterval(() => { if (active) void refresh(); }, 2500);
    return () => { listener.remove(); clearInterval(interval); };
  }, [refresh]);
  return <View style={[a.app, { paddingTop: insets.top }]}>
    <AppHeader title={headerOverride ?? (tab === 'home' ? '贴纸宝宝' : tab === 'library' ? '贴纸库' : tab === 'remote' ? '遥控台' : '连接')} brand={tab === 'home'} online={online} onPressStatus={() => navigate('devices')} />
    <ScrollView ref={scroll} key={tab} showsVerticalScrollIndicator={false} contentContainerStyle={a.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      {tab === 'home' ? <Home /> : tab === 'library' ? <Library /> : tab === 'remote' ? <Remote onTitleChange={setHeaderOverride} /> : <Devices />}
    </ScrollView>
    {!!notice && <View accessibilityLiveRegion="polite" pointerEvents="none" style={[a.toast, { bottom: 66 + insets.bottom }]}><T style={{ color: 'white', fontSize: 12, textAlign: 'center', lineHeight: 20 }}>{notice}</T></View>}
    <View style={[a.tabBar, { paddingBottom: Math.max(insets.bottom, 6) }]}>{TABS.map(item => { const active = item.id === tab; return <Pressable key={item.id} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: active }} onPress={() => navigate(item.id)} style={a.tab}><View style={a.tabIcon}><Icon name={active ? item.active : item.icon} size={active ? 23 : 21} color={active ? c.blue : '#9AACBF'} /></View><T style={{ fontSize: 10, color: '#8FA1B8' }}>{item.label}</T></Pressable>; })}</View>
  </View>;
}
const a = StyleSheet.create({
  app: { flex: 1, backgroundColor: c.background },
  content: { paddingHorizontal: 16, paddingBottom: 16, width: '100%', maxWidth: 700, alignSelf: 'center' },
  tabBar: { flexDirection: 'row', backgroundColor: '#FFFFFFF7', paddingTop: 3, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E4EEF9', width: '100%' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, paddingVertical: 1 },
  tabIcon: { width: 34, height: 22, alignItems: 'center', justifyContent: 'center' },
  toast: { position: 'absolute', alignSelf: 'center', backgroundColor: '#354C70F2', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 18, maxWidth: '88%', zIndex: 10 },
});
