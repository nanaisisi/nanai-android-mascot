//! 独立入力ボックスウィンドウ (`inputbox_window`) 制御コマンド
//!
//! `balloonc0`〜`balloonc5` および `balloonc*s.txt` (`communicatebox.x/y/width/height`) を
//! 通常トークバルーン（`balloon_window_*`）から独立した専用ウィンドウとして表示する。

use parking_lot::Mutex;
use serde_json::Value;

#[cfg(desktop)]
use tauri::{Emitter, Manager};

static PENDING_INPUTBOX_COMMAND: Mutex<Option<Value>> = Mutex::new(None);

const INPUTBOX_WINDOW_LABEL: &str = "inputbox_window";
const DEFAULT_INPUTBOX_WIDTH: f64 = 400.0;
const DEFAULT_INPUTBOX_HEIGHT: f64 = 96.0;

#[cfg(desktop)]
fn resolve_work_area_logical(app_handle: &tauri::AppHandle) -> (f64, f64, f64, f64) {
    if let Ok(Some(monitor)) = app_handle.primary_monitor() {
        let scale = monitor.scale_factor().max(0.5);
        let work = monitor.work_area();
        return (
            work.position.x as f64 / scale,
            work.position.y as f64 / scale,
            work.size.width as f64 / scale,
            work.size.height as f64 / scale,
        );
    }
    (0.0, 0.0, 1280.0, 720.0)
}

#[cfg(desktop)]
fn clamp_position_to_work_area(
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    work_area: (f64, f64, f64, f64),
) -> (f64, f64) {
    let (work_x, work_y, work_w, work_h) = work_area;
    let max_x = (work_x + work_w - width).max(work_x);
    let max_y = (work_y + work_h - height).max(work_y);
    (x.clamp(work_x, max_x), y.clamp(work_y, max_y))
}

#[cfg(desktop)]
fn compute_initial_position(
    app_handle: &tauri::AppHandle,
    scope_id: i32,
    width: f64,
    height: f64,
) -> (f64, f64) {
    let work_area = resolve_work_area_logical(app_handle);
    let (work_x, work_y, work_w, work_h) = work_area;

    // 対象スコープのバルーンまたはキャラクターウィンドウ付近に配置（見切れ防止のため work_area 内にクランプ）
    let anchor_labels = [
        format!("balloon_window_{scope_id}"),
        format!("subchar_window_{scope_id}"),
    ];
    for label in &anchor_labels {
        if let Some(anchor) = app_handle.get_webview_window(label)
            && anchor.is_visible().unwrap_or(false)
            && let (Ok(pos), Ok(size)) = (anchor.outer_position(), anchor.outer_size())
        {
            let scale = anchor.scale_factor().unwrap_or(1.0).max(0.5);
            let ax = pos.x as f64 / scale;
            let ay = pos.y as f64 / scale;
            let aw = size.width as f64 / scale;
            let ah = size.height as f64 / scale;
            let desired_x = ax + (aw - width) * 0.5;
            let desired_y = ay + ah + 8.0;
            let clamped =
                clamp_position_to_work_area(desired_x, desired_y, width, height, work_area);
            return clamped;
        }
    }

    let cx = work_x + (work_w - width) * 0.5;
    let cy = work_y + (work_h - height) * 0.65;
    clamp_position_to_work_area(cx, cy, width, height, work_area)
}

