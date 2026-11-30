# 局域网协议与验收

协议版本：`1`。HTTP 端口：`38471`。发现标识：`stickerbaby-lan`。

## 请求与配对

| 接口 | 授权 | 用途 |
| --- | --- | --- |
| `GET /health` | 无 | 返回 service、protocol、id、name；不返回任何会话凭据 |
| `POST /pair` | 电脑确认 | `{name}`，返回 `{id,pollToken}`；电脑弹出人工确认，重复请求复用同一条 pending |
| `GET /pair/:id` | `Bearer pollToken` | 查询 pending / approved / rejected，批准后返回会话 token |
| `DELETE /pair/:id` | `Bearer pollToken` | 取消等待中的配对，电脑端确认弹窗随之关闭 |
| `GET /state` | `Bearer token` | 当前桌面贴纸、运行中的特效/恶作剧/扰动、目录、三个设置和窗口扰动能力 |
| `POST /command` | `Bearer token` | `{id,command}`；等待电脑界面执行和发布状态后回执 |
| `DELETE /session` | `Bearer token` | 撤销当前手机会话 |

所有 JSON 请求体最多 8 KiB。只允许私有 IPv4 来源和本机回环测试。配对不需要配对码，但同一局域网内任何设备都可以发起请求，因此电脑端的人工确认是唯一放行边界：每个 IP 每分钟最多 5 次，最多保留 16 条待处理请求，最多连接 8 台手机。同一 IP 重复点按会复用待处理请求，不会重复弹窗；手机取消时通过 `DELETE /pair/:id` 移除，电脑端弹窗随即关闭。会话持久化在电脑端 `data\lan.json`，关闭遥控、重启应用后仍保留，只有手动移除手机或 `DELETE /session` 才失效。

电脑端可能有 Wi-Fi、以太网和多块虚拟网卡，设置页会列出全部私有 IPv4 并标出首选地址；手机自动发现只扫描自己所在的 `/24`，因此手机和电脑需要处于同一网段。

`/state` 除桌面贴纸和设置外，还返回运行中的特效、恶作剧、扰动和 `capabilities.windowFx`（当前恒为允许）；手机据此显示运行状态。

## 指令白名单

- `pet.add`：`stickerId`，必须是电脑端存在的贴纸，桌面最多 100 张。
- `pet.remove`：`petId`，仅移除该实例。
- `pet.clear`：清空电脑桌面上的贴纸，不影响贴纸库。
- `pet.update`：`petId,patch`，patch 仅接受 `scale`（0.2–2.5）、`flipped`、`passthrough`。
- `settings`：patch 仅接受 `stickerMode`（float / desk / gravity / space）、`overlayVisible`、`passthrough`。
- `sticker.gesture`：`petId,gesture`，限电脑版已定义的六种手势。
- `effect.play` / `effect.stop`：允许电脑端全部 26 个全屏特效；`options` 只接受 `count`（1–200）和 `intensity`（0.15–1）。
- `prank.start` / `prank.stop`：允许全部 22 个恶作剧；惊吓类在手机端二次确认。
- `distort.play` / `distort.stop`：允许全部 17 个屏幕扰动；扰动同时只存在一个。
- `combo.play`：`missile-strike`。
- `window.fx` / `window.cancel`：4 个真实窗口扰动；已配对手机默认可用，结束后自动还原。
- `domain.stop`：按 `effects` / `pranks` / `disturb` 停止本领域玩法并还原窗口。
- `clear.all`：停止手机能启动的全部特效/恶作剧/扰动并还原窗口，保留桌面贴纸；不会触发电脑端的系统清场或桌面图标操作。

未知指令、系统命令、任意文件路径和其他设置均不会转发。客户端不自动重试控制指令；完成后的请求 ID 在服务端短暂缓存。超时提示执行结果不确定，用户可先检查桌面状态再操作。

桌面侧由 `src/lib/lan-command.ts` 校验并调用现有 Zustand store 与悬浮层协议；`src/components/lan-control.tsx` 常驻主窗口，不依赖设置页是否打开。主窗口至少发布过一次状态后接口才可用；主窗口收进托盘、隐藏时继续使用最后一次快照，手机指令仍会唤醒主窗口执行并刷新状态。只有主界面尚未就绪时才返回「暂不可用」。

手机发现使用 24 路并发、每台 500ms 超时的 HTTP 探测。`GET /pair/:id` 轮询遇到单次网络错误会继续重试；电脑拒绝、配对过期（404）或连续多次失败才结束等待。

## 已执行验证

- 手机 TypeScript、ESLint、网络客户端测试（含配对轮询重试、拒绝、过期、非 JSON 错误）。
- 手机内容同步：21 包 / 141 角色 / 174 状态 / 70 玩法，贴图原图复制不压缩；Web 静态导出通过。
- 原生间距：资源圆体 hhea 行高 1.448em，`T` 已显式 1.25em 行高 + 关闭 includeFontPadding；搜索/筛选/卡片/按钮统一收紧。
- 桌面 TypeScript 与指令白名单测试（含 26 特效、22 恶作剧、17 扰动、窗口权限和参数 clamp）。
- 桌面 Cargo check、会话单元测试与实际 HTTP 配对→确认→控制→撤销往返测试（桌面执行器使用测试替身）；多网卡地址去重与虚拟网卡排序有单元测试。

## 真机验收

1. 未配对手机不能读取 `/state` 或执行指令；点选电脑后电脑才弹出确认请求。
2. 点选后手机立即显示居中的等待弹窗；电脑拒绝后手机显示拒绝；电脑允许后显示连接成功；重复点选不会重复弹窗；手机点取消后电脑弹窗关闭。
3. 手机添加贴纸后，电脑桌面和手机贴纸列表均出现对应实例。
4. 手机执行缩放、翻转、锁定与移除，检查电脑桌面的实际变化。
5. 播放雪花、爱心雨等效果，检查电脑画面；停止全部后确认贴纸仍然保留。
6. 拔断网络后，手机停止显示在线；恢复网络自动刷新。电脑关闭遥控或重启后，旧 token 仍然有效，手机可直接重连；只有手动移除手机或手机主动撤销会话才会失效。

本机未连接 Android/iOS 真机。网络协议和构建验证不代替上述设备验收。
