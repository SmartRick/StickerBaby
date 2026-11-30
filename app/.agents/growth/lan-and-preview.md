# 贴纸宝宝手机端：局域网遥控与预览

适用：继续开发手机界面、配对协议或调试连接。
更新：2026-11-23｜状态：构建、协议与浏览器交互已验证；尚未连接真机。

- 手机工程在仓库的 `app/`（与桌面端 `src/`、`src-tauri/` 同级）；`scripts/sync-content.mjs` 默认从 `..` 读取桌面端，无需绝对路径。
- Expo 54 / React 19.1.0 / React Native 0.81.5 / Expo Router 6。原生模块版本以 `node_modules/expo/bundledNativeModules.json` 为准；官网旧版文档可能跳转最新版，不照抄新 SDK 的版本号。
- 电脑项目：仓库根目录。手机遥控默认关闭，TCP 38471；手机点选电脑即发起配对，不需要配对码，电脑人工确认后放行。配对会话持久化，关闭开关或重启电脑端后仍可直接重连。
- 内容同步：`npm run sync:content` 从电脑端导出 21 个主题包 / 141 位角色 / 174 个状态 / 70 个玩法，并原样复制 175 张 WebP、74 张玩法缩略图、3 个房间、视频和 Rive；不要手工维护数量。用户明确要求贴图不压缩。生成物已在 `app/.gitignore` 中忽略，clone 后先同步；只提交字体、品牌、草地图和 `content.generated.ts`。
- `Unable to resolve "...webp"` 通常不是文件缺失，而是 Expo/Metro 在同步前已启动、没有刷新资源索引（Windows 文件监听偶发漏新增文件）。文件确认存在后，用 `npm run start:clear`（`expo start --lan --clear`）重启；`expo export` 会重新完整扫描，可用来验证文件路径是否真的正确。
- 遥控台覆盖 26 特效 + 22 恶作剧 + 17 屏幕扰动 + 4 窗口扰动 + 1 组合；窗口扰动对已配对手机默认开放。
- 电脑端配对会话持久化在 `data\lan.json`，重启电脑端后手机可直接重连；不要在前端提示“退出后配对失效”。
- 自动发现只扫当前私有 IPv4 的 /24 网段；配对 UI 已去掉手动地址输入，Web 预览只能查看界面，连接用真机。配对弹窗必须居中显示，不能放在页面底部。
- 手机 token 用 SecureStore；Web 仅 sessionStorage。二进制素材使用本地文件引用，不内嵌 base64。
- `npm run export:web` 输出 `dist-web`；`npm run export:android` 输出 `dist-android`。不要共用输出目录，Expo 导出会清空目录。
- 静态 Web 的字体在 SSR 与客户端首次加载时可用状态不同，根布局等待 mounted 和字体就绪，避免 React hydration #418。
- `npm run typecheck`、`npm run lint`、`npm test`；电脑端 `pnpm build`、`pnpm test:lan`、`cargo test --manifest-path src-tauri/Cargo.toml --lib lan::tests`。
- `python -m http.server 8088 --bind 127.0.0.1 --directory dist-web` 可预览静态导出。390×844 首页预览在 `docs/mobile-preview.jpg`。
- Android 清单由 `plugins/with-lan-http.js` 启用局域网 HTTP；手机端只接受标准十进制 RFC1918 IPv4，拒绝前导零、域名和公网地址。iOS 已配置本地网络用途说明。
