import { useMemo, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Button, Icon, StickerArt, T, s } from '../components/ui';
import { FilterChips, SearchField } from '../components/layout';
import { CHARACTERS, PACKS, type Character } from '../lib/catalog';
import { KIND_LABELS, stateLabel } from '../lib/labels';
import { colors as c } from '../lib/theme';
import { useApp } from '../lib/store';

const FORMATS = [
  { id: 'all', label: '全部' },
  { id: 'static', label: '静态' },
  { id: 'animated', label: '动态' },
  { id: 'video', label: '视频' },
];

export function Library() {
  const { select, navigate, send, toast, online, busy, desktop } = useApp();
  const { width } = useWindowDimensions();
  const [pack, setPack] = useState('');
  const [format, setFormat] = useState('all');
  const [query, setQuery] = useState('');
  const [onDesktopOnly, setOnDesktopOnly] = useState(false);
  const [selected, setSelected] = useState<Character | null>(null);
  const [poseId, setPoseId] = useState<string | null>(null);
  const tile = (Math.min(width, 700) - 42) / 2;
  const petKey = (desktop?.pets ?? []).map(pet => pet.stickerId).sort().join('|');
  const petIds = useMemo(() => new Set(petKey ? petKey.split('|') : []), [petKey]);

  const packOptions = useMemo(
    () => PACKS.map(item => ({ id: item.id, label: item.short })),
    []
  );

  const filtered = useMemo(() => {
    const token = query.trim().toLowerCase();
    return CHARACTERS.filter(character => {
      if (pack && character.packId !== pack) return false;
      if (format !== 'all' && !character.variants.some(variant => variant.kind === format)) return false;
      if (onDesktopOnly && !character.variants.some(variant => petIds.has(variant.id))) return false;
      if (!token) return true;
      const packTitle = PACKS.find(item => item.id === character.packId)?.title ?? '';
      return `${character.name} ${character.en} ${packTitle} ${character.tags.join(' ')}`.toLowerCase().includes(token);
    });
  }, [format, onDesktopOnly, pack, petIds, query]);

  const variantCount = filtered.reduce((count, character) => count + character.variants.length, 0);
  const onDesktopCount = CHARACTERS.filter(character => character.variants.some(variant => petIds.has(variant.id))).length;
  const pose = selected ? (selected.variants.find(variant => variant.id === poseId) ?? selected.defaultVariant) : null;
  const packTitle = selected ? PACKS.find(item => item.id === selected.packId)?.title ?? '' : '';
  const activePackTitle = PACKS.find(item => item.id === pack)?.title;
  const desktopCountOf = (character: Character) => character.variants.filter(variant => petIds.has(variant.id)).length;
  const selectedInstances = selected ? (desktop?.pets ?? []).filter(pet => selected.variants.some(variant => variant.id === pet.stickerId)) : [];

  const openDetail = (character: Character) => {
    setSelected(character);
    setPoseId(character.defaultVariant.id);
  };

  const addToDesktop = () => {
    if (!selected || !pose) return;
    if (!online) {
      setSelected(null);
      navigate('devices');
      return;
    }
    void send({ type: 'pet.add', stickerId: pose.id }).then(ok => {
      if (ok) toast(`「${selected.name}」已经贴到电脑桌面啦`);
    });
  };
  const removeFromDesktop = () => {
    if (!selected || selectedInstances.length === 0) return;
    Alert.alert('从电脑桌面移除？', `「${selected.name}」在桌面上的 ${selectedInstances.length} 张会被移除，贴纸库不受影响。`, [
      { text: '取消', style: 'cancel' },
      { text: '移除', style: 'destructive', onPress: () => { void (async () => { for (const pet of selectedInstances) { if (!await send({ type: 'pet.remove', petId: pet.id })) return; } toast(`「${selected.name}」已从电脑桌面移除`); })(); } },
    ]);
  };

  return <>
    <SearchField value={query} onChangeText={setQuery} placeholder="搜名字、动物、标签或主题包" style={{ marginBottom: 8 }} />
    <FilterChips options={packOptions} value={pack} onChange={setPack} style={{ marginBottom: 7 }} />
    <View style={l.filterLine}>
      <FilterChips options={FORMATS} value={format} onChange={setFormat} allLabel={null} contentStyle={{ paddingRight: 0 }} style={{ flex: 1 }} />
      <Pressable accessibilityRole="button" accessibilityState={{ selected: onDesktopOnly }} onPress={() => setOnDesktopOnly(value => !value)} style={[l.desktopChip, onDesktopOnly && l.desktopChipActive]}>
        <Icon name="desktop-outline" size={13} color={onDesktopOnly ? c.blue : c.soft} />
        <T style={{ fontSize: 10.5, color: onDesktopOnly ? c.blue : c.soft }}>在桌面{onDesktopCount ? ` ${onDesktopCount}` : ''}</T>
      </Pressable>
    </View>
    <View style={l.resultLine}>
      <T bold style={{ fontSize: 15 }}>{pack ? activePackTitle : '全部小伙伴'}</T>
      <T style={{ color: c.faint, fontSize: 10.5 }}>{filtered.length} 位 · {variantCount} 个状态</T>
    </View>
    <FlatList
      data={filtered}
      keyExtractor={item => item.id}
      numColumns={2}
      scrollEnabled={false}
      columnWrapperStyle={{ gap: 10 }}
      contentContainerStyle={{ gap: 10 }}
      ListEmptyComponent={<T style={[s.hint, { paddingVertical: 26, textAlign: 'center' }]}>没找到匹配的贴纸，换个筛选或关键词试试。</T>}
      renderItem={({ item }) => {
        const defaultVariant = item.defaultVariant;
        const onDesktop = desktopCountOf(item);
        return <Pressable accessibilityRole="button" accessibilityLabel={`查看${item.name}`} onPress={() => openDetail(item)} style={[l.tile, { width: tile }]}>
          <View style={[l.art, { backgroundColor: defaultVariant.accent }]}>
            <StickerArt id={defaultVariant.id} size={Math.min(126, tile - 22)} />
            <View style={l.badges}>
              <View style={l.badge}><T style={l.badgeText}>{KIND_LABELS[defaultVariant.kind]}</T></View>
              {item.variants.length > 1 && <View style={[l.badge, l.badgeStates]}><T style={[l.badgeText, { color: c.blue }]}>{item.variants.length} 状态</T></View>}
            </View>
            {onDesktop > 0 && <View style={l.desktopBadge}><Icon name="desktop-outline" size={10} color="#367653" /><T style={{ fontSize: 9, color: '#367653' }}>×{onDesktop}</T></View>}
          </View>
          <View style={l.tileBody}>
            <View style={l.nameLine}><T bold style={{ fontSize: 13, flex: 1 }} numberOfLines={1}>{item.name}</T><View style={l.plus}><Icon name="add" size={15} /></View></View>
            <T style={l.meta} numberOfLines={1}>{item.en} · {PACKS.find(p => p.id === item.packId)?.short ?? '贴纸'}</T>
            <T style={l.tags} numberOfLines={1}>{item.tags.slice(0, 3).join(' · ')}</T>
          </View>
        </Pressable>;
      }}
    />

    <Modal transparent visible={!!selected} animationType="slide" onRequestClose={() => setSelected(null)}>
      <View style={s.modalBackdrop}>
        <Pressable accessibilityLabel="关闭贴纸详情" onPress={() => setSelected(null)} style={StyleSheet.absoluteFill} />
        {selected && pose && <View style={s.sheet}>
          <View style={s.between}><View style={{ flex: 1 }}><T bold style={{ fontSize: 19 }}>{selected.name}</T><T style={[s.hint, { marginTop: 2 }]}>{selected.en} · {packTitle}</T></View><Pressable accessibilityLabel="关闭" hitSlop={14} onPress={() => setSelected(null)}><Icon name="close" color={c.soft} /></Pressable></View>
          <View style={[l.detailArt, { backgroundColor: pose.accent }]}><StickerArt id={pose.id} size={150} /><View style={[l.kind, { left: 10, top: 10 }]}><T style={l.badgeText}>{KIND_LABELS[pose.kind]}</T></View></View>
          {selected.variants.length > 1 && <View style={{ marginTop: 10 }}><T bold style={{ fontSize: 12, marginBottom: 4 }}>切换状态</T><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>{selected.variants.map(variant => <Pressable key={variant.id} onPress={() => setPoseId(variant.id)} style={[l.stateChip, variant.id === pose.id && l.stateChipActive]}><T style={{ fontSize: 10.5, color: variant.id === pose.id ? c.blue : c.soft }}>{stateLabel(variant.state)}</T></Pressable>)}</ScrollView></View>}
          <T style={[s.hint, { marginTop: 8 }]}>{pose.phrase}</T>
          <T style={l.detailMeta}>标签：{selected.tags.slice(0, 5).join(' · ')}{selectedInstances.length > 0 ? ` · 在桌面 ×${selectedInstances.length}` : ''}</T>
          <View style={{ marginTop: 10 }}><Button label={online ? (selectedInstances.length > 0 ? '再放一只' : '贴到电脑桌面') : '连接电脑后贴到桌面'} icon="add-circle-outline" loading={busy} onPress={addToDesktop} /><Button label="放到手机展示台" secondary style={{ marginTop: 7 }} onPress={() => { select(pose.id); setSelected(null); navigate('home'); }} />{selectedInstances.length > 0 && <Button label={`从电脑桌面移除${selectedInstances.length > 1 ? ` ×${selectedInstances.length}` : ''}`} secondary danger icon="trash-outline" disabled={!online} style={{ marginTop: 7 }} onPress={removeFromDesktop} />}</View>
        </View>}
      </View>
    </Modal>
  </>;
}

