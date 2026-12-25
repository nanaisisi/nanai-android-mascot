//! `\![execute,http-*]` Tauri コマンドモジュール。

pub mod client;
mod http3;
pub mod info;
pub mod options;

use self::client::{HttpShioriEvent, execute_http_request};
use self::options::{HttpMethod, ParsedHttpOptions};
use crate::common::state::AppState;
use serde::Deserialize;
use std::path::PathBuf;
use tauri::State;

/// フロントエンドから渡される `\![execute,http-*]` 実行リクエスト。
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExecuteHttpPayload {
    pub request_id: String,
    pub subcommand: String,
    pub url: String,
    pub options: Vec<String>,
    pub ghost_path: Option<String>,
}

struct ActiveUrlGuard<'a> {
    state: &'a AppState,
    url: String,
}

impl Drop for ActiveUrlGuard<'_> {
    fn drop(&mut self) {
        self.state.active_http_requests.lock().remove(&self.url);
    }
}

fn resolve_ghost_dir(
    app_handle: &tauri::AppHandle,
    state: &AppState,
    ghost_path: Option<&str>,
) -> PathBuf {
    if let Some(p) = ghost_path.map(str::trim).filter(|p| !p.is_empty()) {
        let candidate = PathBuf::from(p);
        if candidate.is_dir() {
            return candidate;
        }
    }
    if let Some(name) = state.current_ghost_name.lock().clone()
        && let Ok(root) = crate::common::paths::resolve_user_data_root(app_handle)
    {
        let candidate = root.join("ghost").join(name);
        if candidate.is_dir() {
            return candidate;
        }
    }
    crate::common::paths::resolve_user_data_root(app_handle).unwrap_or_else(|_| PathBuf::from("."))
}

/// `\![execute,http-get/post/put/head/delete/patch/options,...]` を実行し、
/// 発生させるべき SHIORI イベント列を返す。
#[tauri::command]
pub async fn execute_http(
    payload: ExecuteHttpPayload,
    app_handle: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<HttpShioriEvent>, String> {
    let method = HttpMethod::parse_subcommand(&payload.subcommand).ok_or_else(|| {
        format!(
            "Unsupported HTTP execute subcommand: {}",
            payload.subcommand
        )
    })?;
    let url = payload.url.trim().to_string();
    let opts = ParsedHttpOptions::parse(&payload.options);

    if url.is_empty() {
        return Ok(vec![HttpShioriEvent {
            event_name: opts.event_names().failure,
            references: vec![
                method.as_str().to_string(),
                opts.async_id.clone(),
                url,
                String::new(),
                "paramerror".to_string(),
                String::new(),
                String::new(),
            ],
        }]);
    }

    // 同一 URL がすでに進行中の場合は実行せず downloading 失敗を返す（OnExecuteHTTPInfo は出さない）
    {
        let mut active = state.active_http_requests.lock();
        if !active.insert(url.clone()) {
            return Ok(vec![HttpShioriEvent {
                event_name: opts.event_names().failure,
                references: vec![
                    method.as_str().to_string(),
                    opts.async_id.clone(),
                    url,
                    String::new(),
                    "downloading".to_string(),
                    String::new(),
                    String::new(),
                ],
            }]);
        }
    }
    let _guard = ActiveUrlGuard {
        state: &state,
        url: url.clone(),
    };

    let ghost_dir = resolve_ghost_dir(&app_handle, &state, payload.ghost_path.as_deref());
    Ok(execute_http_request(
        &app_handle,
        &state,
        &payload.request_id,
        method,
        &url,
        &opts,
        &ghost_dir,
    )
    .await)
}
