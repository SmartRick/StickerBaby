//! Opt-in private-LAN receiver. Pairing always requires desktop approval.
//! The receiver switch and paired sessions persist in data/lan.json so a
//! previously approved phone can reconnect after app or receiver restarts.
use if_addrs::get_if_addrs;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, HashSet},
    io::Read,
    net::{IpAddr, Ipv4Addr, UdpSocket},
    path::PathBuf,
    sync::{mpsc, Arc, Mutex},
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};
use tiny_http::{Header, Method, Request, Response, Server};
use uuid::Uuid;

const PORT: u16 = 38471;
const TTL: Duration = Duration::from_secs(90);
#[derive(Clone)]
pub struct LanState(Arc<Mutex<Inner>>);
struct Pending {
    id: String,
    secret: String,
    name: String,
    ip: String,
    created: Instant,
    decision: Option<bool>,
    token: Option<String>,
}
struct Session {
    id: String,
    name: String,
    ip: String,
}
#[derive(Serialize, Deserialize)]
struct StoredSession {
    token: String,
    id: String,
    name: String,
    ip: String,
}
#[derive(Serialize, Deserialize, Default)]
struct StoredLan {
    enabled: bool,
    id: String,
    sessions: Vec<StoredSession>,
}
fn store_path(app: &AppHandle) -> PathBuf {
    crate::data_dir::app_data_root(app).join("lan.json")
}
fn stored(inner: &Inner) -> StoredLan {
    StoredLan {
        enabled: inner.enabled,
        id: inner.id.clone(),
        sessions: inner
            .sessions
            .iter()
            .map(|(token, session)| StoredSession {
                token: token.clone(),
                id: session.id.clone(),
                name: session.name.clone(),
                ip: session.ip.clone(),
            })
            .collect(),
    }
}
fn write_stored(app: &AppHandle, value: &StoredLan) -> Result<(), String> {
    let path = store_path(app);
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let bytes = serde_json::to_vec_pretty(value).map_err(|e| e.to_string())?;
    std::fs::write(path, bytes).map_err(|e| e.to_string())
}
fn persist(app: &AppHandle, state: &LanState) -> Result<(), String> {
    let value = {
        let inner = state.0.lock().map_err(|_| "连接状态不可用")?;
        stored(&inner)
    };
    write_stored(app, &value)
}
struct Inner {
    enabled: bool,
    generation: u64,
    id: String,
    pending: Vec<Pending>,
    sessions: HashMap<String, Session>,
    attempts: HashMap<String, (Instant, u8)>,
    snapshot: Value,
    published: Option<Instant>,
    replies: HashMap<String, mpsc::Sender<Result<(), String>>>,
    completed: HashMap<String, (Instant, Result<(), String>)>,
    workers: Vec<std::thread::JoinHandle<()>>,
}
impl Default for LanState {
    fn default() -> Self {
        Self(Arc::new(Mutex::new(Inner {
            enabled: false,
            generation: 0,
            id: secret(),
            pending: vec![],
            sessions: HashMap::new(),
            attempts: HashMap::new(),
            snapshot: json!({}),
            published: None,
            replies: HashMap::new(),
            completed: HashMap::new(),
            workers: Vec::new(),
        })))
    }
}
fn secret() -> String {
    Uuid::new_v4().simple().to_string()
}
fn name() -> String {
    std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .unwrap_or_else(|_| "我的电脑".into())
}
trait DesktopBridge {
    fn show(&self);
    fn command(&self, id: &str, command: &Value) -> Result<(), String>;
    fn persist(&self) {}
}
impl DesktopBridge for AppHandle {
    fn show(&self) {
        crate::show_main_window(self.clone());
    }
    fn command(&self, id: &str, command: &Value) -> Result<(), String> {
        self.emit_to("main", "lan://command", json!({"id":id,"command":command}))
            .map_err(|e| e.to_string())
    }
    fn persist(&self) {
        let state = self.state::<LanState>();
        if let Err(error) = persist(self, state.inner()) {
            eprintln!("[lan] 保存会话失败: {error}");
        }
    }
}
fn private(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(ip) => ip.is_private() || ip.is_loopback(),
        _ => false,
    }
}
/// Routing only gives an ordering hint: a VPN / virtual adapter can win the
/// default route, so every private IPv4 address is still advertised to the UI.
fn preferred_ipv4() -> Option<Ipv4Addr> {
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("192.0.2.1:80").ok()?;
    match socket.local_addr().ok()?.ip() {
        IpAddr::V4(ip) if ip.is_private() && !ip.is_loopback() => Some(ip),
        _ => None,
    }
}
fn virtual_interface(name: &str) -> bool {
    let name = name.to_ascii_lowercase();
    [
        "vmware",
        "virtualbox",
        "vbox",
        "hyper-v",
        "vethernet",
        "wsl",
        "docker",
        "tailscale",
        "zerotier",
        "npcap",
        "loopback",
        "vpn",
        "tun",
        "tap",
        "虚拟",
        "隧道",
    ]
    .iter()
    .any(|marker| name.contains(marker))
}
/// Returns the address to show first plus every private IPv4 listener address.
/// Phones on a second NIC / subnet can use one of the other rows manually.
fn lan_addresses() -> (Option<String>, Vec<Value>) {
    let preferred = preferred_ipv4();
    let mut seen = HashSet::new();
    let mut up = Vec::new();
    let mut other = Vec::new();
    if let Ok(interfaces) = get_if_addrs() {
        for interface in interfaces {
            let IpAddr::V4(ip) = interface.addr.ip() else {
                continue;
            };
            if ip.is_loopback() || !ip.is_private() || !seen.insert(ip) {
                continue;
            }
            let name = interface.name.trim();
            let name = if name.is_empty() {
                "网络接口".to_string()
            } else {
                name.to_string()
            };
            if interface.is_oper_up() {
                up.push((ip, name));
            } else {
                other.push((ip, name));
            }
        }
    }
    if up.is_empty() {
        up = other;
    }
    if up.is_empty() {
        if let Some(ip) = preferred {
            up.push((ip, "当前网络".into()));
        }
    } else if let Some(ip) = preferred {
        if !up.iter().any(|(addr, _)| *addr == ip) {
            up.push((ip, "当前网络".into()));
        }
    }
    up.sort_by_key(|(ip, name)| {
        // Prefer a real NIC even when a VPN / virtual adapter owns the route.
        let rank = match (virtual_interface(name), Some(*ip) == preferred) {
            (false, true) => 0,
            (false, false) => 1,
            (true, true) => 2,
            (true, false) => 3,
        };
        (rank, u32::from(*ip))
    });
    let address = up.first().map(|(ip, _)| format!("{ip}:{PORT}"));
    let addresses = up
        .into_iter()
        .enumerate()
        .map(|(index, (ip, name))| {
            json!({
                "ip": ip.to_string(),
                "port": PORT,
                "name": name,
                "primary": index == 0,
                "virtual": virtual_interface(&name),
            })
        })
        .collect();
    (address, addresses)
}
fn prune(inner: &mut Inner) {
    inner.pending.retain(|p| p.created.elapsed() < TTL);
    inner
        .attempts
        .retain(|_, (at, _)| at.elapsed() < Duration::from_secs(60));
    inner
        .completed
        .retain(|_, (at, _)| at.elapsed() < Duration::from_secs(60));
}
fn main_only(window: &WebviewWindow) -> Result<(), String> {
    if window.label() == "main" {
        Ok(())
    } else {
        Err("仅主窗口可以管理手机连接".into())
    }
}
#[tauri::command]
pub fn lan_status(window: WebviewWindow, state: State<LanState>) -> Result<Value, String> {
    main_only(&window)?;
    // Enumerating adapters can be slow on Windows and must not block HTTP work.
    let (address, addresses) = lan_addresses();
    let mut inner = state.0.lock().map_err(|_| "连接状态不可用")?;
    prune(&mut inner);
    Ok(
        json!({ "enabled": inner.enabled, "port": PORT, "address": address, "addresses": addresses, "name": name(),
        "pending": inner.pending.iter().filter(|p| p.decision.is_none()).map(|p| json!({"id":p.id,"name":p.name,"ip":p.ip})).collect::<Vec<_>>(),
        "sessions": inner.sessions.values().map(|s| json!({"id":s.id,"name":s.name,"ip":s.ip})).collect::<Vec<_>>() }),
    )
}
fn spawn_workers(
    app: &AppHandle,
    state: &LanState,
    server: Arc<Server>,
    generation: u64,
) -> Vec<std::thread::JoinHandle<()>> {
    (0..4)
        .map(|_| {
            let server = server.clone();
            let shared = state.clone();
            let app = app.clone();
            std::thread::spawn(move || loop {
                {
                    let inner = shared.0.lock().unwrap();
                    if !inner.enabled || inner.generation != generation {
                        break;
                    }
                }
                match server.recv_timeout(Duration::from_millis(150)) {
                    Ok(Some(request)) => serve(request, &shared, &app, generation),
                    Ok(None) => (),
                    Err(_) => break,
                }
            })
        })
        .collect()
}
#[tauri::command]
pub fn lan_set_enabled(
    window: WebviewWindow,
    app: AppHandle,
    state: State<LanState>,
    enabled: bool,
) -> Result<(), String> {
    main_only(&window)?;
    let mut inner = state.0.lock().map_err(|_| "连接状态不可用")?;
    if inner.enabled == enabled {
        return Ok(());
    }
    if !enabled {
        inner.enabled = false;
        inner.generation += 1;
        inner.pending.clear();
        inner.replies.clear();
        inner.completed.clear();
        // Sessions stay paired across receiver toggles and app restarts.
        let workers = std::mem::take(&mut inner.workers);
        drop(inner);
        for worker in workers {
            let _ = worker.join();
        }
        if let Err(error) = persist(&app, state.inner()) {
            eprintln!("[lan] 保存连接设置失败: {error}");
        }
        return Ok(());
    }
    // Bind before reporting success, so occupied ports are visible to the user.
    let server = Arc::new(
        Server::http(("0.0.0.0", PORT)).map_err(|e| format!("无法开放 {PORT} 端口：{e}"))?,
    );
    inner.enabled = true;
    inner.generation += 1;
    inner.pending.clear();
    inner.replies.clear();
    inner.completed.clear();
    let generation = inner.generation;
    let workers = spawn_workers(&app, state.inner(), server, generation);
    inner.workers.extend(workers);
    drop(inner);
    if let Err(error) = persist(&app, state.inner()) {
        eprintln!("[lan] 保存连接设置失败: {error}");
    }
    Ok(())
}
/// Restore the persisted receiver switch and paired sessions on app launch.
pub fn restore(app: &AppHandle) -> Result<(), String> {
    let path = store_path(app);
    let Some(saved) = std::fs::read(&path)
        .ok()
        .and_then(|bytes| serde_json::from_slice::<StoredLan>(&bytes).ok())
    else {
        return Ok(());
    };
    let state = app.state::<LanState>();
    let mut inner = state.0.lock().map_err(|_| "连接状态不可用")?;
    inner.id = if saved.id.is_empty() {
        secret()
    } else {
        saved.id
    };
    inner.sessions = saved
        .sessions
        .into_iter()
        .map(|session| {
            (
                session.token,
                Session {
                    id: session.id,
                    name: session.name,
                    ip: session.ip,
                },
            )
        })
        .collect();
    if !saved.enabled {
        return Ok(());
    }
    let server = Arc::new(
        Server::http(("0.0.0.0", PORT)).map_err(|e| format!("无法开放 {PORT} 端口：{e}"))?,
    );
    inner.enabled = true;
    inner.generation += 1;
    inner.pending.clear();
    inner.replies.clear();
    inner.completed.clear();
    let generation = inner.generation;
    let workers = spawn_workers(app, state.inner(), server, generation);
    inner.workers.extend(workers);
    Ok(())
}
#[tauri::command]
pub fn lan_decide(
    window: WebviewWindow,
    app: AppHandle,
    state: State<LanState>,
    id: String,
    approved: bool,
) -> Result<(), String> {
    main_only(&window)?;
    {
        let mut inner = state.0.lock().map_err(|_| "连接状态不可用")?;
        prune(&mut inner);
        decide(&mut inner, &id, approved)?;
    }
    if let Err(error) = persist(&app, state.inner()) {
        eprintln!("[lan] 保存配对失败: {error}");
    }
    Ok(())
}
fn decide(inner: &mut Inner, id: &str, approved: bool) -> Result<(), String> {
    if !inner.enabled {
        return Err("手机遥控已关闭".into());
    }
    let pos = inner
        .pending
        .iter()
        .position(|p| p.id == id && p.decision.is_none())
        .ok_or("配对请求已过期")?;
    if approved && inner.sessions.len() >= 8 {
        return Err("最多连接 8 台手机，请先移除旧设备".into());
    }
    let token = if approved { Some(secret()) } else { None };
    let pending = &mut inner.pending[pos];
    pending.decision = Some(approved);
    pending.token = token.clone();
    let session = Session {
        id: secret(),
        name: pending.name.clone(),
        ip: pending.ip.clone(),
    };
    if let Some(token) = token {
        inner.sessions.insert(token, session);
    }
    Ok(())
}
#[tauri::command]
pub fn lan_revoke(
    window: WebviewWindow,
    app: AppHandle,
    state: State<LanState>,
    id: String,
) -> Result<(), String> {
    main_only(&window)?;
    state
        .0
        .lock()
        .map_err(|_| "连接状态不可用")?
        .sessions
        .retain(|_, s| s.id != id);
    if let Err(error) = persist(&app, state.inner()) {
        eprintln!("[lan] 保存配对失败: {error}");
    }
    Ok(())
}
#[tauri::command]
pub fn lan_publish(
    window: WebviewWindow,
    state: State<LanState>,
    snapshot: Value,
) -> Result<(), String> {
    main_only(&window)?;
    let mut inner = state.0.lock().map_err(|_| "连接状态不可用")?;
    inner.snapshot = snapshot;
    inner.published = Some(Instant::now());
    Ok(())
}
#[tauri::command]
pub fn lan_command_result(
    window: WebviewWindow,
    state: State<LanState>,
    id: String,
    error: Option<String>,
) -> Result<(), String> {
    main_only(&window)?;
    if let Some(sender) = state
        .0
        .lock()
        .map_err(|_| "连接状态不可用")?
        .replies
        .remove(&id)
    {
        let _ = sender.send(error.map_or(Ok(()), Err));
    }
    Ok(())
}
fn bearer(request: &Request) -> String {
    request
        .headers()
        .iter()
        .find(|h| h.field.equiv("Authorization"))
        .and_then(|h| h.value.as_str().strip_prefix("Bearer "))
        .unwrap_or("")
        .to_string()
}
fn body(request: &mut Request) -> Result<Value, String> {
    if request.body_length().unwrap_or(0) > 8192 {
        return Err("请求过大".into());
    }
    let mut bytes = vec![];
    request
        .as_reader()
        .take(8193)
        .read_to_end(&mut bytes)
        .map_err(|_| "无法读取请求")?;
    if bytes.len() > 8192 {
        return Err("请求过大".into());
    }
    serde_json::from_slice(&bytes).map_err(|_| "无效 JSON".into())
}
fn response(request: Request, code: u16, payload: Value) {
    let mut reply = Response::from_string(payload.to_string()).with_status_code(code);
    for (key, value) in [
        ("Content-Type", "application/json; charset=utf-8"),
        ("Access-Control-Allow-Origin", "*"),
        ("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS"),
        (
            "Access-Control-Allow-Headers",
            "Content-Type, Authorization",
        ),
        ("Cache-Control", "no-store"),
        ("Connection", "close"),
    ] {
        if let Ok(h) = Header::from_bytes(key.as_bytes(), value.as_bytes()) {
            reply.add_header(h);
        }
    }
    let _ = request.respond(reply);
}
fn serve(mut request: Request, state: &LanState, app: &impl DesktopBridge, generation: u64) {
    let peer = request.remote_addr().copied();
    if !peer.is_some_and(|p| private(p.ip())) {
        response(request, 403, json!({"error":"仅允许局域网连接"}));
        return;
    }
    let ip = peer.unwrap().ip().to_string();
    let path = request.url().to_string();
    let method = request.method().clone();
    let token = bearer(&request);
    let mut inner = state.0.lock().unwrap();
    prune(&mut inner);
    if !inner.enabled || inner.generation != generation {
        drop(inner);
        response(request, 503, json!({"error":"手机遥控已关闭"}));
        return;
    }
    if method == Method::Options {
        drop(inner);
        response(request, 200, json!({}));
        return;
    }
    if method == Method::Get && path == "/health" {
        let payload = json!({"service":"stickerbaby-lan","protocol":1,"id":inner.id,"name":name()});
        drop(inner);
        response(request, 200, payload);
        return;
    }
    if method == Method::Post && path == "/pair" {
        let attempts = inner
            .attempts
            .entry(ip.clone())
            .or_insert((Instant::now(), 0));
        attempts.1 = attempts.1.saturating_add(1);
        if attempts.1 > 5 || inner.pending.len() >= 16 {
            drop(inner);
            response(
                request,
                429,
                json!({"error":"配对请求过多，请一分钟后再试"}),
            );
            return;
        }
        drop(inner);
        let data = match body(&mut request) {
            Ok(data) => data,
            Err(e) => {
                response(request, 400, json!({"error":e}));
                return;
            }
        };
        let mut inner = state.0.lock().unwrap();
        prune(&mut inner);
        if !inner.enabled || inner.generation != generation {
            drop(inner);
            response(request, 503, json!({"error":"手机遥控已关闭"}));
            return;
        }
        // Re-tapping a computer reuses its pending request instead of
        // spamming the desktop with duplicate approval dialogs.
        if let Some(existing) = inner
            .pending
            .iter()
            .find(|p| p.ip == ip && p.decision.is_none())
        {
            let payload = json!({"id":existing.id,"pollToken":existing.secret});
            drop(inner);
            app.show();
            response(request, 200, payload);
            return;
        }
        let id = secret();
        let poll_token = secret();
        let device_name: String = data["name"]
            .as_str()
            .unwrap_or("我的手机")
            .chars()
            .filter(|c| !c.is_control())
            .take(40)
            .collect();
        inner.pending.push(Pending {
            id: id.clone(),
            secret: poll_token.clone(),
            name: device_name,
            ip,
            created: Instant::now(),
            decision: None,
            token: None,
        });
        drop(inner);
        app.show();
        response(request, 200, json!({"id":id,"pollToken":poll_token}));
        return;
    }
    if method == Method::Get && path.starts_with("/pair/") {
        let id = path.trim_start_matches("/pair/");
        let payload = inner.pending.iter().find(|p| p.id == id && p.secret == token && p.ip == ip).map(|p| {
            json!({"status": match p.decision { None => "pending", Some(true) => "approved", Some(false) => "rejected" }, "token":p.token})
        });
        drop(inner);
        if let Some(payload) = payload {
            response(request, 200, payload);
        } else {
            response(request, 404, json!({"error":"配对已过期，请重新发起"}));
        }
        return;
    }
    if method == Method::Delete && path.starts_with("/pair/") {
        let id = path.trim_start_matches("/pair/");
        let before = inner.pending.len();
        inner
            .pending
            .retain(|p| !(p.id == id && p.secret == token && p.ip == ip && p.decision.is_none()));
        let removed = inner.pending.len() != before;
        drop(inner);
        if removed {
            response(request, 200, json!({"ok":true}));
        } else {
            response(request, 404, json!({"error":"配对请求不存在或已处理"}));
        }
        return;
    }
    if !inner.sessions.contains_key(&token) {
        drop(inner);
        response(request, 401, json!({"error":"请先在电脑端确认配对"}));
        return;
    }
    if method == Method::Delete && path == "/session" {
        inner.sessions.remove(&token);
        drop(inner);
        app.persist();
        response(request, 200, json!({"ok":true}));
        return;
    }
    // Hidden-to-tray WebViews can throttle timers. Keep serving the last
    // published snapshot; an incoming command still wakes the main UI and
    // publishes a fresh one, so only a never-ready UI is unavailable.
    if inner.published.is_none() {
        drop(inner);
        response(
            request,
            503,
            json!({"error":"电脑界面尚未就绪，请稍后重试"}),
        );
        return;
    }
    if method == Method::Get && path == "/state" {
        let payload = inner.snapshot.clone();
        drop(inner);
        response(request, 200, payload);
        return;
    }
    if method == Method::Post && path == "/command" {
        drop(inner);
        let data = match body(&mut request) {
            Ok(data) => data,
            Err(e) => {
                response(request, 400, json!({"error":e}));
                return;
            }
        };
        let Some(client_id) = data["id"]
            .as_str()
            .filter(|s| !s.is_empty() && s.len() <= 100)
        else {
            response(request, 400, json!({"error":"缺少指令编号"}));
            return;
        };
        let kind = data["command"]["type"].as_str().unwrap_or("");
        if ![
            "pet.add",
            "pet.remove",
            "pet.clear",
            "pet.update",
            "settings",
            "sticker.gesture",
            "effect.play",
            "effect.stop",
            "prank.start",
            "prank.stop",
            "distort.play",
            "distort.stop",
            "combo.play",
            "window.fx",
            "window.cancel",
            "domain.stop",
            "clear.all",
        ]
        .contains(&kind)
        {
            response(request, 400, json!({"error":"不支持的遥控指令"}));
            return;
        }
        let key = format!("{token}:{client_id}");
        let id = secret();
        let (sender, receiver) = mpsc::channel();
        {
            let mut inner = state.0.lock().unwrap();
            if !inner.enabled
                || inner.generation != generation
                || !inner.sessions.contains_key(&token)
            {
                drop(inner);
                response(request, 401, json!({"error":"连接已关闭"}));
                return;
            }
            if let Some((_, result)) = inner.completed.get(&key) {
                let result = result.clone();
                drop(inner);
                match result {
                    Ok(()) => response(request, 200, json!({"ok":true})),
                    Err(e) => response(request, 400, json!({"error":e})),
                }
                return;
            }
            if inner.replies.len() >= 16 || inner.completed.len() >= 512 {
                drop(inner);
                response(request, 429, json!({"error":"操作太快，请稍后重试"}));
                return;
            }
            inner.replies.insert(id.clone(), sender);
        }
        let result = match app.command(&id, &data["command"]) {
            Ok(()) => receiver
                .recv_timeout(Duration::from_secs(4))
                .unwrap_or_else(|_| Err("电脑未返回执行结果，请检查桌面后再操作".into())),
            Err(_) => Err("无法联系电脑主界面".into()),
        };
        {
            let mut inner = state.0.lock().unwrap();
            inner.replies.remove(&id);
            inner
                .completed
                .insert(key, (Instant::now(), result.clone()));
        }
        match result {
            Ok(()) => response(request, 200, json!({"ok":true})),
            Err(e) => response(request, 400, json!({"error":e})),
        }
        return;
    }
    drop(inner);
    response(request, 404, json!({"error":"接口不存在"}));
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::Write,
        net::{SocketAddr, TcpStream},
        sync::atomic::{AtomicBool, Ordering},
    };
    #[test]
    fn rejects_public_and_ipv6_peers() {
        assert!(private("192.168.1.1".parse().unwrap()));
        assert!(private("10.0.0.1".parse().unwrap()));
        assert!(private("172.16.0.1".parse().unwrap()));
        assert!(!private("172.32.0.1".parse().unwrap()));
        assert!(!private("8.8.8.8".parse().unwrap()));
        assert!(!private("::1".parse().unwrap()));
    }
    #[test]
    fn virtual_adapters_are_kept_but_ranked_last() {
        for name in [
            "VMware Network Adapter VMnet8",
            "vEthernet (WSL)",
            "Hyper-V Virtual Ethernet Adapter",
            "Tailscale",
        ] {
            assert!(virtual_interface(name), "{name}");
        }
        for name in ["Wi-Fi", "Ethernet", "以太网", "WLAN"] {
            assert!(!virtual_interface(name), "{name}");
        }
    }
    #[test]
    fn advertised_addresses_are_unique_private_ipv4() {
        let (address, rows) = lan_addresses();
        let mut seen = HashSet::new();
        for row in &rows {
            let ip: Ipv4Addr = row["ip"].as_str().unwrap().parse().unwrap();
            assert!(ip.is_private() && !ip.is_loopback(), "{ip}");
            assert!(seen.insert(ip), "duplicate {ip}");
            assert_eq!(row["port"].as_u64(), Some(u64::from(PORT)));
        }
        assert_eq!(
            address,
            rows.first()
                .map(|row| format!("{}:{}", row["ip"].as_str().unwrap(), PORT))
        );
        assert_eq!(
            rows.iter()
                .filter(|row| row["primary"].as_bool() == Some(true))
                .count(),
            usize::from(!rows.is_empty())
        );
    }
    #[test]
    fn pairing_is_off_and_secrets_are_ephemeral() {
        let state = LanState::default();
        let inner = state.0.lock().unwrap();
        assert!(!inner.enabled);
        assert!(inner.pending.is_empty());
        assert!(inner.sessions.is_empty());
        assert_ne!(secret(), secret());
    }
    #[test]
    fn stored_switch_and_sessions_roundtrip_for_restart() {
        let state = LanState::default();
        let mut inner = state.0.lock().unwrap();
        inner.enabled = true;
        inner.id = "desk-1".into();
        inner.sessions.insert(
            "token-1".into(),
            Session {
                id: "phone-1".into(),
                name: "phone".into(),
                ip: "10.0.0.2".into(),
            },
        );
        let json = serde_json::to_string(&stored(&inner)).unwrap();
        let back: StoredLan = serde_json::from_str(&json).unwrap();
        assert!(back.enabled);
        assert_eq!(back.id, "desk-1");
        assert_eq!(back.sessions.len(), 1);
        assert_eq!(back.sessions[0].token, "token-1");
    }
    #[test]
    fn expires_pending_and_rate_buckets_but_keeps_paired_sessions() {
        let state = LanState::default();
        let mut inner = state.0.lock().unwrap();
        inner.pending.push(Pending {
            id: secret(),
            secret: secret(),
            name: "phone".into(),
            ip: "10.0.0.2".into(),
            created: Instant::now() - TTL,
            decision: None,
            token: None,
        });
        inner.sessions.insert(
            secret(),
            Session {
                id: secret(),
                name: "phone".into(),
                ip: "10.0.0.2".into(),
            },
        );
        inner.attempts.insert(
            "10.0.0.2".into(),
            (Instant::now() - Duration::from_secs(61), 5),
        );
        prune(&mut inner);
        assert!(inner.pending.is_empty());
        assert_eq!(inner.sessions.len(), 1);
        assert!(inner.attempts.is_empty());
    }
    struct TestDesktop(LanState);
    impl DesktopBridge for TestDesktop {
        fn show(&self) {}
        fn command(&self, id: &str, command: &Value) -> Result<(), String> {
            let mut inner = self.0 .0.lock().unwrap();
            if command["type"] == "pet.add" {
                inner.snapshot["pets"]
                    .as_array_mut()
                    .unwrap()
                    .push(json!({"id":"test-pet","stickerId":command["stickerId"]}));
            }
            if let Some(sender) = inner.replies.remove(id) {
                sender.send(Ok(())).unwrap();
            }
            Ok(())
        }
    }
    fn http(
        address: SocketAddr,
        method: &str,
        path: &str,
        token: &str,
        data: Value,
    ) -> (u16, Value) {
        let body = if data.is_null() {
            String::new()
        } else {
            data.to_string()
        };
        let mut stream = TcpStream::connect(address).unwrap();
        stream
            .set_read_timeout(Some(Duration::from_secs(5)))
            .unwrap();
        write!(stream, "{method} {path} HTTP/1.1\r\nHost: {address}\r\nAuthorization: Bearer {token}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).unwrap();
        let mut reply = String::new();
        stream.read_to_string(&mut reply).unwrap();
        let (headers, body) = reply.split_once("\r\n\r\n").unwrap();
        (
            headers.split_whitespace().nth(1).unwrap().parse().unwrap(),
            serde_json::from_str(body).unwrap(),
        )
    }
    #[test]
    fn http_pair_approve_command_revoke_roundtrip() {
        let state = LanState::default();
        {
            let mut i = state.0.lock().unwrap();
            i.enabled = true;
            i.snapshot = json!({"pets":[]});
            // A hidden main window can be throttled; an older snapshot is
            // still served as long as the UI has published at least once.
            i.published = Some(Instant::now() - Duration::from_secs(60));
        }
        let server = Server::http("127.0.0.1:0").unwrap();
        let address = server.server_addr().to_ip().unwrap();
        let stop = Arc::new(AtomicBool::new(false));
        let end = stop.clone();
        let worker_state = state.clone();
        let worker = std::thread::spawn(move || {
            let desktop = TestDesktop(worker_state.clone());
            while !end.load(Ordering::Relaxed) {
                if let Ok(Some(request)) = server.recv_timeout(Duration::from_millis(20)) {
                    serve(request, &worker_state, &desktop, 0);
                }
            }
        });
        assert_eq!(http(address, "GET", "/state", "", Value::Null).0, 401);
        let health = http(address, "GET", "/health", "", Value::Null).1;
        assert_eq!(health["service"], "stickerbaby-lan");
        assert!(health.get("pin").is_none());
        // No code is required: the desktop approval dialog is the boundary.
        let pending = http(address, "POST", "/pair", "", json!({"name":"test phone"})).1;
        // Re-tapping the same computer reuses the pending request.
        let again = http(address, "POST", "/pair", "", json!({"name":"test phone"})).1;
        assert_eq!(again["id"], pending["id"]);
        assert_eq!(again["pollToken"], pending["pollToken"]);
        let path = format!("/pair/{}", pending["id"].as_str().unwrap());
        let poll = pending["pollToken"].as_str().unwrap();
        // Cancelling on the phone removes the pending dialog on the desktop.
        assert_eq!(http(address, "DELETE", &path, poll, Value::Null).0, 200);
        assert!(state.0.lock().unwrap().pending.is_empty());
        let pending = http(address, "POST", "/pair", "", json!({"name":"test phone"})).1;
        let path = format!("/pair/{}", pending["id"].as_str().unwrap());
        let poll = pending["pollToken"].as_str().unwrap();
        assert_eq!(
            http(address, "GET", &path, poll, Value::Null).1["status"],
            "pending"
        );
        assert_eq!(http(address, "GET", "/state", poll, Value::Null).0, 401);
        assert_eq!(
            http(address, "GET", &path, "wrong-poll-token", Value::Null).0,
            404
        );
        decide(
            &mut state.0.lock().unwrap(),
            pending["id"].as_str().unwrap(),
            true,
        )
        .unwrap();
        let approved = http(address, "GET", &path, poll, Value::Null).1;
        assert_eq!(approved["status"], "approved");
        let token = approved["token"].as_str().unwrap();
        let command = json!({"id":"same-request","command":{"type":"pet.add","stickerId":"shiba"}});
        assert_eq!(
            http(address, "POST", "/command", token, command.clone()).0,
            200
        );
        assert_eq!(http(address, "POST", "/command", token, command).0, 200);
        let snapshot = http(address, "GET", "/state", token, Value::Null).1;
        assert_eq!(snapshot["pets"].as_array().unwrap().len(), 1);
        assert_eq!(
            http(
                address,
                "POST",
                "/command",
                token,
                json!({"id":"unsupported","command":{"type":"invoke","command":"quit_app"}})
            )
            .0,
            400
        );
        assert_eq!(
            http(address, "DELETE", "/session", token, Value::Null).0,
            200
        );
        assert_eq!(http(address, "GET", "/state", token, Value::Null).0, 401);
        {
            let mut i = state.0.lock().unwrap();
            i.enabled = false;
        }
        assert_eq!(http(address, "GET", "/health", "", Value::Null).0, 503);
        stop.store(true, Ordering::Relaxed);
        worker.join().unwrap();
    }
}
