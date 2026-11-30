import { ReactNode } from 'react';
import { Pressable, ScrollView, StyleProp, StyleSheet, TextInput, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Icon, T } from './ui';
import { colors as c, font } from '../lib/theme';

/** 页面标题：统一收紧上下留白，避免每个页面各写一套 margin。 */
export function ScreenTitle({ title, subtitle, right, style }: {
  title: string; subtitle?: string; right?: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  return <View style={[l.titleBlock, style]}>
    <View style={l.titleRow}><T bold style={l.title}>{title}</T>{right}</View>
    {!!subtitle && <T style={l.subtitle}>{subtitle}</T>}
  </View>;
}

/** 搜索框：固定高度 + 显式行高，避免字体原生行高把输入框撑高。 */
export function SearchField({ value, onChangeText, placeholder, style }: {
  value: string; onChangeText: (value: string) => void; placeholder: string; style?: StyleProp<ViewStyle>;
}) {
  return <View style={[l.search, style]}>
    <Icon name="search-outline" size={17} color={c.faint} />
    <TextInput
      accessibilityLabel={placeholder}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={c.faint}
      returnKeyType="search"
      style={l.searchInput}
    />
    {!!value && <Pressable accessibilityLabel="清除搜索" hitSlop={8} onPress={() => onChangeText('')}><Icon name="close-circle" size={17} color={c.faint} /></Pressable>}
  </View>;
}

export type ChipOption = { id: string; label: string; count?: number };

/** 横向筛选条：比换行 Tag 更紧凑，20 个主题包也不会把页面顶高。 */
export function FilterChips({ options, value, onChange, allLabel = '全部', style, contentStyle }: {
  options: readonly ChipOption[]; value: string; onChange: (id: string) => void;
  allLabel?: string | null; style?: StyleProp<ViewStyle>; contentStyle?: StyleProp<ViewStyle>;
}) {
  const chips = allLabel === null ? options : [{ id: '', label: allLabel }, ...options];
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={style} contentContainerStyle={[l.chipRow, contentStyle]}>
    {chips.map(option => {
      const active = option.id === value;
      return <Pressable key={option.id || 'all'} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => onChange(option.id)} style={[l.chip, active && l.chipActive]}>
        <T style={[l.chipText, active && l.chipTextActive]}>{option.label}{option.count !== undefined ? ` ${option.count}` : ''}</T>
      </Pressable>;
    })}
  </ScrollView>;
}

export function AppHeader({ title = '贴纸宝宝', brand = true, online, onPressStatus }: {
  title?: string; brand?: boolean; online: boolean; onPressStatus: () => void;
}) {
  return <View style={l.header}>
    {brand
      ? <View style={l.brand}><Image source={require('../../assets/brand/logo.webp')} style={l.logo} /><T bold style={l.brandTitle}>{title}</T></View>
      : <T bold style={l.pageTitle}>{title}</T>}
    <Pressable accessibilityRole="button" accessibilityLabel="查看电脑连接状态" hitSlop={8} onPress={onPressStatus} style={l.status}>
      <View style={[l.statusDot, { backgroundColor: online ? c.green : '#A8BEDB' }]} />
      <T style={[l.statusText, { color: online ? c.green : '#7690AF' }]}>{online ? '电脑已连接' : '连接电脑'}</T>
      <Icon name="chevron-forward" size={10} color="#94ABC7" />
    </Pressable>
  </View>;
}

const l = StyleSheet.create({
  titleBlock: { marginBottom: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontSize: 23, lineHeight: 29 },
  subtitle: { color: c.soft, fontSize: 12, lineHeight: 16, marginTop: 2 },
  search: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 13, borderWidth: 1, borderColor: c.border, backgroundColor: 'white' },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 0, paddingHorizontal: 0, fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: c.ink, includeFontPadding: false },
  chipRow: { gap: 6, paddingRight: 8 },
  chip: { height: 30, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: c.border, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center' },
  chipActive: { borderColor: '#C4DCFF', backgroundColor: '#E2EEFF' },
  chipText: { color: c.soft, fontSize: 11.5, lineHeight: 15 },
  chipTextActive: { color: c.blue },
  header: { width: '100%', maxWidth: 700, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 6 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  logo: { width: 26, height: 26, borderRadius: 8 },
  brandTitle: { fontSize: 16, lineHeight: 20 },
  pageTitle: { fontSize: 18, lineHeight: 22 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 13, backgroundColor: '#E7F0FC' },
  statusDot: { width: 5, height: 5, borderRadius: 3 },
  statusText: { fontSize: 9.5, lineHeight: 12 },
});
