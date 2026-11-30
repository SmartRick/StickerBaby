import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ImageBackground } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { Button, Icon, SectionTitle, StickerArt, T, s } from '../components/ui';
import { FilterChips } from '../components/layout';
import { CHARACTERS, PACKS, ROOM_IMAGES } from '../lib/catalog';
import { KIND_LABELS, stateLabel } from '../lib/labels';
import { colors as c } from '../lib/theme';
import { useApp } from '../lib/store';

export function Home() {
  const { preview, select, online, session, desktop, navigate, send, toast, busy } = useApp();
  const character = CHARACTERS.find(item => item.variants.some(variant => variant.id === preview)) ?? CHARACTERS[4] ?? CHARACTERS[0];
  const sticker = character?.variants.find(variant => variant.id === preview) ?? character?.defaultVariant;
  const [roomIndex, setRoomIndex] = useState(0);
  const scale = useRef(new Animated.Value(1)).current;
  const [burstKey, setBurstKey] = useState(0);
  const onDesktop = character ? (desktop?.pets ?? []).filter(pet => character.variants.some(variant => variant.id === pet.stickerId)).length : 0;
  const pack = PACKS.find(item => item.id === character?.packId);

  const bounce = () => {
    if (!sticker) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    Animated.sequence([
      Animated.timing(scale, { toValue: 1.12, duration: 110, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 4, useNativeDriver: true }),
    ]).start();
    setBurstKey(value => value + 1);
  };

  const clearDesktop = () => {
    const count = desktop?.pets.length ?? 0;
    Alert.alert('清除所有桌面贴纸？', `电脑桌面上的 ${count} 张贴纸会被移除，手机和电脑的贴纸库不受影响。`, [
      { text: '取消', style: 'cancel' },
      { text: '清除', style: 'destructive', onPress: () => void send({ type: 'pet.clear' }).then(ok => { if (ok) toast('桌面贴纸已清除'); }) },
    ]);
  };

  const shuffle = () => {
    if (CHARACTERS.length < 2) return;
    const pool = CHARACTERS.filter(item => item.id !== character?.id);
    const next = pool[Math.floor(Math.random() * pool.length)];
    if (next) select(next.defaultVariant.id);
  };

  const add = () => {
    if (!sticker) return;
    if (!online) { navigate('devices'); return; }
    void send({ type: 'pet.add', stickerId: sticker.id }).then(ok => {
      if (ok) toast(`「${character?.name}」已经到电脑桌面啦`);
    });
  };

  return <>
    <ImageBackground source={require('../../assets/scenes/meadow.webp')} style={h.hero} contentFit="cover">
      <View style={h.heroWash} />
      <View style={h.heroCopy}>
        <View style={h.badge}><Icon name="sparkles" color="#D3A14F" size={11} /><T style={{ color: '#6483A5', fontSize: 9.5 }}>每天一点小陪伴</T></View>
        <T bold style={h.heroTitle}>把可爱，{ '\n' }带在身边。</T>
        <Pressable onPress={() => navigate('library')} accessibilityRole="button" style={h.heroButton}><T bold style={{ color: '#85652C', fontSize: 11 }}>今天想贴哪一只</T><Icon name="arrow-forward" size={13} color="#85652C" /></Pressable>
      </View>
      <View style={h.heroCat}><StickerArt id="tabby-cat" size={126} /></View>
      <T style={h.heroSpark}>✦</T>
    </ImageBackground>

    <Pressable accessibilityRole="button" onPress={() => navigate('devices')} style={h.connect}>
      <View style={h.monitor}><Icon name="desktop-outline" color={online ? c.green : c.blue} size={21} /></View>
      <View style={{ flex: 1 }}><T bold style={{ fontSize: 13 }}>{online ? session?.device.name : '和电脑上的宝宝连个线'}</T><T style={{ color: c.soft, fontSize: 10.5, marginTop: 2 }}>{online ? `${desktop?.pets.length ?? 0} 张贴纸在桌面 · 同一 Wi-Fi 已连接` : '手机轻轻一点，桌面立刻回应'}</T></View>
      <View style={[h.statusDot, { backgroundColor: online ? c.green : '#C2D4EB' }]} /><Icon name="chevron-forward" size={13} color={c.faint} />
    </Pressable>
    <SectionTitle title="我的小小展示台" action="换一只" onPress={shuffle} />
    <View style={h.stageCard}>
      <ImageBackground source={ROOM_IMAGES[roomIndex]} style={h.stage} contentFit="cover">
        <View style={h.stageTop}>
          <View style={h.stageLabel}><T bold style={{ fontSize: 14 }} numberOfLines={1}>{character?.name ?? '贴纸宝宝'}</T><T style={{ color: c.soft, fontSize: 9.5, marginTop: 1 }}>{pack?.title ?? '贴纸'} · {sticker ? KIND_LABELS[sticker.kind] : ''}</T></View>
          <View style={h.stageTools}>
            <Pressable accessibilityLabel="换个房间" hitSlop={6} onPress={() => setRoomIndex(index => (index + 1) % ROOM_IMAGES.length)} style={h.tool}><Icon name="image-outline" size={15} color="#5c7595" /></Pressable>
            <Pressable accessibilityLabel="换一只" hitSlop={6} onPress={shuffle} style={h.tool}><Icon name="shuffle-outline" size={15} color="#5c7595" /></Pressable>
          </View>
        </View>
        {onDesktop > 0 && <View style={h.onDesktop}><Icon name="checkmark" size={10} color="#3f8f5c" /><T style={{ fontSize: 9, color: '#3f8f5c' }}>在桌面 ×{onDesktop}</T></View>}
        <Pressable accessibilityRole="button" accessibilityLabel={`和${character?.name ?? '贴纸'}打个招呼`} onPress={bounce} style={h.stageArt}>
          <Burst trigger={burstKey} />
          <Animated.View style={{ transform: [{ scale }] }}>{sticker && <StickerArt id={sticker.id} size={174} />}</Animated.View>
        </Pressable>
        <View style={h.roomBadge}><T style={{ fontSize: 9, color: '#69809C' }}>房间 {roomIndex + 1}</T></View>
      </ImageBackground>
      {character && character.variants.length > 1 && <View style={h.stateRow}>
        <T style={{ fontSize: 10, color: c.soft }}>状态</T>
        <FilterChips options={character.variants.map(variant => ({ id: variant.id, label: stateLabel(variant.state) }))} value={sticker?.id ?? character.defaultVariant.id} onChange={select} allLabel={null} contentStyle={{ paddingRight: 4 }} style={{ flex: 1 }} />
      </View>}
      <View style={h.stageActions}>
        <Button label={online ? (onDesktop > 0 ? '再放一只' : '贴到桌面') : '连接电脑'} icon={online ? 'add-circle-outline' : 'link-outline'} loading={busy} onPress={add} style={h.actionButton} />
        <Button label="贴纸库" secondary onPress={() => navigate('library')} style={h.actionButton} />
        <Button label="清除所有" secondary danger icon="trash-outline" disabled={!online || (desktop?.pets.length ?? 0) === 0} onPress={clearDesktop} style={h.actionButton} />
      </View>
    </View>

    <SectionTitle title="一眼心动的小伙伴" action="全部贴纸" onPress={() => navigate('library')} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 2 }}>
      {CHARACTERS.slice(0, 10).map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`预览${item.name}`} onPress={() => { select(item.defaultVariant.id); toast(`展示台已换成${item.name}`); }} style={[h.miniCard, { backgroundColor: item.defaultVariant.accent }, item.id === character?.id && { borderColor: c.blue }]}><StickerArt id={item.defaultVariant.id} size={72} /><T style={{ fontSize: 9.5, marginBottom: 7 }} numberOfLines={1}>{item.name}</T></Pressable>)}
    </ScrollView>
    <View style={[s.row, { justifyContent: 'center', marginTop: 18, marginBottom: 3 }]}><Icon name="heart-outline" size={11} color="#AAC0DC" /><T style={{ color: '#9AAFC8', fontSize: 9.5 }}>小小的陪伴，刚刚好。</T></View>
  </>;
}

