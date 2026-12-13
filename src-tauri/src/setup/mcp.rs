//! ローカル MCP サーバー (JSON-RPC 2.0 over NDJSON/TCP)
//!
//! `nam-mcp-bridge.exe` からの接続を受け付け、ゴーストの発話・状態取得・
//! SHIORI イベント送信・サーフェス切替・ゴースト一覧取得を提供する。

use crate::common::state::AppState;
use crate::ui_adapter::shiori::{SecurityLevel, ShioriRequest, ShioriResponse};
use serde_json::{Value, json};
use std::path::PathBuf;
use std::sync::OnceLock;
use tauri::{Emitter, Manager};

static MCP_PORT_FILE: OnceLock<PathBuf> = OnceLock::new();

#[cfg(desktop)]
pub fn start_mcp_server(app_handle: tauri::AppHandle) {
    tauri::async_runtime::spawn(async move {
        let bind_port: u16 = std::env::var("NAM_MCP_PORT")
            .ok()
            .and_then(|s| s.trim().parse().ok())
            .unwrap_or(0);

        let listener = match tokio::net::TcpListener::bind(("127.0.0.1", bind_port)).await {
            Ok(l) => l,
            Err(e) => {
                log::warn!("⚠️ MCP server bind failed: {e}");
                return;
            }
        };

        let Ok(local_addr) = listener.local_addr() else {
            return;
        };
        let port = local_addr.port();

        if let Ok(dir) = app_handle.path().app_local_data_dir() {
            let _ = std::fs::create_dir_all(&dir);
            let port_file = dir.join("mcp.port");
            if std::fs::write(&port_file, format!("{port}\n")).is_ok() {
                let _ = MCP_PORT_FILE.set(port_file);
            }
        }

        log::info!("🔌 MCP server listening on 127.0.0.1:{port}");

        loop {
            let Ok((stream, _)) = listener.accept().await else {
                break;
            };
            let handle = app_handle.clone();
            tauri::async_runtime::spawn(async move {
                handle_client(handle, stream).await;
            });
        }
    });
}

#[cfg(desktop)]
pub fn cleanup_mcp_port_file() {
    if let Some(path) = MCP_PORT_FILE.get() {
        let _ = std::fs::remove_file(path);
    }
}

#[cfg(desktop)]
async fn handle_client(app_handle: tauri::AppHandle, stream: tokio::net::TcpStream) {
    use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};

    let (reader, mut writer) = stream.into_split();
    let mut lines = BufReader::new(reader).lines();

    while let Ok(Some(line)) = lines.next_line().await {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Some(resp) = handle_jsonrpc_line(&app_handle, trimmed).await {
            let mut out = resp.to_string();
            out.push('\n');
            if writer.write_all(out.as_bytes()).await.is_err() {
                break;
            }
            if writer.flush().await.is_err() {
                break;
            }
        }
    }
}

fn jsonrpc_ok(id: Value, result: Value) -> Value {
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "result": result,
    })
}

fn jsonrpc_err(id: Value, code: i64, message: &str) -> Value {
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "error": {
            "code": code,
            "message": message,
        }
    })
}

