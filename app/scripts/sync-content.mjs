// 从电脑端同步贴纸、状态、主题包、玩法和素材到手机端。
// 用法：npm run sync:content
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);

const ROOT = path.resolve(process.cwd());
// app/ 与桌面端源码同级；整个仓库克隆后不需要再配置绝对路径。
const DESKTOP = process.env.STICKER_DESKTOP ?? path.resolve(ROOT, '..');
const OUT_DATA = path.join(ROOT, 'src/lib/content.generated.ts');
const STICKERS_OUT = path.join(ROOT, 'assets/stickers');
const PLAYABLES_OUT = path.join(ROOT, 'assets/playables');
const SCENES_OUT = path.join(ROOT, 'assets/scenes');
const VIDEO_OUT = path.join(ROOT, 'assets/video');
const RIVE_OUT = path.join(ROOT, 'assets/rive');

function loadTs(file, mocks = {}) {
  let source = fs.readFileSync(file, 'utf8');
  // Vite-only globs are irrelevant for data export.
  source = source.replace(/import\.meta\.glob(?:<[^>]+>)?\([\s\S]*?\)/g, '({})');
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    fileName: file,
  }).outputText;
  const mod = { exports: {} };
  const localRequire = name => {
    if (Object.prototype.hasOwnProperty.call(mocks, name)) return mocks[name];
    if (name.startsWith('@/')) return require(path.join(DESKTOP, 'src', name.slice(2)));
    return require(name);
  };
  const context = vm.createContext({
    module: mod, exports: mod.exports, require: localRequire,
    __filename: file, __dirname: path.dirname(file), console, process, Buffer, setTimeout, clearTimeout,
  });
  vm.runInContext(js, context, { filename: file.replace(/\.ts$/, '.cjs') });
  return mod.exports;
}

const iconStub = new Proxy({}, { get: () => function Icon() { return null; } });
const packsModule = loadTs(path.join(DESKTOP, 'src/lib/packs.ts'));
const stickersModule = loadTs(path.join(DESKTOP, 'src/lib/stickers.ts'), { '@/lib/packs': packsModule });
const charactersModule = loadTs(path.join(DESKTOP, 'src/lib/characters.ts'), { '@/lib/stickers': stickersModule });
const playablesModule = loadTs(path.join(DESKTOP, 'src/domain/playables.ts'), { 'lucide-react': iconStub });

const PACKS = packsModule.PACKS;
const STICKERS = stickersModule.STICKERS;
const CHARACTERS = charactersModule.CHARACTERS;
const PLAYABLES = playablesModule.PLAYABLES;
const CATEGORIES = playablesModule.CATEGORIES;
const DOMAINS = playablesModule.DOMAINS;

fs.mkdirSync(STICKERS_OUT, { recursive: true });
fs.mkdirSync(PLAYABLES_OUT, { recursive: true });
fs.mkdirSync(SCENES_OUT, { recursive: true });
fs.mkdirSync(VIDEO_OUT, { recursive: true });
fs.mkdirSync(RIVE_OUT, { recursive: true });

// No stretching / resizing: the user explicitly wants the original sticker files.
for (const file of fs.readdirSync(path.join(DESKTOP, 'src/assets/stickers'))) {
  if (file.endsWith('.webp')) fs.copyFileSync(path.join(DESKTOP, 'src/assets/stickers', file), path.join(STICKERS_OUT, file));
}
for (const file of fs.readdirSync(path.join(DESKTOP, 'src/assets/playables'))) {
  if (file.endsWith('.webp')) fs.copyFileSync(path.join(DESKTOP, 'src/assets/playables', file), path.join(PLAYABLES_OUT, file));
}
for (let i = 1; i <= 3; i++) {
  fs.copyFileSync(path.join(DESKTOP, `src/assets/rooms/room-${i}.webp`), path.join(SCENES_OUT, `room-${i}.webp`));
}
fs.copyFileSync(path.join(DESKTOP, 'public/assets/dance-greenscreen.mp4'), path.join(VIDEO_OUT, 'dance-greenscreen.mp4'));
for (const file of fs.readdirSync(path.join(DESKTOP, 'src/assets/sticker-motion'))) {
  if (file.endsWith('.riv')) fs.copyFileSync(path.join(DESKTOP, 'src/assets/sticker-motion', file), path.join(RIVE_OUT, file));
}

