//! 基本 SHIORI リクエスト / イベント / 通知 送信コマンド

use crate::common::state::AppState;
use crate::ui_adapter::shiori::{
    SecurityLevel, ShioriRequest, ShioriResponse, build_standard_capability_references,
};
use tauri::Manager;

#[derive(PartialEq, PartialOrd, Clone, Copy)]
enum LogLevel {
    Off,
    Info,
    Trace,
}

/// 開発ビルドでのみ NANAI_LOG を参照する。リリースビルドは常に Off。
fn log_level() -> LogLevel {
    if !cfg!(debug_assertions) {
        return LogLevel::Off;
    }
    match std::env::var("NANAI_LOG").as_deref() {
        Ok("off") => LogLevel::Off,
        Ok("trace") => LogLevel::Trace,
        _ => LogLevel::Info,
    }
}

/// エンジンへのリクエスト委譲（main / 個別ゴースト共通）
pub(super) fn dispatch_request(
    state: &AppState,
    request: &str,
    ghost_id: &str,
    try_lock_only: bool,
) -> Result<String, String> {
    if !ghost_id.is_empty() && ghost_id != "main" {
        {
            let engines = state.ghost_engines.lock();
            if let Some(engine) = engines.get(ghost_id) {
                return engine.request(request);
            }
        }
        let is_current_main = state.current_ghost_name.lock().as_deref() == Some(ghost_id);
        if !is_current_main {
            return Err("Ghost engine not found".to_string());
        }
    }
    let engine_lock = if try_lock_only {
        match state.shiori_engine.try_lock() {
            Some(guard) => guard,
            None => {
                return Ok("SHIORI/3.0 204 No Content\r\nCharset: UTF-8\r\n\r\n".to_string());
            }
        }
    } else {
        state.shiori_engine.lock()
    };
    if let Some(ref engine) = *engine_lock {
        engine.request(request)
    } else {
        Err("No active SHIORI engine loaded".to_string())
    }
}

pub(super) async fn dispatch_request_blocking(
    app_handle: tauri::AppHandle,
    request: String,
    ghost_id: String,
    try_lock_only: bool,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app_handle.state::<AppState>();
        dispatch_request(&state, &request, &ghost_id, try_lock_only)
    })
    .await
    .map_err(|e| format!("SHIORI task join error: {e}"))?
}

