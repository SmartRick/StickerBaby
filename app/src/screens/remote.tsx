import { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { Button, Icon, IconName, SectionTitle, StickerArt, T, Tag, s } from '../components/ui';
import { FilterChips, SearchField } from '../components/layout';
import { CATEGORIES, DOMAINS, PLAYABLES, PLAYABLE_IMAGES, type Playable, type PlayDomain } from '../lib/catalog';
import { Mode } from '../lib/protocol';
import { colors as c } from '../lib/theme';
import { useApp } from '../lib/store';

const MODES: { id: Mode; label: string }[] = [{ id: 'float', label: '悬浮' }, { id: 'desk', label: '滑冰' }, { id: 'gravity', label: '重力' }, { id: 'space', label: '太空' }];
const GESTURES = [{ id: 'pet', label: '摸摸头', icon: 'hand-left-outline' }, { id: 'poke', label: '戳一下', icon: 'finger-print-outline' }, { id: 'scoop', label: '托一托', icon: 'arrow-up-circle-outline' }, { id: 'pinch', label: '捏一下', icon: 'contract-outline' }, { id: 'high-five', label: '击个掌', icon: 'hand-right-outline' }, { id: 'beckon', label: '招招手', icon: 'happy-outline' }] as const;
const ENGINE_ICON: Record<string, IconName> = { effect: 'sparkles-outline', prank: 'bug-outline', distort: 'pulse-outline', window: 'albums-outline', combo: 'rocket-outline' };

function playCommand(playable: Playable, options: { count?: number; intensity: number; target?: 'foreground' | 'all' }) {
  const data = { ...(options.count !== undefined ? { count: options.count } : {}), intensity: options.intensity };
  switch (playable.engine) {
    case 'prank': return { type: 'prank.start' as const, kind: playable.kind, options: data };
    case 'distort': return { type: 'distort.play' as const, kind: playable.kind, options: data };
    case 'window': return { type: 'window.fx' as const, kind: playable.kind, target: options.target ?? 'foreground', options: data };
    case 'combo': return { type: 'combo.play' as const, kind: playable.kind, options: data };
    default: return { type: 'effect.play' as const, kind: playable.kind, options: data };
  }
}
function stopCommand(playable: Playable) {
  switch (playable.engine) {
    case 'prank': return { type: 'prank.stop' as const, kind: playable.kind };
    case 'distort': return { type: 'distort.stop' as const };
    case 'window': return { type: 'window.cancel' as const };
    case 'combo': return { type: 'effect.stop' as const, kind: 'missile' };
    default: return { type: 'effect.stop' as const, kind: playable.kind };
  }
}

export function Remote({ onTitleChange }: { onTitleChange?: (title: string | null) => void }) {
  const { online, desktop, session, send, toast, navigate, busy } = useApp();
  const { width } = useWindowDimensions();
  const [section, setSection] = useState<'play' | 'pets'>('play');
  const [domain, setDomain] = useState<PlayDomain>('effects');
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Playable | null>(null);
  const [intensity, setIntensity] = useState(.6);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [windowTarget, setWindowTarget] = useState<'foreground' | 'all'>('foreground');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const tile = (Math.min(width, 700) - 42) / 2;
  const effects = desktop?.effects ?? []; const pranks = desktop?.pranks ?? []; const distorting = desktop?.distorting ?? null;
  const windowEnabled = desktop?.capabilities?.windowFx !== false;
  const pets = desktop?.pets ?? [];

  useEffect(() => {
    onTitleChange?.(section === 'pets' ? '桌面' : null);
  }, [onTitleChange, section]);
  useEffect(() => () => onTitleChange?.(null), [onTitleChange]);

  const categories = useMemo(() => CATEGORIES.filter(item => item.domain === domain), [domain]);
  const list = useMemo(() => {
    const token = query.trim().toLowerCase();
    return PLAYABLES.filter(playable => {
      if (playable.domain !== domain) return false;
      if (category && playable.category !== category) return false;
      if (!token) return true;
      return `${playable.name} ${playable.description} ${playable.hint ?? ''} ${CATEGORIES.find(item => item.id === playable.category)?.title ?? ''}`.toLowerCase().includes(token);
    });
  }, [category, domain, query]);

  const runningCount = (playable: Playable) => playable.engine === 'effect' ? effects.filter(item => item.kind === playable.kind).length
    : playable.engine === 'prank' ? pranks.filter(item => item.kind === playable.kind).length
      : playable.engine === 'distort' && distorting === playable.kind ? 1 : 0;
  const countOf = (playable: Playable) => counts[playable.id] ?? playable.params?.find(param => param.id === 'count')?.default ?? 1;
  const isWindowLocked = (playable: Playable) => playable.engine === 'window' && !windowEnabled;

  const stop = (playable: Playable) => {
    void send(stopCommand(playable)).then(ok => { if (ok) toast(playable.engine === 'window' ? '窗口已还原' : `已停止「${playable.name}」`); });
  };
  const play = (playable: Playable) => {
    if (isWindowLocked(playable)) { toast('电脑端还没有允许手机扰动窗口'); return; }
    if (playable.scary && !runningCount(playable)) {
      Alert.alert('这是惊吓内容', `「${playable.name}」可能包含惊吓画面，确定要播放吗？`, [
        { text: '取消', style: 'cancel' },
        { text: '播放', style: 'destructive', onPress: () => void send(playCommand(playable, { count: countOf(playable), intensity, target: windowTarget })).then(ok => { if (ok) toast(`${playable.name}已在电脑播放`); }) },
      ]);
      return;
    }
    void send(playCommand(playable, { count: countOf(playable), intensity, target: windowTarget })).then(ok => { if (ok) toast(`${playable.name}已在电脑播放`); });
  };
  const toggle = (playable: Playable) => {
    if (isWindowLocked(playable)) { toast('电脑端还没有允许手机扰动窗口'); return; }
    if (runningCount(playable) > 0) stop(playable); else play(playable);
  };
  const stopDomain = () => {
    void send({ type: 'domain.stop', domain }).then(ok => { if (ok) toast(domain === 'disturb' ? '屏幕扰动已还原' : '本页玩法已停止'); });
  };
  const removePet = (petId: string, name: string) => {
    Alert.alert('从桌面移除？', `「${name}」会从电脑桌面移除，贴纸库不受影响。`, [
      { text: '取消', style: 'cancel' },
      { text: '移除', style: 'destructive', onPress: () => void send({ type: 'pet.remove', petId }).then(ok => { if (ok) toast(`「${name}」已从桌面移除`); }) },
    ]);
  };

  return <>
    <View style={r.connect}><View style={[r.connectIcon, { backgroundColor: online ? '#E7F6EF' : c.pale }]}><Icon name="desktop-outline" size={19} color={online ? c.green : c.blue} /></View><View style={{ flex: 1 }}><T bold style={{ fontSize: 12.5 }}>{online ? session?.device.name : '等待连接电脑'}</T><T style={{ fontSize: 10, color: c.soft, marginTop: 1 }}>{online ? `${pets.length} 张贴纸在桌面 · 局域网已连接` : '连接同一 Wi-Fi，让桌面回应你'}</T></View><Pressable accessibilityRole="button" onPress={() => navigate('devices')} hitSlop={10}><T style={{ color: c.blue, fontSize: 11 }}>{online ? '管理' : '去连接'} ›</T></Pressable></View>

    <View style={r.sectionTabs}><Tag text="桌面玩法" active={section === 'play'} onPress={() => setSection('play')} /><Tag text={`桌面贴纸${online ? ` · ${pets.length}` : ''}`} active={section === 'pets'} onPress={() => setSection('pets')} /></View>

    {section === 'play' ? <>
      <View style={r.domainRow}>{(['effects', 'pranks', 'disturb'] as PlayDomain[]).map(item => <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: domain === item }} onPress={() => { setDomain(item); setCategory(''); }} style={[r.domainTab, domain === item && r.domainTabActive]}><T bold style={{ fontSize: 11.5, color: domain === item ? c.blue : c.soft }}>{DOMAINS[item].title}</T></Pressable>)}</View>
      <SearchField value={query} onChangeText={setQuery} placeholder="搜索玩法、提示或分类" style={{ marginBottom: 7 }} />
      <FilterChips options={categories.map(item => ({ id: item.id, label: item.title }))} value={category} onChange={setCategory} style={{ marginBottom: 8 }} />
      <View style={r.controlLine}><View style={r.intensity}><T style={{ fontSize: 10.5, color: c.soft }}>强度</T><Pressable accessibilityLabel="降低强度" disabled={intensity <= .15} onPress={() => setIntensity(value => Math.max(.15, +(value - .1).toFixed(2)))}><Icon name="remove-circle-outline" size={19} color={intensity <= .15 ? c.faint : c.blue} /></Pressable><T bold style={{ fontSize: 11, minWidth: 34, textAlign: 'center' }}>{Math.round(intensity * 100)}%</T><Pressable accessibilityLabel="提高强度" disabled={intensity >= 1} onPress={() => setIntensity(value => Math.min(1, +(value + .1).toFixed(2)))}><Icon name="add-circle-outline" size={19} color={intensity >= 1 ? c.faint : c.blue} /></Pressable></View><Pressable accessibilityRole="button" onPress={stopDomain} style={r.stopAll}><Icon name="stop-circle-outline" size={15} color="#d8667a" /><T style={{ fontSize: 10.5, color: '#d8667a' }}>{domain === 'disturb' ? '还原' : '全部停止'}</T></Pressable></View>
      <View style={r.grid}>{list.map(playable => {
        const running = runningCount(playable);
        const locked = isWindowLocked(playable);
        return <Pressable key={playable.id} accessibilityRole="button" accessibilityLabel={`${running ? '停止' : '播放'}${playable.name}`} onPress={() => setSelected(playable)} style={[r.card, { width: tile, opacity: locked ? .55 : 1 }, running > 0 && !locked && { borderColor: c.blue }]}>
          <View style={[r.thumb, { backgroundColor: playable.scary ? '#FBE9EC' : '#EAF3FF' }]}>
            {PLAYABLE_IMAGES[playable.id] ? <Image source={PLAYABLE_IMAGES[playable.id]} contentFit="cover" style={StyleSheet.absoluteFill} /> : <Icon name={ENGINE_ICON[playable.engine]} size={30} color={playable.scary ? '#c2415a' : '#739AD0'} />}
            <View style={r.thumbBadges}><View style={r.badge}><T style={r.badgeText}>{playable.mode === 'persist' ? '常驻' : '一次'}</T></View>{playable.scary && <View style={[r.badge, { backgroundColor: '#FBE9EC' }]}><T style={[r.badgeText, { color: '#c2415a' }]}>惊吓</T></View>}{locked && <View style={r.badge}><T style={r.badgeText}>未开启</T></View>}</View>
            <Pressable accessibilityLabel={running ? '停止' : '播放'} disabled={busy || locked} onPress={event => { event.stopPropagation(); toggle(playable); }} style={[r.playDot, running > 0 && r.playDotActive]}><Icon name={running > 0 ? 'stop' : 'play'} size={12} color={running > 0 ? 'white' : c.blue} /></Pressable>
            {running > 1 && <View style={r.countBadge}><T style={{ fontSize: 9, color: 'white' }}>×{running}</T></View>}
          </View>
          <View style={r.cardBody}><View style={r.cardTitle}><T bold style={{ fontSize: 12.5, flex: 1 }} numberOfLines={1}>{playable.name}</T>{running > 0 && <T style={{ fontSize: 9, color: c.blue }}>运行中</T>}</View><T style={r.cardDesc} numberOfLines={2}>{playable.description}</T>{playable.hint && <T style={r.cardHint} numberOfLines={1}>{playable.hint}</T>}</View>
        </Pressable>;
      })}</View>
      {!list.length && <T style={[s.hint, { textAlign: 'center', paddingVertical: 24 }]}>没有匹配的玩法。</T>}
      <Button label="停止全部桌面玩法" icon="stop-circle-outline" secondary danger loading={busy} style={{ marginTop: 10 }} onPress={() => void send({ type: 'clear.all' }).then(ok => { if (ok) toast('桌面玩法已全部停止'); })} />
    </> : <>
      <SectionTitle title="桌面上的小伙伴" action="添加" onPress={() => navigate('library')} />
      {!online || !pets.length ? <View style={[r.empty, { paddingVertical: 24 }]}><StickerArt id="shiba" size={86} /><T bold style={{ marginTop: 8 }}>{online ? '桌面还空着呢' : '连接后，在这里管理贴纸'}</T><T style={[s.hint, { textAlign: 'center', marginTop: 4, marginBottom: 10 }]}>{online ? '挑一只喜欢的小伙伴吧。' : '缩放、翻转、锁定，都在手边。'}</T><Button label={online ? '去挑一张' : '连接电脑'} secondary onPress={() => navigate(online ? 'library' : 'devices')} /></View> : <>
        <View style={r.petGrid}>{pets.map(pet => <Pressable accessibilityRole="button" key={pet.id} onPress={() => setSelectedId(pet.id)} style={[r.pet, { width: tile }]}><StickerArt id={pet.stickerId} size={82} /><T bold style={{ fontSize: 11.5 }} numberOfLines={1}>{pet.name}</T><T style={{ color: c.soft, fontSize: 9, marginTop: 2 }}>{Math.round(pet.scale * 100)}% · {pet.passthrough ? '已锁定' : '自由活动'}</T><View style={r.petTools}><Pressable accessibilityLabel="管理贴纸" hitSlop={6} onPress={event => { event.stopPropagation(); setSelectedId(pet.id); }}><Icon name="options-outline" size={13} color={c.soft} /></Pressable><Pressable accessibilityLabel="从桌面移除" hitSlop={6} onPress={event => { event.stopPropagation(); removePet(pet.id, pet.name); }}><Icon name="trash-outline" size={13} color={c.red} /></Pressable></View></Pressable>)}</View>
        <SectionTitle title="隔空打个招呼" />
        <View style={[s.row, { flexWrap: 'wrap', marginBottom: 8 }]}>{pets.map(p => <Tag key={p.id} text={p.name} active={(target ?? pets[0]?.id) === p.id} onPress={() => setTarget(p.id)} />)}</View>
        <View style={r.gestures}>{GESTURES.map(g => <Pressable accessibilityRole="button" disabled={busy} key={g.id} onPress={() => { const pet = pets.find(item => item.id === (target ?? pets[0]?.id)); if (pet) void send({ type: 'sticker.gesture', petId: pet.id, gesture: g.id }).then(ok => { if (ok) toast(`已经和${pet.name}${g.label}啦`); }); }} style={r.gesture}><Icon name={g.icon} size={21} /><T style={{ fontSize: 10, marginTop: 5 }}>{g.label}</T></Pressable>)}</View>
      </>}
      <SectionTitle title="桌面模式" /><View style={r.modeCard}><View style={s.between}>{MODES.map(mode => <Tag key={mode.id} text={mode.label} active={online && desktop?.settings.stickerMode === mode.id} onPress={() => void send({ type: 'settings', patch: { stickerMode: mode.id } })} />)}</View>
        <View style={[s.between, { marginTop: 12 }]}><T style={{ fontSize: 12.5 }}>显示桌面贴纸</T><Switch accessibilityLabel="显示桌面贴纸" value={online && !!desktop?.settings.overlayVisible} disabled={busy || !online} trackColor={{ true: c.blue }} onValueChange={value => void send({ type: 'settings', patch: { overlayVisible: value } })} /></View>
        <View style={[s.between, { marginTop: 9 }]}><T style={{ fontSize: 12.5 }}>锁定全部贴纸</T><Switch accessibilityLabel="锁定全部贴纸" value={online && !!desktop?.settings.passthrough} disabled={busy || !online} trackColor={{ true: c.blue }} onValueChange={value => void send({ type: 'settings', patch: { passthrough: value } })} /></View>
      </View>
    </>}

    <Modal transparent visible={!!selected} animationType="slide" onRequestClose={() => setSelected(null)}>
      <View style={s.modalBackdrop}><Pressable accessibilityLabel="关闭玩法详情" style={StyleSheet.absoluteFill} onPress={() => setSelected(null)} />
        {selected && <View style={s.sheet}>
          <View style={s.between}><View style={{ flex: 1 }}><T bold style={{ fontSize: 19 }}>{selected.name}</T><T style={[s.hint, { marginTop: 2 }]}>{CATEGORIES.find(item => item.id === selected.category)?.title} · {selected.mode === 'persist' ? '常驻玩法' : '播放一次'}</T></View><Pressable accessibilityLabel="关闭" hitSlop={14} onPress={() => setSelected(null)}><Icon name="close" color={c.soft} /></Pressable></View>
          <View style={[r.detailThumb, { backgroundColor: selected.scary ? '#FBE9EC' : '#EAF3FF' }]}>{PLAYABLE_IMAGES[selected.id] ? <Image source={PLAYABLE_IMAGES[selected.id]} contentFit="cover" style={StyleSheet.absoluteFill} /> : <Icon name={ENGINE_ICON[selected.engine]} size={38} color={selected.scary ? '#c2415a' : '#739AD0'} />}</View>
          <T style={[s.hint, { marginTop: 8 }]}>{selected.description}</T>
          {selected.hint && <T style={{ color: c.blue, fontSize: 11, marginTop: 5 }}>{selected.hint}</T>}
          {selected.scary && <T style={{ color: c.red, fontSize: 11, marginTop: 5 }}>惊吓内容：播放前请确认身边没有小朋友或易受惊的人。</T>}
          {selected.engine === 'window' && <View style={{ marginTop: 9 }}><T bold style={{ fontSize: 11.5, marginBottom: 4 }}>作用于</T><FilterChips options={[{ id: 'foreground', label: '前台窗口' }, { id: 'all', label: '所有窗口' }]} value={windowTarget} onChange={value => setWindowTarget(value as 'foreground' | 'all')} allLabel={null} /></View>}
          {selected.params?.filter(param => param.id === 'count').map(param => <View key={param.id} style={{ marginTop: 9 }}><T bold style={{ fontSize: 11.5, marginBottom: 4 }}>{param.label}</T><View style={r.stepper}><Pressable accessibilityLabel="减少数量" disabled={countOf(selected) <= param.min} onPress={() => setCounts(old => ({ ...old, [selected.id]: Math.max(param.min, countOf(selected) - (param.step ?? 1)) }))}><Icon name="remove-circle-outline" size={22} color={countOf(selected) <= param.min ? c.faint : c.blue} /></Pressable><T bold style={{ minWidth: 34, textAlign: 'center' }}>{countOf(selected)}</T><Pressable accessibilityLabel="增加数量" disabled={countOf(selected) >= param.max} onPress={() => setCounts(old => ({ ...old, [selected.id]: Math.min(param.max, countOf(selected) + (param.step ?? 1)) }))}><Icon name="add-circle-outline" size={22} color={countOf(selected) >= param.max ? c.faint : c.blue} /></Pressable></View></View>)}
          <View style={{ marginTop: 12 }}>{runningCount(selected) > 0 && selected.mode === 'persist' ? <Button label="停止这个玩法" secondary danger icon="stop-circle-outline" onPress={() => { stop(selected); setSelected(null); }} /> : <Button label={isWindowLocked(selected) ? '电脑端未开启窗口扰动' : '在电脑上播放'} icon="play" disabled={isWindowLocked(selected) || busy} onPress={() => { const item = selected; play(item); setSelected(null); }} />}</View>
        </View>}
      </View>
    </Modal>

    <Modal transparent visible={!!selectedId} animationType="slide" onRequestClose={() => setSelectedId(null)}>
      <View style={s.modalBackdrop}><Pressable accessibilityLabel="关闭管理面板" style={StyleSheet.absoluteFill} onPress={() => setSelectedId(null)} />
        {pets.find(pet => pet.id === selectedId) && (() => { const pet = pets.find(item => item.id === selectedId)!; return <View style={s.sheet}>
          <View style={s.between}><T bold style={{ fontSize: 19 }}>照顾一下{pet.name}</T><Pressable accessibilityLabel="关闭" hitSlop={15} onPress={() => setSelectedId(null)}><Icon name="close" /></Pressable></View>
          <View style={{ alignItems: 'center', marginVertical: 8 }}><StickerArt id={pet.stickerId} size={110} /></View>
          <View style={s.between}><T style={{ fontSize: 12.5 }}>贴纸大小</T><View style={s.row}><Button label="−" secondary disabled={busy || pet.scale <= .2} onPress={() => void send({ type: 'pet.update', petId: pet.id, patch: { scale: Math.max(.2, +(pet.scale - .1).toFixed(1)) } })} /><T style={{ minWidth: 42, textAlign: 'center' }}>{Math.round(pet.scale * 100)}%</T><Button label="＋" secondary disabled={busy || pet.scale >= 2.5} onPress={() => void send({ type: 'pet.update', petId: pet.id, patch: { scale: Math.min(2.5, +(pet.scale + .1).toFixed(1)) } })} /></View></View>
          <View style={[s.between, { marginTop: 10 }]}><T style={{ fontSize: 12.5 }}>左右翻转</T><Switch accessibilityLabel="左右翻转" value={pet.flipped} disabled={busy} onValueChange={value => void send({ type: 'pet.update', petId: pet.id, patch: { flipped: value } })} trackColor={{ true: c.blue }} /></View>
          <View style={[s.between, { marginTop: 9, marginBottom: 14 }]}><T style={{ fontSize: 12.5 }}>锁定这张贴纸</T><Switch accessibilityLabel="锁定这张贴纸" value={pet.passthrough} disabled={busy} onValueChange={value => void send({ type: 'pet.update', petId: pet.id, patch: { passthrough: value } })} trackColor={{ true: c.blue }} /></View>
          <Button label="从电脑桌面移除" secondary danger loading={busy} icon="trash-outline" onPress={() => void send({ type: 'pet.remove', petId: pet.id }).then(ok => { if (ok) setSelectedId(null); })} />
        </View>; })()}
      </View>
    </Modal>
  </>;
}

