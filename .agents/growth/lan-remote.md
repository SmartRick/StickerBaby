# 手机遥控：局域网接入

适用：手机配对、遥控接口、状态同步和安全校验。
更新：2026-11-23｜状态：编译、指令测试和 HTTP 往返测试已验证；尚未真机联调。

- 手机工程：仓库内 `app/`（与桌面端同仓库），Expo SDK 54；内容同步脚本默认从 `..` 读取桌面端。
- 接收器 `src-tauri/src/lan.rs`，默认关闭，设置页「手机遥控」手动开启 TCP 38471。服务只接收私有 IPv4 和回环测试来源。
- 配对为主窗口人工确认（手机端已去掉配对码）：同一 IP 重复点按复用 pending，不重复弹窗；手机取消走 `DELETE /pair/:id`（Bearer pollToken），电脑弹窗随之关闭；每 IP 每分钟最多 5 次。待确认记录 90 秒过期。
- 会话和遥控开关持久化在 `data/lan.json`（便携 data 或 AppData），启动时 `lan::restore` 自动恢复；关闭遥控、重启应用都不撤销会话，只有手动移除手机或手机会话 DELETE 才失效。不要再用内存 TTL 或“关闭即清空”。
- `LanConnectionHost` 常驻 `MainWindow`，每秒发布桌面状态，监听 `lan://command`。不要把此入口移进设置页，否则切换页面后无法执行手机指令。
- `src/lib/lan-command.ts` 是网络能力白名单：贴纸增删、`pet.clear` 清空桌面、缩放/翻转/锁定、三个设置、手势，以及全部 26 特效 / 22 恶作剧 / 17 屏幕扰动 / 4 窗口扰动 / 1 组合玩法。不要转发任意 invoke、系统操作或文件路径。窗口扰动对已配对手机默认开放，结束后还原。`clear.all` 只停止手机可启动的 overlay 玩法和还原窗口，不调用系统级 `clear_all`。
- HTTP 控制请求等待前端执行并发布状态后回执。超时不会自动重试；已完成请求 ID 短暂去重。
- 主窗口隐藏到托盘时 WebView 计时器可能被节流，因此不要用「N 秒未发布」判断失效：只在从未发布过状态时返回 503；隐藏期间沿用最后快照，手机指令事件会唤醒主窗口执行并重新发布。
- 验证：`pnpm build`、`pnpm test:lan`、`cargo test --manifest-path src-tauri/Cargo.toml --lib lan::tests`。
- HTTP 集成测试使用实际 TCP 接收器和桌面执行器测试替身，覆盖未授权、无码配对、重复请求复用、批准、指令回执、去重、撤销和关闭服务。不能代替真机与实际桌面画面的验收。
- 多网卡：`lan.rs` 用 `if-addrs` 枚举全部私有 IPv4，保留虚拟网卡但排在后面；`address` 仍返回首选地址，`addresses` 给设置页列出（含 FriendlyName / primary / virtual）。不要只依赖 UDP connect 选出的那个地址，VPN / VMware 可能抢占默认路由。
- 手机发现：24 路并发、每台 500ms 超时；配对轮询遇到单次 Wi-Fi 丢包会继续，拒绝 / 404 / 连续 6 次失败才结束。对应测试在手机 `tests/network.test.cjs`。
- 多网卡或非 /24 子网时，手机用手动输入地址；Windows 防火墙需放行专用网络的 TCP 38471，Wi-Fi 访客 / AP 隔离也会让发现失败。
