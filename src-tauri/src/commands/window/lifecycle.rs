use tauri::Manager;

static ON_SHUTDOWN_HOOK: std::sync::OnceLock<fn()> = std::sync::OnceLock::new();

pub(crate) fn register_shutdown_hook(hook: fn()) {
    let _ = ON_SHUTDOWN_HOOK.set(hook);
}

/// デバッグ用のテストコマンド
#[tauri::command]
#[specta::specta]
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
    let state = app_handle.state::<crate::common::state::AppState>();
    if let Some(mut engine) = state.shiori_engine.lock().take() {
        let _ = engine.unload();
    }
    let mut engines = state.ghost_engines.lock();
    for (_, mut engine) in engines.drain() {
        let _ = engine.unload();
    }

    if let Some(hook) = ON_SHUTDOWN_HOOK.get() {
        hook();
    }

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let _ = std::process::Command::new("taskkill")
            .args(["/f", "/im", "shiori-host32.exe"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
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
) -> Result<(), String> {
    #[cfg(desktop)]
    {
        let app_handle = _app_handle;
        let should_skip_taskbar = skip_taskbar.unwrap_or(false);
        if let Some(win) = app_handle.get_webview_window("main") {
            let _ = win.set_size(tauri::Size::Logical(tauri::LogicalSize {
                width: 640.0,
                height: 560.0,
            }));
            let _ = win.set_skip_taskbar(should_skip_taskbar);
            let _ = win.center();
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