/// 独立入力ボックスウィンドウを表示し、コマンドを配送する
#[tauri::command]
pub async fn show_inputbox_window(
    app_handle: tauri::AppHandle,
    payload: Option<Value>,
    scope_id: Option<i32>,
    width: Option<f64>,
    height: Option<f64>,
) -> Result<(), String> {
    #[cfg(desktop)]
    {
        let scope = scope_id.unwrap_or(0);
        let win_w = width.unwrap_or(DEFAULT_INPUTBOX_WIDTH).clamp(160.0, 960.0);
        let win_h = height.unwrap_or(DEFAULT_INPUTBOX_HEIGHT).clamp(48.0, 720.0);

        if let Some(win) = app_handle.get_webview_window(INPUTBOX_WINDOW_LABEL) {
            if width.is_some() || height.is_some() {
                let _ = win.set_size(tauri::Size::Logical(tauri::LogicalSize {
                    width: win_w,
                    height: win_h,
                }));
            }
            if !win.is_visible().unwrap_or(false) {
                let (x, y) = compute_initial_position(&app_handle, scope, win_w, win_h);
                let _ = win.set_position(tauri::Position::Logical(tauri::LogicalPosition { x, y }));
            }
            let _ = win.set_decorations(false);
            let _ = win.set_shadow(false);
            let _ = win.show();
            let _ = win.set_focus();
            if let Some(cmd) = payload {
                let _ = win.emit("inputbox-command", cmd);
            }
            return Ok(());
        }

        if let Some(cmd) = payload {
            *PENDING_INPUTBOX_COMMAND.lock() = Some(cmd);
        }

        let (target_x, target_y) = compute_initial_position(&app_handle, scope, win_w, win_h);
        let win = tauri::WebviewWindowBuilder::new(
            &app_handle,
            INPUTBOX_WINDOW_LABEL,
            tauri::WebviewUrl::App("inputbox.html".into()),
        )
        .title("Nanai Android Mascot - Input Box")
        .inner_size(win_w, win_h)
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .position(target_x, target_y)
        .build()
        .map_err(|e| e.to_string())?;

        let _ = win.show();
        let _ = win.set_focus();
    }
    #[cfg(not(desktop))]
    {
        let _ = (app_handle, payload, scope_id, width, height);
    }
    Ok(())
}

/// 独立入力ボックスウィンドウのリサイズ（`balloonc*.png` 実寸合わせ + work_area クランプ）
#[tauri::command]
pub async fn resize_inputbox_window(
    app_handle: tauri::AppHandle,
    width: f64,
    height: f64,
) -> Result<(), String> {
    #[cfg(desktop)]
    {
        let win_w = width.clamp(160.0, 960.0);
        let win_h = height.clamp(48.0, 720.0);
        if let Some(win) = app_handle.get_webview_window(INPUTBOX_WINDOW_LABEL) {
            let _ = win.set_size(tauri::Size::Logical(tauri::LogicalSize {
                width: win_w,
                height: win_h,
            }));
            if let Ok(pos) = win.outer_position() {
                let scale = win.scale_factor().unwrap_or(1.0).max(0.5);
                let cur_x = pos.x as f64 / scale;
                let cur_y = pos.y as f64 / scale;
                let work_area = resolve_work_area_logical(&app_handle);
                let (nx, ny) = clamp_position_to_work_area(cur_x, cur_y, win_w, win_h, work_area);
                if (nx - cur_x).abs() > 1.0 || (ny - cur_y).abs() > 1.0 {
                    let _ = win.set_position(tauri::Position::Logical(tauri::LogicalPosition {
                        x: nx,
                        y: ny,
                    }));
                }
            }
        }
    }
    #[cfg(not(desktop))]
    {
        let _ = (app_handle, width, height);
    }
    Ok(())
}

/// 独立入力ボックスウィンドウを非表示にする
#[tauri::command]
pub async fn hide_inputbox_window(app_handle: tauri::AppHandle) -> Result<(), String> {
    *PENDING_INPUTBOX_COMMAND.lock() = None;
    #[cfg(desktop)]
    {
        if let Some(win) = app_handle.get_webview_window(INPUTBOX_WINDOW_LABEL) {
            let _ = win.hide();
        }
    }
    #[cfg(not(desktop))]
    {
        let _ = app_handle;
    }
    Ok(())
}

/// 初回ウィンドウ生成時に退避したコマンドを取り出す
#[tauri::command]
pub async fn take_pending_inputbox_command() -> Result<Option<Value>, String> {
    Ok(PENDING_INPUTBOX_COMMAND.lock().take())
}