const l = StyleSheet.create({
  filterLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  desktopChip: { height: 30, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, borderRadius: 10, borderWidth: 1, borderColor: c.border, backgroundColor: 'white' },
  desktopChipActive: { borderColor: '#C4DCFF', backgroundColor: '#E2EEFF' },
  resultLine: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 8, paddingHorizontal: 1 },
  tile: { borderRadius: 18, borderWidth: 1, borderColor: c.border, backgroundColor: 'white', overflow: 'hidden' },
  art: { alignItems: 'center', justifyContent: 'center', paddingVertical: 9, margin: 6, marginBottom: 0, borderRadius: 14 },
  badges: { position: 'absolute', top: 5, left: 5, flexDirection: 'row', gap: 3 },
  badge: { paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5, backgroundColor: 'rgba(255,255,255,.9)' },
  badgeStates: { backgroundColor: '#EAF3FF' },
  badgeText: { fontSize: 8.5, lineHeight: 11, color: c.soft },
  desktopBadge: { position: 'absolute', top: 5, right: 5, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 4, paddingVertical: 2, borderRadius: 5, backgroundColor: '#E8F7ED' },
  tileBody: { paddingHorizontal: 9, paddingTop: 5, paddingBottom: 7 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  plus: { width: 24, height: 24, borderRadius: 9, backgroundColor: c.pale, alignItems: 'center', justifyContent: 'center' },
  meta: { color: c.soft, fontSize: 9.5, lineHeight: 12, marginTop: 1 },
  tags: { color: c.faint, fontSize: 9, lineHeight: 12, marginTop: 1 },
  detailArt: { height: 178, marginTop: 10, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  kind: { position: 'absolute', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 7, backgroundColor: 'rgba(255,255,255,.92)' },
  stateChip: { minHeight: 28, paddingHorizontal: 10, justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderColor: c.border, backgroundColor: 'white' },
  stateChipActive: { borderColor: '#C4DCFF', backgroundColor: '#E2EEFF' },
  detailMeta: { color: c.faint, fontSize: 10, lineHeight: 14, marginTop: 6 },
});