fn tool_definitions() -> Value {
    json!([
        {
            "name": "speak",
            "description": "Play SakuraScript on the active ghost (speaks text and runs animations/surface tags).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "script": {
                        "type": "string",
                        "description": "SakuraScript string to execute (e.g. \"\\\\0\\\\s[0]こんにちは！\\\\e\")."
                    }
                },
                "required": ["script"]
            }
        },
        {
            "name": "get_ghost_status",
            "description": "Get the currently loaded ghost name, path, active ghosts map, and SHIORI engine status.",
            "inputSchema": {
                "type": "object",
                "properties": {}
            }
        },
        {
            "name": "send_shiori_event",
            "description": "Send a SHIORI/3.0 GET event to the active ghost and return its response.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "id": {
                        "type": "string",
                        "description": "SHIORI event ID (e.g. \"OnBoot\", \"OnAITalk\")."
                    },
                    "references": {
                        "type": "array",
                        "items": { "type": "string" },
                        "description": "Optional Reference0..N values."
                    },
                    "ghost_id": {
                        "type": "string",
                        "description": "Target ghost ID (defaults to \"main\")."
                    },
                    "play_script": {
                        "type": "boolean",
                        "description": "If true and SHIORI returns a Value script, play it automatically."
                    }
                },
                "required": ["id"]
            }
        },
        {
            "name": "change_surface",
            "description": "Change the character surface for a given scope (0 = sakura, 1 = kero).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "surface": {
                        "type": "integer",
                        "description": "Surface ID to switch to."
                    },
                    "scope": {
                        "type": "integer",
                        "description": "Character scope index (default 0)."
                    }
                },
                "required": ["surface"]
            }
        },
        {
            "name": "list_ghosts",
            "description": "Scan and list available ghosts in the specified or default ghost directory.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "ghost_dir": {
                        "type": "string",
                        "description": "Optional directory path containing ghosts."
                    }
                }
            }
        },
        {
            "name": "get_window_diagnostics",
            "description": "Inspect open Tauri windows (position, size, visibility, scaleFactor, monitor workArea, balloon offsets, and balloon workArea Y-clamp status).",
            "inputSchema": {
                "type": "object",
                "properties": {}
            }
        },
        {
            "name": "reset_positions",
            "description": "Reset character and/or balloon window positions using the workspace-basis defaults.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "target": {
                        "type": "string",
                        "enum": ["all", "balloon", "character"],
                        "description": "Which positions to reset (defaults to \"all\")."
                    }
                }
            }
        }
    ])
}

pub(crate) async fn handle_jsonrpc_line(app_handle: &tauri::AppHandle, raw: &str) -> Option<Value> {
    let req: Value = match serde_json::from_str(raw) {
        Ok(v) => v,
        Err(e) => {
            return Some(jsonrpc_err(
                Value::Null,
                -32700,
                &format!("Parse error: {e}"),
            ));
        }
    };

    let method = req.get("method").and_then(|m| m.as_str()).unwrap_or("");
    let id = req.get("id").cloned();
    let params = req.get("params").cloned().unwrap_or(Value::Null);

    // 通知 (id なし) は応答不要
    let id = id?;

    let resp = match method {
        "initialize" => jsonrpc_ok(
            id,
            json!({
                "protocolVersion": "2024-11-05",
                "capabilities": {
                    "tools": {}
                },
                "serverInfo": {
                    "name": "nanai-android-mascot",
                    "version": env!("CARGO_PKG_VERSION")
                }
            }),
        ),
        "ping" => jsonrpc_ok(id, json!({})),
        "tools/list" => jsonrpc_ok(id, json!({ "tools": tool_definitions() })),
        "tools/call" => {
            let name = params.get("name").and_then(|n| n.as_str()).unwrap_or("");
            let args = params
                .get("arguments")
                .cloned()
                .unwrap_or_else(|| json!({}));
            let (text, is_error) = execute_tool(app_handle, name, &args).await;
            jsonrpc_ok(
                id,
                json!({
                    "content": [{ "type": "text", "text": text }],
                    "isError": is_error,
                }),
            )
        }
        _ => jsonrpc_err(id, -32601, &format!("Method not found: {method}")),
    };

    Some(resp)
}

