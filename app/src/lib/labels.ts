import type { StickerKind } from './catalog';

export const STATE_LABELS: Record<string, string> = {
  default: '默认',
  idle: '发呆',
  sleep: '睡觉',
  peek: '趴边',
  drag: '被拖拽',
  happy: '开心',
  walk: '走动',
  wave: '招手',
  wink: '眨眼',
  surprise: '惊醒',
  love: '抱爱心',
  nap: '打瞌睡',
  work: '工作',
  snack: '吃饼干',
  drink: '喝奶茶',
  music: '听音乐',
  'artwork-2': '插画 2',
  'artwork-3': '插画 3',
  'artwork-4': '插画 4',
};

export const KIND_LABELS: Record<StickerKind, string> = {
  static: '静态',
  animated: '动态',
  video: '视频',
};

export const KIND_SHORT: Record<StickerKind, string> = {
  static: '静',
  animated: '动',
  video: '视频',
};

export function stateLabel(state: string) {
  return STATE_LABELS[state] ?? state;
}

export function packLabel(packId: string) {
  return packId;
}
