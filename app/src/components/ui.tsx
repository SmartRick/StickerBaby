import { Ionicons } from '@expo/vector-icons';
import { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, TextProps, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { colors as c, font, lineFor } from '../lib/theme';
import { STICKER_IMAGES } from '../lib/catalog';

export function T({ bold, style, ...props }: TextProps & { bold?: boolean }) {
  const flat = StyleSheet.flatten(style) ?? {};
  const size = typeof flat.fontSize === 'number' ? flat.fontSize : 14;
  const lineHeight = typeof flat.lineHeight === 'number' ? undefined : lineFor(size);
  return <Text {...props} style={[{ fontFamily: bold ? font.bold : font.regular, color: c.ink, fontSize: 14, includeFontPadding: false }, style, lineHeight ? { lineHeight } : null]} />;
}
export type IconName = keyof typeof Ionicons.glyphMap;
export function Icon({ name, size = 20, color = c.blue }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}
export function Button({ label, onPress, icon, secondary, loading, disabled, style, danger }: {
  label: string; onPress: () => void; icon?: IconName; secondary?: boolean; loading?: boolean;
  disabled?: boolean; style?: StyleProp<ViewStyle>; danger?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled || loading}
    onPress={onPress} style={({ pressed }) => [s.button, secondary && s.secondary, danger && s.danger,
      (disabled || loading) && { opacity: .5 }, pressed && { opacity: .8, transform: [{ scale: .98 }] }, style]}>
    {loading ? <ActivityIndicator color={secondary ? c.blue : 'white'} size="small" /> : icon ? <Icon name={icon} color={secondary ? (danger ? c.red : c.blue) : 'white'} size={17} /> : null}
    <T bold style={{ color: secondary ? (danger ? c.red : c.blue) : 'white', fontSize: 14 }}>{label}</T>
  </Pressable>;
}
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}
export function SectionTitle({ title, note, action, onPress }: { title: string; note?: string; action?: string; onPress?: () => void }) {
  return <View style={s.section}><View style={{ flex: 1 }}><T bold style={{ fontSize: 17 }}>{title}</T>{note && <T style={s.note}>{note}</T>}</View>
    {action && <Pressable accessibilityRole="button" onPress={onPress} hitSlop={10} style={s.action}><T style={{ color: c.soft, fontSize: 11.5 }}>{action}</T><Icon name="chevron-forward" size={12} color={c.soft} /></Pressable>}
  </View>;
}
export function StickerArt({ id, size = 80 }: { id: string; size?: number }) {
  if (!STICKER_IMAGES[id]) return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', gap: 8 }}><Icon name="image-outline" size={size * .4} color={c.faint} /><T style={{ fontSize: 10, color: c.soft }}>电脑上的贴纸</T></View>;
  return <Image source={STICKER_IMAGES[id]} contentFit="contain" style={{ width: size, height: size }} accessibilityLabel="手绘动物贴纸" />;
}
export function Tag({ text, active = false, onPress }: { text: string; active?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[s.tag, active && s.tagActive]}><T bold={active} style={{ color: active ? c.blue : c.soft, fontSize: 12 }}>{text}</T></Pressable>;
}
export const s = StyleSheet.create({
  card: { borderRadius: 20, backgroundColor: 'white', borderWidth: 1, borderColor: c.border, padding: 14 },
  button: { minHeight: 42, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 14, backgroundColor: c.blue, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  secondary: { backgroundColor: c.pale }, danger: { backgroundColor: '#FFF0F2' },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 30 },
  note: { color: c.soft, fontSize: 12, marginTop: 2 },
  tag: { minHeight: 30, paddingHorizontal: 12, paddingVertical: 0, justifyContent: 'center', borderRadius: 11, backgroundColor: 'white', borderWidth: 1, borderColor: c.border },
  tagActive: { backgroundColor: '#E2EEFF', borderColor: '#C4DCFF' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  hint: { color: c.soft, fontSize: 12 },
  input: { borderWidth: 1, borderColor: c.border, backgroundColor: '#F7FAFF', borderRadius: 13, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, lineHeight: 18, color: c.ink, minHeight: 42, includeFontPadding: false },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(28,48,78,.28)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: c.background, padding: 18, paddingBottom: 24, borderTopLeftRadius: 26, borderTopRightRadius: 26, width: '100%', maxWidth: 700, alignSelf: 'center' },
});