/// SHIORIにリクエストを送信（SHIORI/3.0 プロトコル準拠）
#[tauri::command]
pub(crate) async fn send_shiori_request(
    app_handle: tauri::AppHandle,
    request: String,
    ghost_id: Option<String>,
) -> Result<String, String> {
    let gid = ghost_id.unwrap_or_else(|| "main".to_string());

    let level = log_level();
    let noisy = request.contains("ID: OnSecondChange");
    let try_lock_only = noisy || request.contains("ID: OnMouseMove");
    if level >= LogLevel::Trace && !noisy {
        println!(
            "📤 [Rust] SHIORI request (ghost: {}):\n{}",
            gid,
            request.trim()
        );
    }

    let result = dispatch_request_blocking(app_handle, request, gid.clone(), try_lock_only).await;

    match &result {
        Ok(res) => {
            if level >= LogLevel::Trace && !noisy {
                println!(
                    "📥 [Rust] SHIORI response (ghost: {}):\n{}",
                    gid,
                    res.trim()
                );
            }
        }
        Err(err) => {
            if level >= LogLevel::Info && !(noisy && level < LogLevel::Trace) {
                println!("❌ [Rust] SHIORI request failed (ghost: {}): {}", gid, err);
            }
        }
    }

    result
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub(crate) struct SendShioriEventParams {
    event: String,
    #[serde(alias = "args")]
    references: Option<Vec<String>>,
    #[serde(alias = "ghostName", alias = "ghost_id")]
    ghost_id: Option<String>,
}

impl SendShioriEventParams {
    fn event(&self) -> &str {
        &self.event
    }

    fn references(&self) -> Option<&Vec<String>> {
        self.references.as_ref()
    }

    fn ghost_id(&self) -> Option<&str> {
        self.ghost_id.as_deref()
    }
}

/// SHIORIにイベントを送信（簡易版・パラメータ指定対応）
#[tauri::command]
pub(crate) async fn send_shiori_event(
    app_handle: tauri::AppHandle,
    params: SendShioriEventParams,
) -> Result<String, String> {
    let mut req = ShioriRequest::get(
        params.event(),
        &params.references().cloned().unwrap_or_default(),
    );
    req = req
        .with_sender("NanaiMascot")
        .with_security_level(SecurityLevel::Local);
    send_shiori_request(
        app_handle,
        req.build(),
        params.ghost_id().map(ToString::to_string),
    )
    .await
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub(crate) struct SendShioriNotifyParams {
    event: String,
    references: Option<Vec<String>>,
    #[serde(alias = "ghostId")]
    ghost_id: Option<String>,
}

impl SendShioriNotifyParams {
    #[allow(dead_code)]
    pub(crate) fn into_parts(self) -> (String, Option<Vec<String>>, Option<String>) {
        (self.event, self.references, self.ghost_id)
    }
}

/// SHIORIへ NOTIFY コマンドで情報を通知（UKADOC notify イベント群）
#[tauri::command]
pub(crate) async fn send_shiori_notify(
    app_handle: tauri::AppHandle,
    event: String,
    references: Option<Vec<String>>,
    #[allow(non_snake_case)] ghostId: Option<String>,
    ghost_id: Option<String>,
) -> Result<String, String> {
    let refs = references.unwrap_or_default();
    let gid = ghost_id.or(ghostId);
    if event == "OnNotifySelfInfo" || event == "installedshellname" {
        println!("🔔 SHIORI Notify '{}' refs={:?}", event, refs);
    }
    let mut req = ShioriRequest::notify(&event, &refs);
    req = req
        .with_sender("NanaiMascot")
        .with_security_level(SecurityLevel::Local);
    send_shiori_request(app_handle, req.build(), gid).await
}

/// SHIORI へ UKADOC 準拠の capability Notify イベントを送信
#[allow(dead_code)]
#[tauri::command]
pub(super) async fn send_shiori_capability(
    app_handle: tauri::AppHandle,
    ghost_id: Option<String>,
) -> Result<String, String> {
    let refs = build_standard_capability_references();
    let mut req = ShioriRequest::capability(&refs);
    req = req
        .with_sender("NanaiMascot")
        .with_security_level(SecurityLevel::Local);
    send_shiori_request(app_handle, req.build(), ghost_id).await
}

/// SHIORI イベントを送信し、解析済み `ShioriResponse` オブジェクトで返す
#[tauri::command]
pub(crate) async fn send_shiori_event_typed(
    app_handle: tauri::AppHandle,
    event: String,
    references: Option<Vec<String>>,
    ghost_name: Option<String>,
    ghost_id: Option<String>,
) -> Result<ShioriResponse, String> {
    let gid = ghost_id
        .or(ghost_name)
        .unwrap_or_else(|| "main".to_string());
    let refs = references.unwrap_or_default();
    let mut req = ShioriRequest::get(&event, &refs);
    req = req
        .with_sender("NanaiMascot")
        .with_security_level(SecurityLevel::Local);

    let text = req.build();
    let try_lock_only = event == "OnSecondChange" || event == "OnMouseMove";
    if !try_lock_only {
        println!(
            "🔍 [Rust] dispatch_request for event '{}' with gid '{}'",
            event, gid
        );
    }
    let raw = dispatch_request_blocking(app_handle, text, gid, try_lock_only).await?;
    let parsed = ShioriResponse::parse(&raw)?;
    let is_no_content = parsed.value().unwrap_or("").is_empty();
    if event != "OnSecondChange" && !(event == "OnMouseMove" && is_no_content) {
        if event.starts_with("OnMouse") {
            println!(
                "✨ SHIORI Event '{}' refs={:?} -> status={:?}, value='{}'",
                event,
                refs,
                parsed.status(),
                parsed.value().unwrap_or("")
            );
        } else {
            println!(
                "✨ SHIORI Event '{}' -> status={:?}, value='{}'",
                event,
                parsed.status(),
                parsed.value().unwrap_or("")
            );
        }
    }
    Ok(parsed)
}