const PARTICLES = [
  { x: -70, y: -42, size: 7, color: '#FFD166' }, { x: 64, y: -54, size: 6, color: '#F7A8B8' },
  { x: -48, y: 42, size: 5, color: '#8ECAE6' }, { x: 72, y: 34, size: 8, color: '#FFB4A2' },
  { x: -84, y: 4, size: 5, color: '#B8E0D2' }, { x: 86, y: -8, size: 5, color: '#CDB4DB' },
  { x: -24, y: -70, size: 6, color: '#FFE5A3' }, { x: 30, y: 70, size: 6, color: '#A9D6E5' },
];
function Burst({ trigger }: { trigger: number }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!trigger) return;
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: 680, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [progress, trigger]);
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>{PARTICLES.map((particle, index) => <Animated.View key={index} style={[h.particle, { width: particle.size, height: particle.size, borderRadius: particle.size / 2, backgroundColor: particle.color, opacity: progress.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0, 1, 0] }), transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, particle.x] }) }, { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, particle.y] }) }, { scale: progress.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.4, 1, 0.7] }) }] }]} />)}</View>;
}

const h = StyleSheet.create({
  hero: { height: 174, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: '#DAEBFA' },
  heroWash: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(242,249,255,.26)' },
  heroCopy: { paddingLeft: 18, paddingTop: 16, zIndex: 2, alignItems: 'flex-start' },
  badge: { flexDirection: 'row', gap: 4, alignItems: 'center', borderRadius: 14, backgroundColor: 'rgba(255,255,255,.75)', paddingVertical: 4, paddingHorizontal: 7 },
  heroTitle: { fontSize: 25, lineHeight: 30, color: '#315784', marginTop: 8, letterSpacing: .2 },
  heroButton: { flexDirection: 'row', gap: 7, backgroundColor: '#FFECC4', borderRadius: 16, paddingHorizontal: 11, paddingVertical: 8, marginTop: 9 },
  heroCat: { position: 'absolute', right: -2, bottom: 2, transform: [{ rotate: '-8deg' }] },
  heroSpark: { position: 'absolute', right: 20, top: 18, color: '#FFF6CA', fontSize: 25 },
  connect: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: 'white', borderRadius: 17, borderWidth: 1, borderColor: c.border, padding: 11, marginTop: 10 },
  monitor: { width: 38, height: 38, borderRadius: 12, backgroundColor: c.pale, justifyContent: 'center', alignItems: 'center' },
  statusDot: { width: 5, height: 5, borderRadius: 3 },
  stageCard: { padding: 6, borderRadius: 22, backgroundColor: 'white', borderWidth: 1, borderColor: c.border },
  stage: { height: 232, alignItems: 'center', justifyContent: 'center', borderRadius: 17, overflow: 'hidden' },
  stageTop: { position: 'absolute', top: 10, left: 11, right: 10, flexDirection: 'row', alignItems: 'flex-start', gap: 8, zIndex: 3 },
  stageLabel: { flex: 1 },
  stageTools: { flexDirection: 'row', gap: 5 },
  tool: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.86)' },
  onDesktop: { position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 8, backgroundColor: 'rgba(232,247,238,.95)' },
  stageArt: { marginTop: 28, alignItems: 'center', justifyContent: 'center', width: 190, height: 180 },
  particle: { position: 'absolute', left: '50%', top: '48%' },
  roomBadge: { position: 'absolute', left: 10, bottom: 10, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 7, backgroundColor: 'rgba(255,255,255,.72)' },
  stateRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 5, paddingTop: 6 },
  stageActions: { flexDirection: 'row', gap: 6, padding: 5 },
  actionButton: { flex: 1, paddingHorizontal: 7 },
  miniCard: { width: 88, alignItems: 'center', borderRadius: 16, borderWidth: 1, borderColor: 'transparent', paddingTop: 8, gap: 3 },
});
