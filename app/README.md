# 贴纸宝宝 · 手机端

贴纸宝宝的 Expo 手机端，和桌面端放在同一个仓库的 `app/` 目录。手机与电脑连同一 Wi-Fi 后，可以自动发现电脑、人工确认配对，然后在手机上管理桌面贴纸、播放全屏特效、恶作剧和屏幕扰动。

- **小窝**：草地头图、三个房间展示台、角色状态切换、在桌面数量、点击气泡/粒子、贴到桌面和快捷换一只。
- **贴纸库**：与电脑端同步的主题包、角色、状态；搜索、主题包/格式/在桌面筛选、状态预览和详情。
- **遥控台**：全屏特效、恶作剧、屏幕扰动共 70 个玩法（含数量和强度），运行状态、单独停止、按领域停止；管理桌面贴纸，缩放、翻转、锁定、移除，六种隔空手势和四种运动模式。
- **连接**：同网段电脑发现、点选电脑直接发起配对、电脑端人工确认、重新连接和解除配对。

## 启动

需要 Node 20+。手机调试使用与 Expo SDK 54 匹配的 Expo Go，或运行原生 Android 工程。

```powershell
cd app
npm install
npm run sync:content   # 首次 clone / 桌面端内容更新后必须运行
npm start              # Expo Go 扫码，手机与电脑同一 Wi-Fi
```

常用命令：

```powershell
npm run web             # 浏览器预览（只能看界面，配对请用真机）
npm run typecheck
npm run lint
npm test
npm run export:web      # dist-web/，可作为静态预览
npm run export:android  # dist-android/，Android JS 与资源包，不是 APK
npm run sync:content    # 生成贴纸/玩法/Rive/视频/房间图（不压缩，生成物不入库）
npm run start:clear     # 清 Metro 缓存后重新启动
```

`scripts/sync-content.mjs` 默认把仓库根目录当作桌面端源码目录（`path.resolve(process.cwd(), '..')`），因此克隆整个仓库后不需要再改绝对路径。需要单独指向另一份桌面端时，设置 `STICKER_DESKTOP` 环境变量即可。

电脑端新增或改动贴纸、玩法、主题包后，先运行 `npm run sync:content`，再启动手机端。同步新增大量图片后，如果 Expo 报 `Unable to resolve ...webp`，说明开发服务器还在用旧资源索引；用 `npm run start:clear` 清缓存重启一次即可。

`app/assets` 下的贴纸、玩法缩略图、Rive、视频和房间图由同步脚本生成，已在 `app/.gitignore` 中忽略，不重复提交到仓库。首次 clone 后先运行同步，再执行 `npm start`；如果只查看界面，`npm run web` 也需要先同步一次。

## 与桌面端的关系

手机端不复制业务逻辑，只消费桌面端导出的内容清单和原始素材：

- 内容清单由 `scripts/sync-content.mjs` 读取桌面端的 `src/lib/packs.ts`、`src/lib/stickers.ts`、`src/lib/characters.ts`、`src/domain/playables.ts` 生成 `src/lib/content.generated.ts`。
- 贴纸、玩法缩略图、房间、视频和 Rive 素材从桌面端 `src/assets`、`public/assets` 原样复制，不压缩；这些生成物已在 `app/.gitignore` 中忽略，不重复入库。
- 遥控指令通过局域网 HTTP 发送到桌面端 `src-tauri/src/lan.rs`，由桌面端白名单校验后交给主界面执行。
- 协议与验收说明见 [局域网协议](docs/lan-protocol.md)。

## 配对使用

1. 在仓库根目录启动桌面端：`pnpm tauri dev`（或运行已安装的桌面客户端）。
2. 电脑版 **设置 → 手机遥控** 打开开关，记下电脑地址。此服务默认关闭。
3. 手机进入 **连接**，点击发现附近的电脑。
4. 点选找到的电脑，电脑上会弹出确认窗口，点击 **允许连接** 即可。
5. 在手机贴纸库选择 **贴到电脑桌面**，或从遥控台播放效果和管理贴纸。

电脑端使用 TCP **38471**。Windows 防火墙应允许桌面程序访问专用网络。自动发现以 24 路并发探测手机 IPv4 所在的 `/24` 网段，每台电脑最多等 500ms；手机和电脑需要处在同一 Wi-Fi / 同一网段。浏览器没有可靠的本机 Wi-Fi 地址 API，Web 预览只能查看界面，配对请使用真机。

连接不需要配对码，但每次配对都必须在电脑上人工确认。配对会话会持久化在电脑端 `data\lan.json`，关闭遥控或重启电脑后仍可直接重连，只有手动移除手机或撤销会话才会失效。手机凭据使用 SecureStore；浏览器仅使用 sessionStorage。网络为明文 HTTP，只应在可信局域网使用，不应转发到公网。

## 技术栈

Expo `~54.0.33`、React Native `0.81.5`、React `19.1.0`、Expo Router `~6.0.23`、TypeScript `~5.9.2`、Zustand `^5.0.12`。实际安装结果固定在 `package-lock.json`。Expo Network `~8.0.8` 和 SecureStore `~15.0.8` 按 SDK 54 的 `bundledNativeModules.json` 选择。

当前 Rive 动态贴纸显示封面和动态标记，原生 Rive 播放需要切换到开发构建；视频贴纸已同步素材，播放器放在后续版本。手机展示台是应用内预览；手机系统桌面的常驻贴纸需要后续单独实现 Android 悬浮窗/桌面组件与 iOS Widget 的平台能力。

## 目录

```text
app/                       Expo Router 入口（小窝 / 贴纸库 / 遥控台 / 连接）
src/screens/               四个主页面
src/components/            布局、按钮、卡片等原生 UI
src/lib/network.ts         发现、配对、状态轮询和遥控请求
src/lib/store.ts           手机端状态
src/lib/content.generated.ts  从桌面端生成的贴纸 / 玩法清单
scripts/sync-content.mjs   桌面端内容同步
plugins/with-lan-http.js   Android 局域网 HTTP 配置
docs/lan-protocol.md       局域网协议与验收
tests/                     网络、状态与指令测试
```

## 参考

- [Expo Network](https://docs.expo.dev/versions/latest/sdk/network/)
- [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)
- [Tauri 2 前端调用 Rust](https://v2.tauri.app/develop/calling-rust/)

Expo 新版在线文档会跳转到最新 SDK，本工程的原生模块版本以已安装 Expo 54 包内的版本映射为准。

返回 [项目主页](../README.md)。