const r = StyleSheet.create({
  connect: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'white', borderRadius: 17, borderWidth: 1, borderColor: c.border, padding: 10, marginBottom: 10 },
  connectIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  sectionTabs: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  domainRow: { flexDirection: 'row', gap: 5, marginBottom: 5 },
  domainTab: { flex: 1, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: 'white', borderWidth: 1, borderColor: c.border },
  domainTabActive: { backgroundColor: '#E2EEFF', borderColor: '#C4DCFF' },
  controlLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 },
  intensity: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 2 },
  stopAll: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, height: 30, borderRadius: 10, backgroundColor: '#FFF3F5' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { borderRadius: 17, borderWidth: 1, borderColor: c.border, backgroundColor: 'white', overflow: 'hidden' },
  thumb: { height: 92, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  thumbBadges: { position: 'absolute', left: 5, top: 5, flexDirection: 'row', gap: 3 },
  badge: { paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5, backgroundColor: 'rgba(255,255,255,.92)' },
  badgeText: { fontSize: 8.5, lineHeight: 11, color: c.soft },
  playDot: { position: 'absolute', right: 6, bottom: 6, width: 27, height: 27, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.94)' },
  playDotActive: { backgroundColor: '#49AA8D' },
  countBadge: { position: 'absolute', left: 6, bottom: 6, minWidth: 22, height: 18, paddingHorizontal: 5, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(73,170,141,.9)' },
  cardBody: { paddingHorizontal: 8, paddingTop: 5, paddingBottom: 7 },
  cardTitle: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cardDesc: { color: c.soft, fontSize: 9.5, lineHeight: 13, marginTop: 2 },
  cardHint: { color: c.faint, fontSize: 9, lineHeight: 12, marginTop: 2 },
  empty: { alignItems: 'center' },
  petGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pet: { alignItems: 'center', backgroundColor: 'white', padding: 10, borderRadius: 17, borderWidth: 1, borderColor: c.border },
  petTools: { position: 'absolute', right: 7, top: 7, flexDirection: 'row', alignItems: 'center', gap: 7 },
  gestures: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  gesture: { width: '31%', flexGrow: 1, backgroundColor: 'white', paddingVertical: 10, borderRadius: 14, alignItems: 'center', borderWidth: 1, borderColor: c.border },
  modeCard: { backgroundColor: 'white', borderRadius: 17, borderWidth: 1, borderColor: c.border, padding: 12 },
  detailThumb: { height: 160, marginTop: 9, borderRadius: 14, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