const riveIds = new Set(fs.readdirSync(RIVE_OUT).filter(file => file.endsWith('.riv')).map(file => path.basename(file, '.riv')));
const stickerFiles = new Set(fs.readdirSync(STICKERS_OUT).filter(file => file.endsWith('.webp')));
const playableFiles = new Set(fs.readdirSync(PLAYABLES_OUT).filter(file => file.endsWith('.webp')));

const variantById = new Map();
const stickerImages = {};
const missingStickers = [];
for (const sticker of STICKERS) {
  const assetId = sticker.assetId ?? sticker.id;
  const file = `${assetId}.webp`;
  const fallback = `${sticker.id}.webp`;
  const actual = stickerFiles.has(file) ? file : stickerFiles.has(fallback) ? fallback : null;
  if (!actual) { missingStickers.push(sticker.id); continue; }
  stickerImages[sticker.id] = actual;
  variantById.set(sticker.id, {
    id: sticker.id,
    characterId: sticker.characterId,
    state: sticker.state,
    name: sticker.name,
    en: sticker.en,
    packId: sticker.packId,
    subject: sticker.subject,
    style: sticker.style,
    mood: sticker.mood,
    tags: sticker.tags,
    kind: sticker.video ? 'video' : riveIds.has(sticker.id) ? 'animated' : 'static',
    rive: riveIds.has(sticker.id),
    video: sticker.video ? { src: sticker.video.src, chroma: sticker.video.chroma } : null,
    phrase: sticker.phrase,
    accent: sticker.accent,
    glow: sticker.glow,
  });
}

const characters = CHARACTERS.map(character => {
  const variants = character.variants.map(variant => variantById.get(variant.id)).filter(Boolean);
  const defaultVariant = variants.find(variant => variant.state === 'default') ?? variants[0];
  return {
    id: character.id,
    name: character.name,
    en: character.en,
    packId: character.packId,
    subject: character.subject,
    style: character.style,
    mood: character.mood,
    tags: character.tags,
    variants,
    defaultVariant,
  };
}).filter(character => character.defaultVariant);

const categoryById = new Map(CATEGORIES.map(category => [category.id, category]));
const playableImages = {};
const playables = PLAYABLES.map(playable => {
  const file = `${playable.engine}-${playable.kind}.webp`;
  if (playableFiles.has(file)) playableImages[playable.id] = file;
  const category = categoryById.get(playable.category);
  return {
    id: playable.id,
    engine: playable.engine,
    kind: playable.kind,
    name: playable.name,
    description: playable.description,
    category: playable.category,
    domain: category?.domain ?? (playable.engine === 'prank' ? 'pranks' : playable.engine === 'distort' || playable.engine === 'window' ? 'disturb' : 'effects'),
    mode: playable.mode,
    hint: playable.hint ?? null,
    scary: !!playable.scary,
    stackable: !!playable.stackable,
    params: playable.params ?? null,
    thumb: playableFiles.has(file) ? file : null,
  };
});