async fn execute_tool(app_handle: &tauri::AppHandle, name: &str, args: &Value) -> (String, bool) {
    match name {
        "speak" => {
            let Some(script) = args.get("script").and_then(|s| s.as_str()) else {
                return ("Missing required argument: script".to_string(), true);
            };
            if let Err(e) = app_handle.emit("mcp-play-script", json!({ "script": script })) {
                return (format!("Failed to emit speak event: {e}"), true);
            }
            (
                format!("Played SakuraScript ({} bytes)", script.len()),
                false,
            )
        }
        "change_surface" => {
            let Some(surface) = args.get("surface").and_then(|s| s.as_i64()) else {
                return (
                    "Missing required integer argument: surface".to_string(),
                    true,
                );
            };
            let scope = args.get("scope").and_then(|s| s.as_i64()).unwrap_or(0);
            let script = format!("\\p[{scope}]\\s[{surface}]");
            if let Err(e) = app_handle.emit("mcp-play-script", json!({ "script": script })) {
                return (format!("Failed to emit surface change: {e}"), true);
            }
            (format!("Changed scope {scope} to surface {surface}"), false)
        }
        "get_ghost_status" => {
            let state = app_handle.state::<AppState>();
            let current_ghost_name = state.current_ghost_name.lock().clone();
            let active_ghosts = state.active_ghosts.lock().clone();
            let shiori_loaded = state.shiori_engine.lock().is_some();
            let payload = json!({
                "currentGhostName": current_ghost_name,
                "activeGhosts": active_ghosts,
                "shioriLoaded": shiori_loaded,
            });
            (payload.to_string(), false)
        }
        "send_shiori_event" => {
            let Some(event_id) = args.get("id").and_then(|s| s.as_str()) else {
                return ("Missing required argument: id".to_string(), true);
            };
            let refs: Vec<String> = args
                .get("references")
                .and_then(|r| r.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|v| v.as_str().map(|s| s.to_string()))
                        .collect()
                })
                .unwrap_or_default();
            let ghost_id = args
                .get("ghost_id")
                .and_then(|s| s.as_str())
                .unwrap_or("main")
                .to_string();
            let play_script = args
                .get("play_script")
                .and_then(|b| b.as_bool())
                .unwrap_or(false);

            let req = ShioriRequest::get(event_id, &refs)
                .with_sender("NAM-MCP")
                .with_security_level(SecurityLevel::Local)
                .build();

            let handle = app_handle.clone();
            let res = tauri::async_runtime::spawn_blocking(move || {
                let state = handle.state::<AppState>();
                let engine_guard = state.shiori_engine.lock();
                if let Some(ref engine) = *engine_guard {
                    engine.request(&req)
                } else {
                    Err("No active SHIORI engine loaded".to_string())
                }
            })
            .await;

            match res {
                Ok(Ok(raw_resp)) => {
                    let parsed = ShioriResponse::parse(&raw_resp).ok();
                    let val = parsed.as_ref().and_then(|p| p.value.clone());
                    if play_script
                        && let Some(ref v) = val
                        && !v.is_empty()
                    {
                        let _ = app_handle.emit("mcp-play-script", json!({ "script": v }));
                    }
                    let out = json!({
                        "ghostId": ghost_id,
                        "statusCode": parsed.as_ref().map(|p| p.status),
                        "value": val,
                        "raw": raw_resp,
                    });
                    (out.to_string(), false)
                }
                Ok(Err(e)) => (format!("SHIORI error: {e}"), true),
                Err(e) => (format!("Task join error: {e}"), true),
            }
        }
        "list_ghosts" => {
            let dir_str = if let Some(explicit) = args.get("ghost_dir").and_then(|s| s.as_str()) {
                explicit.to_string()
            } else {
                let state = app_handle.state::<AppState>();
                let current_parent = state
                    .active_ghosts
                    .lock()
                    .values()
                    .next()
                    .and_then(|p| std::path::Path::new(p).parent())
                    .map(|p| p.to_string_lossy().into_owned());
                if let Some(p) = current_parent {
                    p
                } else if let Ok(data_dir) = app_handle.path().app_local_data_dir() {
                    data_dir.join("ghost").to_string_lossy().into_owned()
                } else {
                    "ghost".to_string()
                }
            };
            let state = app_handle.state::<AppState>();
            match crate::ghost::scan::scan_ghost_directory(state, dir_str, app_handle.clone()).await
            {
                Ok(scan) => (
                    serde_json::to_string(&scan).unwrap_or_else(|_| "{}".to_string()),
                    false,
                ),
                Err(e) => (format!("Failed to list ghosts: {e}"), true),
            }
        }
        "get_window_diagnostics" => collect_window_diagnostics(app_handle),
        "reset_positions" => reset_positions_tool(app_handle, args).await,
        _ => (format!("Unknown tool: {name}"), true),
    }
}

