use std::sync::atomic::{AtomicBool, Ordering};
use tauri::Manager;

static ON_SHUTDOWN_HOOK: std::sync::OnceLock<fn()> = std::sync::OnceLock::new();
static SHUTDOWN_EXECUTED: AtomicBool = AtomicBool::new(false);

pub(crate) fn register_shutdown_hook(hook: fn()) {
    let _ = ON_SHUTDOWN_HOOK.set(hook);
}

pub(crate) fn is_shutdown_executed() -> bool {
    SHUTDOWN_EXECUTED.load(Ordering::SeqCst)
}

/// デバッグ用のテストコマンド
#[tauri::command]
pub async fn test_command() -> Result<String, String> {
    Ok("SHIORI統合テスト成功!".to_string())
}

/// アプリケーション最小化コマンド
#[tauri::command]
pub async fn minimize_app(app_handle: tauri::AppHandle) -> Result<(), String> {
    let state = app_handle.state::<crate::common::state::AppState>();
    *state.is_minimized.lock() = true;
    #[cfg(desktop)]
    {
        for (_, window) in app_handle.webview_windows() {
            let _ = window.hide();
        }
    }
    #[cfg(not(desktop))]
    let _ = app_handle;
    Ok(())
}

/// アプリケーション終了時の一括クリーンアップ
pub fn shutdown_application(app_handle: &tauri::AppHandle) {
    if SHUTDOWN_EXECUTED.swap(true, Ordering::SeqCst) {
        return;
    }
    let lock_timeout = std::time::Duration::from_millis(1500);
    let state = app_handle.state::<crate::common::state::AppState>();
    if let Some(mut guard) = state.shiori_engine.try_lock_for(lock_timeout)
        && let Some(mut engine) = guard.take()
    {
        let _ = engine.unload();
    }
    if let Some(mut engines) = state.ghost_engines.try_lock_for(lock_timeout) {
        for (_, mut engine) in engines.drain() {
            let _ = engine.unload();
        }
    }

    if let Some(hook) = ON_SHUTDOWN_HOOK.get() {
        hook();
    }

    #[cfg(desktop)]
    crate::setup::mcp::cleanup_mcp_port_file();

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        for exe_name in [
            "nam-shiori-host.x86.exe",
            "nam-shiori-host.x64.exe",
            "nam-shiori-host.arm64.exe",
            "nam-shiori-host.exe",
        ] {
            let _ = std::process::Command::new("taskkill")
                .args(["/f", "/im", exe_name])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
        }
    }
}

/// アプリケーション終了コマンド
#[tauri::command]
pub async fn exit_app(app_handle: tauri::AppHandle) -> Result<(), String> {
    shutdown_application(&app_handle);
    app_handle.exit(0);
    Ok(())
}

/// メインウィンドウをモーダル表示用に前面表示するコマンド
#[tauri::command]
pub async fn show_modal_window(
    _app_handle: tauri::AppHandle,
    skip_taskbar: Option<bool>,
    width: Option<f64>,
    height: Option<f64>,
) -> Result<(), String> {
    #[cfg(desktop)]
    {
        let app_handle = _app_handle;
        let should_skip_taskbar = skip_taskbar.unwrap_or(false);
        if let Some(win) = app_handle.get_webview_window("main") {
            let logical_w = width.unwrap_or(640.0).clamp(220.0, 1200.0);
            let logical_h = height.unwrap_or(560.0).clamp(200.0, 900.0);
            let _ = win.set_size(tauri::Size::Logical(tauri::LogicalSize {
                width: logical_w,
                height: logical_h,
            }));
            let _ = win.set_skip_taskbar(should_skip_taskbar);
            let mut positioned = false;
            if let Ok(Some(monitor)) = win.current_monitor().or_else(|_| win.primary_monitor()) {
                let scale = monitor.scale_factor();
                let wa = monitor.work_area();
                let phys_w = (logical_w * scale).round() as i32;
                let phys_h = (logical_h * scale).round() as i32;
                let x = wa.position.x + ((wa.size.width as i32 - phys_w).max(0) / 2);
                let y = wa.position.y + ((wa.size.height as i32 - phys_h).max(0) / 2);
                if win
                    .set_position(tauri::Position::Physical(tauri::PhysicalPosition { x, y }))
                    .is_ok()
                {
                    positioned = true;
                }
            }
            if !positioned {
                let _ = win.center();
            }
            let _ = win.unminimize();
            let _ = win.show();
            let _ = win.set_focus();
        }
    }
    #[cfg(not(desktop))]
    let _ = skip_taskbar;
    Ok(())
}

/// メインウィンドウ（モーダル表示用）を非表示にするコマンド
#[tauri::command]
pub async fn hide_modal_window(_app_handle: tauri::AppHandle) -> Result<(), String> {
    #[cfg(desktop)]
    {
        let app_handle = _app_handle;
        if let Some(win) = app_handle.get_webview_window("main") {
            let _ = win.set_skip_taskbar(true);
            let _ = win.hide();
        }
    }
    Ok(())
}