const lines = [];
lines.push('// Generated by scripts/sync-content.mjs. Do not edit by hand.');
lines.push('export type StickerKind = "static" | "animated" | "video";');
lines.push('export interface StickerVariant {');
lines.push('  id: string; characterId: string; state: string; name: string; en: string; packId: string;');
lines.push('  subject: string; style: string; mood: string; tags: string[]; kind: StickerKind;');
lines.push('  rive: boolean; video: { src: string; chroma: unknown } | null; phrase: string; accent: string; glow: string;');
lines.push('}');
lines.push('export interface Character {');
lines.push('  id: string; name: string; en: string; packId: string; subject: string; style: string; mood: string; tags: string[];');
lines.push('  variants: StickerVariant[]; defaultVariant: StickerVariant;');
lines.push('}');
lines.push('export interface StickerPack { id: string; title: string; short: string; tagline: string; coverStickerId: string; accent: string; glow: string; tags: string[] }');
lines.push('export interface PlayParam { id: "count"; label: string; min: number; max: number; step?: number; default: number }');
lines.push('export interface Playable {');
lines.push('  id: string; engine: "effect" | "prank" | "distort" | "window" | "combo"; kind: string; name: string; description: string;');
lines.push('  category: string; domain: "effects" | "pranks" | "disturb"; mode: "once" | "persist"; hint: string | null;');
lines.push('  scary: boolean; stackable: boolean; params: PlayParam[] | null; thumb: string | null;');
lines.push('}');
lines.push('export interface PlayCategory { id: string; domain: "effects" | "pranks" | "disturb"; title: string; description: string; tint: string; ink: string }');
lines.push('export type PlayDomain = "effects" | "pranks" | "disturb";');
lines.push('export interface DomainMeta { id: PlayDomain; title: string; subtitle: string }');
lines.push('');
lines.push(`export const PACKS: StickerPack[] = ${JSON.stringify(PACKS.map(p => ({ id: p.id, title: p.title, short: p.short, tagline: p.tagline, coverStickerId: p.coverStickerId, accent: p.accent, glow: p.glow, tags: p.tags })), null, 2)};`);
lines.push(`export const STICKERS: StickerVariant[] = ${JSON.stringify([...variantById.values()], null, 2)};`);
lines.push(`export const CHARACTERS: Character[] = ${JSON.stringify(characters, null, 2)};`);
lines.push(`export const PLAYABLES: Playable[] = ${JSON.stringify(playables, null, 2)};`);
lines.push(`export const CATEGORIES: PlayCategory[] = ${JSON.stringify(CATEGORIES.map(c => ({ id: c.id, domain: c.domain, title: c.title, description: c.description, tint: c.tint, ink: c.ink })), null, 2)};`);
lines.push(`export const DOMAINS: Record<PlayDomain, DomainMeta> = ${JSON.stringify({
  effects: { id: 'effects', title: DOMAINS.effects.title, subtitle: DOMAINS.effects.subtitle },
  pranks: { id: 'pranks', title: DOMAINS.pranks.title, subtitle: DOMAINS.pranks.subtitle },
  disturb: { id: 'disturb', title: DOMAINS.disturb.title, subtitle: DOMAINS.disturb.subtitle },
}, null, 2)};`);
lines.push('');
lines.push('export const STICKER_IMAGES: Record<string, number> = {');
for (const [id, file] of Object.entries(stickerImages)) lines.push(`  ${JSON.stringify(id)}: require('../../assets/stickers/${file}'),`);
lines.push('};');
lines.push('export const PLAYABLE_IMAGES: Record<string, number> = {');
for (const [id, file] of Object.entries(playableImages)) lines.push(`  ${JSON.stringify(id)}: require('../../assets/playables/${file}'),`);
lines.push('};');
lines.push('export const ROOM_IMAGES: number[] = [');
for (let i = 1; i <= 3; i++) lines.push(`  require('../../assets/scenes/room-${i}.webp'),`);
lines.push('];');
lines.push('');
fs.writeFileSync(OUT_DATA, lines.join('\n'));

console.log(`packs=${PACKS.length} characters=${characters.length} variants=${variantById.size} playables=${playables.length}`);
console.log(`sticker images=${Object.keys(stickerImages).length} playable images=${Object.keys(playableImages).length}`);
if (missingStickers.length) console.warn('missing sticker assets:', missingStickers.join(', '));
console.log('\n新增图片后 Metro 可能缓存不到文件列表；请重启开发服务器：npm run start:clear');
