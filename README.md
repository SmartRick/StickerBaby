# 🐾 贴纸宝宝 · Sticker Baby

**把可爱，贴进每一天。**  
桌面上真的能跑、能拖、能撞、还能发疯的贴纸宠物。

[![Tauri 2](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)](https://tauri.app)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Expo 54](https://img.shields.io/badge/Expo-54-000020?logo=expo&logoColor=white)](https://expo.dev)
[![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011-0078D4?logo=windows&logoColor=white)](#快速开始)
[![Release](https://img.shields.io/github/v/release/SmartRick/StickerBaby?display_name=tag&sort=semver)](https://github.com/SmartRick/StickerBaby/releases)
[![License](https://img.shields.io/badge/License-Apache--2.0-6DA544)](LICENSE)

<img src="docs/media/hero.webp" alt="贴纸宝宝桌面" width="100%">

**贴纸宝宝**是一款桌面宠物 + 贴纸工具：把各种手绘小伙伴放到桌面上，陪你工作、学习、发呆。它不只是会卖萌，还能在桌面上滑行、漂浮、坠落、堆叠，或者突然给你放一场烟花。

- 🐾 **150+ 位角色、230+ 个状态**：22 个主题包，静态 / Rive 动态 / 视频贴纸混合。
- 🖱️ **真的住在桌面上**：两层透明悬浮层、像素级命中、点击穿透、不抢焦点。
- 💥 **70 种玩法**：26 种全屏特效、22 种恶作剧、17 种屏幕扰动、4 种真实窗口扰动和 1 个组合玩法。
- 📱 **手机遥控**：同一 Wi-Fi 自动发现电脑，人工确认配对后，用手机贴贴纸、放特效、换运动模式。
- 🎨 **自制贴纸**：图片抠图、视频绿幕贴纸，以及完全在本地的“AI 生成”。
- 🧳 **绿色便携**：贴纸、模型、设置和配对会话都在软件旁的 `data/`，整个目录拷走就能换电脑。

<p align="center">
  <a href="#桌面上的小生命">桌面贴纸</a> ·
  <a href="#70-种玩法随时发疯">玩法</a> ·
  <a href="#手机遥控局域网">手机遥控</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#架构">架构</a>
</p>

## 下载

- **Windows 10 / 11**：从 [Releases](https://github.com/SmartRick/StickerBaby/releases/latest) 下载 `StickerBaby_0.1.0_x64-setup.exe`（推荐）或 `StickerBaby_0.1.0_x64_zh-CN.msi`。安装包未做代码签名，SmartScreen 提示“未知发布者”时选择“更多信息 → 仍要运行”。
- **Android**：下载 `StickerBaby_0.1.0_android.apk`，允许“安装未知应用”后侧载。APK 使用调试签名，适合体验和局域网遥控测试；正式上架需要配置自己的发布签名。

## 桌面上的小生命

<p align="center">
  <img src="docs/media/stickers.gif" alt="桌面贴纸与锦鲤特效" width="90%">
</p>

- **两种贴纸层**：`pet` 置顶层放贴纸与全屏玩法，`pet-desktop` 桌面层让贴纸待在其他窗口之下。
- **点击穿透**：平时鼠标直接穿过贴纸层；Rust 以 120Hz 轮询全局光标，前端按贴纸 alpha 像素命中，只有真正点到贴纸时才切换穿透。点贴纸不会抢走浏览器 / 游戏的焦点。
- **手感**：拖拽会拎起倾斜拉伸，甩出有惯性和撞边回弹；滚轮缩放，Shift+滚轮旋转，右键菜单，中键手势。
- **四种运动模式**：悬浮（拖到哪停在哪）、滑冰（跟手滑行、摩擦、挤压回弹）、太空（无重力漂浮）、重力（下落堆叠）。太空和重力用 Matter.js 弹簧拖拽，滑冰保留自带的滑行手感。
- **多状态角色**：拖拽、点击、闲置会切换不同姿势；同一角色的不同插画也可以作为手动状态。
- **互动反馈**：单击 Q 弹 + 粒子 + 台词，双击转圈，来回蹭抚摸；点击粒子可以按贴纸单独设置。

## 70 种玩法，随时发疯

全屏特效、恶作剧和屏幕扰动都跑在置顶透明层里，真实窗口扰动则直接移动其他应用窗口，结束后精确还原。

| 金币雨 | Win95 错误弹窗 |
|:---:|:---:|
| <img src="docs/media/effects.gif" alt="金币雨特效" width="100%"> | <img src="docs/media/pranks.gif" alt="恶作剧" width="100%"> |

| 全屏特效 | 恶作剧 | 屏幕扰动 |
|:---:|:---:|:---:|
| <img src="docs/media/effects.webp" alt="全屏特效页" width="100%"> | <img src="docs/media/pranks.webp" alt="恶作剧页" width="100%"> | <img src="docs/media/disturb.webp" alt="屏幕扰动页" width="100%"> |

- **全屏特效**：烟花、爱心雨、金币雨、钞票枪、流星、樱花、下雪、萤火虫、彩带礼花、奥特曼、黑客帝国……
- **恶作剧**：屏幕裂痕、破碎、血迹、手印、恐怖涂鸦、Win95 错误弹窗、熊猫烧香、桌面爬虫、电视雪花。
- **屏幕扰动**：整体抖动、爆炸震荡、倾斜、波浪、局部弯曲、色差、撕裂、模糊、数字故障，以及真实窗口的抖动 / 弹跳 / 错位。
- **可控**：每个玩法有数量、强度参数；可以单独停止、按领域停止、`Ctrl+Alt+Q` 一键清场；窗口扰动能还原。

## 手机遥控（局域网）

<p align="center">
  <img src="docs/media/phone.webp" alt="贴纸宝宝手机端" width="320">
</p>

手机端在仓库的 [`app/`](app/) 目录，Expo SDK 54，和电脑端共享同一套主题包、贴纸和玩法素材。

1. 电脑版 **设置 → 手机遥控** 打开开关，电脑监听 TCP **38471**，设置页会列出所有私有 IPv4 地址。
2. 手机与电脑连同一 Wi-Fi，在手机 **连接** 页自动发现并点选电脑。
3. 电脑弹出确认窗口，点 **允许连接** 完成配对；之后可以在手机上管理桌面贴纸、播放特效、切换运动模式。
4. 配对会话保存在 `data/lan.json`，关闭遥控或重启电脑端后仍可直接重连；也可以在设置页手动移除手机。

**安全边界：**

- 接收器只接受私有 IPv4 来源；配对必须由电脑端人工确认。
- 手机指令走白名单（贴纸增删 / 缩放 / 翻转 / 锁定、桌面设置、手势、全部玩法），不转发任意 `invoke`、文件路径或系统命令。
- 待确认请求 90 秒过期，单 IP 每分钟最多 5 次，最多保留 8 台已配对手机。
- 局域网内是明文 HTTP，只应在可信网络使用，不应转发到公网。

协议与验收说明见 [`app/docs/lan-protocol.md`](app/docs/lan-protocol.md)。

## 贴纸库与内容

| 贴纸库 | 我的桌面 |
|:---:|:---:|
| <img src="docs/media/library.webp" alt="主题包抽屉" width="100%"> | <img src="docs/media/desktop.webp" alt="我的桌面" width="100%"> |

- **主题包 → 角色 → 状态** 三层数据模型，搜索、主题包、格式、多状态、在桌面等筛选组合。
- **原神主题包**：26 位角色、48 张同人插画，按角色拆成 `artwork-2/3/4` 手动变体。
- **吉伊卡哇主题包**：吉伊 / 小八 / 乌萨奇，15 组主题、60 张透明贴纸，每组 4 个可选姿势。
- **贴纸格式**：WebP 静态图、Rive 动态贴纸、视频绿幕贴纸；桌面层和手机端共用原始素材。
- **自制贴纸**：图片自动抠图、视频贴纸，以及本地随机组合的“AI 生成”，不上传任何内容。

<p align="center">
  <img src="docs/media/chiikawa.webp" alt="吉伊卡哇主题包" width="100%">
</p>

<p align="center">
  <img src="docs/media/genshin.webp" alt="原神主题包" width="100%">
</p>

## 快速开始

需要 **Node 20+**、**Rust stable**，Windows 10/11 安装 WebView2（通常已自带）。

### 桌面端

```bash
git clone https://github.com/SmartRick/StickerBaby.git
cd StickerBaby
pnpm install
pnpm tauri dev     # 启动桌面应用（同时起 Vite）
pnpm build         # 前端类型检查 + 构建
pnpm tauri build   # 打安装包
```

`pnpm dev` 只启动网页预览，适合调 UI；贴纸悬浮层、截屏和窗口扰动需要 Tauri。

### 手机端

```bash
cd app
npm install
npm run sync:content   # 首次 clone / 桌面端内容更新后生成手机素材
npm start              # Expo Go 扫码，手机与电脑同一 Wi-Fi
```

`npm run web` 可在浏览器预览界面，但自动发现和配对请使用真机。手机端详细说明见 [`app/README.md`](app/README.md)。

### 测试

```bash
pnpm typecheck
pnpm test:lan
cargo test --manifest-path src-tauri/Cargo.toml --lib lan::tests

cd app
npm run typecheck
npm test
```

## 架构

```mermaid
flowchart LR
  subgraph Desktop["桌面端 · Tauri 2"]
    UI["主界面<br/>React 19 + Tailwind v4"]
    OV["悬浮层引擎<br/>原生 TS"]
    RS["Rust 核心<br/>窗口 / 截屏 / 局域网 / 抠图"]
    UI <-->|"sb://cmd · sb://state"| OV
    UI --> RS
    OV --> RS
  end

  subgraph Mobile["手机端 · Expo 54"]
    MA["小窝 / 贴纸库<br/>遥控台 / 连接"]
  end

  MA <-->|"HTTP 38471 · 私有局域网"| RS
```

```text
.
├─ src/                     桌面端 React 主界面、状态与共享逻辑
├─ src/overlay/             原生 TS 悬浮层引擎（贴纸 / 特效 / 恶作剧 / 扰动）
├─ src/shared/protocol.ts   主界面 ↔ 悬浮层协议
├─ src-tauri/src/           Rust：窗口、截屏、局域网、贴纸抠图
├─ public/assets/           生成的特效图集
├─ app/                     Expo 手机端
├─ docs/media/              README 截图与 GIF
├─ design/                  （本地）设计源图，运行时不依赖，不入库
└─ scripts/                 导入、构建、缩略图与调试脚本
```

## 数据与隐私

- 自创贴纸、AI 抠图模型、WebView 配置、手机配对会话都存在 **软件目录旁的 `data/`**：
  `data/stickers`、`data/models`、`data/webview`、`data/lan.json`。
- `data/` 写不进去（例如装在 Program Files）时，自动退回 `AppData\Local\com.deskpet.app`。
- 整个 `data/` 拷走即可迁移；换电脑不用重新摆贴纸。
- 手机遥控只在局域网内通信，配对需要电脑确认；“AI 生成”是本地随机挑选 + 文案包装，不会上传任何数据。

## 仓库体积与素材策略

- 运行只需要 `src/assets`、`public/assets`、`src-tauri/icons`，以及 app 的字体 / 品牌 / 草地图；`design/` 是裁图源，不参与构建，也不提交到仓库。
- app 的贴纸、玩法缩略图、Rive、视频和房间图由 `app/scripts/sync-content.mjs` 从桌面端复制，已在 `app/.gitignore` 中忽略。首次 clone 或桌面端内容更新后运行 `cd app && npm run sync:content`。
- 原神等第三方素材只保留最终 WebP 成品；原始拼图与切图留在本地 `design/`，需要时运行 `scripts/import-*-cuts.py` 重新导入。
- `design/` 和 app 同步生成的素材都在 `.gitignore` 中；`git clean -xdf` 会把它们一起删掉，清理前请先备份，或从旧提交 / 自己的素材库恢复。
- 仓库历史里仍可能保留早期提交过的设计源图和生成素材；普通删除不会让旧提交消失。要在 GitHub 上彻底缩小历史体积，需要重写历史（如 `git filter-repo`）或改用 Git LFS。

## 已知边界

- 贴纸层当前创建在主显示器上，多显示器支持需要按显示器创建多个覆盖层。
- 手机展示台是应用内预览；系统桌面常驻贴纸还需要 Android 悬浮窗 / 桌面组件和 iOS Widget。
- 手机端 Rive 动态贴纸目前显示封面与动态标记，原生 Rive 播放和视频贴纸播放器在后续版本。
- 局域网为明文 HTTP，只适合可信 Wi-Fi；跨网段无法自动发现，可手动使用电脑地址。
- 贴纸轮廓命中使用 alpha 外轮廓；方形 bounding box 内、轮廓外的透明像素仍可能接到鼠标。

## 参与贡献

欢迎提 Issue、PR 或新的贴纸主题包。提交前请至少跑一遍：

```bash
pnpm typecheck
pnpm test:lan
cd app && npm run typecheck && npm test
```

请勿提交 `node_modules/`、`dist*/`、`src-tauri/target/`、`android/`、`design/`，以及 app 下由 `npm run sync:content` 生成的贴纸 / 玩法 / Rive / 视频 / 房间图。

## 致谢与许可

- 桌面端：[Tauri](https://tauri.app)、[React](https://react.dev)、[Tailwind CSS](https://tailwindcss.com)、[shadcn/ui](https://ui.shadcn.com)、[Matter.js](https://brm.io/matter-js/)、[tiny_http](https://crates.io/crates/tiny_http)
- 手机端：[Expo](https://expo.dev)、[React Native](https://reactnative.dev)、[Expo Router](https://docs.expo.dev/router/introduction/)
- 贴纸与同人插画版权归原作者所有，本项目仅用于学习与个人桌面装饰；如有侵权请联系移除。
- 字体来自公开可商用字体集合，发布或再分发前请再次核对对应字体许可证。
- 代码以 [Apache-2.0](LICENSE) 开源。

如果贴纸宝宝让你的桌面多了一点可爱，欢迎点一颗 ⭐ **Star**。