fn collect_window_diagnostics(app_handle: &tauri::AppHandle) -> (String, bool) {
    let state = app_handle.state::<AppState>();
    let num_characters = *state.num_characters.lock();
    let balloon_offsets: std::collections::BTreeMap<i32, (i32, i32)> = state
        .balloon_offsets
        .lock()
        .iter()
        .map(|(&k, &v)| (k, v))
        .collect();

    let mut windows = serde_json::Map::new();
    let mut entries: Vec<_> = app_handle.webview_windows().into_iter().collect();
    entries.sort_by(|a, b| a.0.cmp(&b.0));

    for (label, win) in entries {
        let visible = win.is_visible().unwrap_or(false);
        let scale_factor = win.scale_factor().unwrap_or(1.0);
        let pos = win.outer_position().ok();
        let size = win.outer_size().ok();
        let work_area = win.current_monitor().ok().flatten().map(|m| *m.work_area());

        let within_work_area_y = match (pos, size, work_area) {
            (Some(p), Some(s), Some(wa)) => {
                let wa_top = wa.position.y;
                let wa_bottom = wa.position.y + wa.size.height as i32;
                let win_bottom = p.y + s.height as i32;
                if s.height >= wa.size.height {
                    Some(p.y == wa_top)
                } else {
                    Some(p.y >= wa_top && win_bottom <= wa_bottom)
                }
            }
            _ => None,
        };

        windows.insert(
            label,
            json!({
                "visible": visible,
                "scaleFactor": scale_factor,
                "position": pos.map(|p| json!({ "x": p.x, "y": p.y })),
                "size": size.map(|s| json!({ "width": s.width, "height": s.height })),
                "workArea": work_area.map(|wa| json!({
                    "x": wa.position.x,
                    "y": wa.position.y,
                    "width": wa.size.width,
                    "height": wa.size.height,
                })),
                "withinWorkAreaY": within_work_area_y,
            }),
        );
    }

    let payload = json!({
        "numCharacters": num_characters,
        "balloonOffsets": balloon_offsets,
        "windows": windows,
    });
    (payload.to_string(), false)
}

async fn reset_positions_tool(app_handle: &tauri::AppHandle, args: &Value) -> (String, bool) {
    let target = args.get("target").and_then(|t| t.as_str()).unwrap_or("all");
    let state = app_handle.state::<AppState>();

    match target {
        "balloon" => {
            if let Err(e) =
                crate::commands::window::reset_balloon_positions(app_handle.clone(), state).await
            {
                return (format!("Failed to reset balloon positions: {e}"), true);
            }
            ("Reset balloon positions".to_string(), false)
        }
        "character" => {
            if let Err(e) = crate::commands::window::character_window::visibility::handlers::reset_character_positions(
                app_handle.clone(),
                state,
            )
            .await
            {
                return (format!("Failed to reset character positions: {e}"), true);
            }
            ("Reset character positions".to_string(), false)
        }
        "all" => {
            if let Err(e) = crate::commands::window::character_window::visibility::handlers::reset_character_positions(
                app_handle.clone(),
                app_handle.state::<AppState>(),
            )
            .await
            {
                return (format!("Failed to reset character positions: {e}"), true);
            }
            if let Err(e) = crate::commands::window::reset_balloon_positions(
                app_handle.clone(),
                app_handle.state::<AppState>(),
            )
            .await
            {
                return (format!("Failed to reset balloon positions: {e}"), true);
            }
            ("Reset character and balloon positions".to_string(), false)
        }
        other => (
            format!("Invalid target \"{other}\": expected \"all\", \"balloon\", or \"character\""),
            true,
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_tool_definitions_contains_expected_tools() {
        let tools = tool_definitions();
        let arr = tools.as_array().unwrap();
        let names: Vec<&str> = arr
            .iter()
            .filter_map(|t| t.get("name").and_then(|n| n.as_str()))
            .collect();
        assert_eq!(
            names,
            vec![
                "speak",
                "get_ghost_status",
                "send_shiori_event",
                "change_surface",
                "list_ghosts",
                "get_window_diagnostics",
                "reset_positions"
            ]
        );
    }

    #[test]
    fn test_jsonrpc_helpers() {
        let ok = jsonrpc_ok(json!(1), json!({"a": 1}));
        assert_eq!(ok["jsonrpc"], "2.0");
        assert_eq!(ok["id"], 1);
        assert_eq!(ok["result"]["a"], 1);

        let err = jsonrpc_err(json!(2), -32601, "missing");
        assert_eq!(err["error"]["code"], -32601);
    }
}
