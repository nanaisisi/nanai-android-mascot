use std::sync::atomic::{AtomicU32, Ordering};
use tauri::{Emitter, Manager};

static CLOSE_REQUEST_COUNT: AtomicU32 = AtomicU32::new(0);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum WindowClosePolicy {
    GracefulClose { reason: &'static str },
    HideModal,
    HideOnly,
    AllowClose,
}

fn classify_window_close_action(
    label: &str,
    main_is_visible: bool,
    is_desktop: bool,
) -> WindowClosePolicy {
    if label.starts_with("subchar_window_") || label.starts_with("balloon_window_") {
        return WindowClosePolicy::GracefulClose { reason: "user" };
    }
    if label == "main" {
        if is_desktop && main_is_visible {
            return WindowClosePolicy::HideModal;
        }
        return WindowClosePolicy::GracefulClose {
            reason: if is_desktop { "system" } else { "user" },
        };
    }
    if matches!(label, "menu_window" | "submenu_window" | "inputbox_window") {
        return WindowClosePolicy::HideOnly;
    }
    WindowClosePolicy::AllowClose
}

/// オーケストレーター (`main`) へ終了イベント (`OnClose` / `OnCloseAll`) の実行を委譲する。
/// `main` が利用不可の場合、または 2 回目以降の要求で応答しない場合は安全に強制終了へフォールバックする。
pub fn request_graceful_close(app_handle: &tauri::AppHandle, action: &str, reason: &str) {
    if crate::commands::window::lifecycle::is_shutdown_executed() {
        return;
    }

    let request_count = CLOSE_REQUEST_COUNT.fetch_add(1, Ordering::SeqCst) + 1;
    let has_main = app_handle.get_webview_window("main").is_some();
    let emit_result = if has_main {
        app_handle.emit(
            "native-menu-action",
            serde_json::json!({
                "action": action,
                "payload": { "reason": reason }
            }),
        )
    } else {
        Err(tauri::Error::WindowNotFound)
    };

    if emit_result.is_err() {
        crate::commands::window::lifecycle::shutdown_application(app_handle);
        app_handle.exit(0);
        return;
    }

    if request_count >= 2 {
        let app = app_handle.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_millis(1500)).await;
            if !crate::commands::window::lifecycle::is_shutdown_executed() {
                crate::commands::window::lifecycle::shutdown_application(&app);
                app.exit(0);
            }
        });
    }
}

#[cfg(desktop)]
pub fn handle_menu_event(app_handle: &tauri::AppHandle, event: tauri::menu::MenuEvent) {
    let id = event.id().as_ref();
    if let Some(ghost_name) = id.strip_prefix("ghost:") {
        let _ = app_handle.emit(
            "native-menu-action",
            serde_json::json!({
                "action": "switch-to-ghost",
                "payload": ghost_name
            }),
        );
    } else if let Some(shell_name) = id.strip_prefix("shell:") {
        let _ = app_handle.emit(
            "native-menu-action",
            serde_json::json!({
                "action": "switch-to-shell",
                "payload": shell_name
            }),
        );
    } else if id == "open" || id == "open_menu" {
        let app_h = app_handle.clone();
        tauri::async_runtime::spawn(async move {
            let (x, y) = if let Ok(Some(monitor)) = app_h.primary_monitor() {
                let size = monitor.size();
                let pos = monitor.position();
                (
                    (pos.x + size.width as i32) as f64 - 280.0,
                    (pos.y + size.height as i32) as f64 - 620.0,
                )
            } else {
                (100.0, 100.0)
            };
            let _ = crate::commands::window::show_menu_window(
                app_h,
                crate::commands::window::menu_window::ShowMenuWindowParams::new(x, y, Some(0)),
            )
            .await;
        });
    } else if id == "close" || id == "exit" {
        request_graceful_close(app_handle, "close", "menu");
    } else if id == "close-all" || id == "exit-all" {
        request_graceful_close(app_handle, "close-all", "menu");
    } else if id.starts_with("balloon-") {
        let scope = crate::commands::window::menu_native::last_balloon_menu_scope();
        let _ = app_handle.emit(
            "native-menu-action",
            serde_json::json!({
                "action": id,
                "payload": { "scope": scope }
            }),
        );
    } else {
        let _ = app_handle.emit(
            "native-menu-action",
            serde_json::json!({
                "action": id
            }),
        );
    }
}

pub fn handle_run_event(app_handle: &tauri::AppHandle, event: &tauri::RunEvent) {
    match event {
        tauri::RunEvent::ExitRequested { code, api, .. } => {
            if code.is_none()
                && !crate::commands::window::lifecycle::is_shutdown_executed()
                && app_handle.get_webview_window("main").is_some()
            {
                api.prevent_exit();
                request_graceful_close(app_handle, "close", "system");
            }
        }
        tauri::RunEvent::Exit => {
            crate::commands::window::lifecycle::shutdown_application(app_handle);
        }
        _ => {}
    }
}

pub fn handle_window_event(window: &tauri::Window, event: &tauri::WindowEvent) {
    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
        let label = window.label();
        let main_is_visible = label == "main" && window.is_visible().unwrap_or(false);
        match classify_window_close_action(label, main_is_visible, cfg!(desktop)) {
            WindowClosePolicy::GracefulClose { reason } => {
                api.prevent_close();
                request_graceful_close(window.app_handle(), "close", reason);
            }
            WindowClosePolicy::HideModal => {
                api.prevent_close();
                let _ = window.app_handle().emit("modal-close-requested", ());
                #[cfg(desktop)]
                let _ = window.set_skip_taskbar(true);
                let _ = window.hide();
            }
            WindowClosePolicy::HideOnly => {
                api.prevent_close();
                let _ = window.hide();
            }
            WindowClosePolicy::AllowClose => {}
        }
        return;
    }

    if window.label() == "subchar_window_0"
        && let Ok(is_min) = window.is_minimized()
        && is_min
    {
        for (label, win) in window.app_handle().webview_windows() {
            if label != "subchar_window_0"
                && (label.starts_with("subchar_window_") || label.starts_with("balloon_window_"))
            {
                let _ = win.hide();
            }
        }
    }

    if let tauri::WindowEvent::Destroyed = event {
        crate::commands::window::click_through::remove_window_hit_mask(window.label());
    } else if let tauri::WindowEvent::Resized(_) = event
        && window.label().starts_with("subchar_window_")
    {
        crate::commands::window::taskbar_preview::invalidate_taskbar_preview(window.app_handle());
    }

    if let tauri::WindowEvent::Focused(false) = event {
        let label = window.label().to_string();
        if label == "menu_window" || label == "submenu_window" {
            let app = window.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || {
                std::thread::sleep(std::time::Duration::from_millis(200));
                let menu_focused = app
                    .get_webview_window("menu_window")
                    .map(|w| w.is_focused().unwrap_or(false))
                    .unwrap_or(false);
                let sub_focused = app
                    .get_webview_window("submenu_window")
                    .map(|w| w.is_focused().unwrap_or(false))
                    .unwrap_or(false);
                let sub_visible = app
                    .get_webview_window("submenu_window")
                    .map(|w| w.is_visible().unwrap_or(false))
                    .unwrap_or(false);

                let state = app.state::<crate::common::state::AppState>();
                let is_dialog_open = *state.is_dialog_open.lock();

                if !menu_focused && !sub_focused && !sub_visible && !is_dialog_open {
                    if let Some(m) = app.get_webview_window("menu_window")
                        && m.is_visible().unwrap_or(false)
                    {
                        let _ = m.hide();
                    }
                    if let Some(s) = app.get_webview_window("submenu_window")
                        && s.is_visible().unwrap_or(false)
                    {
                        let _ = s.hide();
                    }
                }
            });
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{WindowClosePolicy, classify_window_close_action};

    #[test]
    fn test_classify_window_close_action_character_and_balloon_trigger_on_close() {
        assert_eq!(
            classify_window_close_action("subchar_window_0", false, true),
            WindowClosePolicy::GracefulClose { reason: "user" }
        );
        assert_eq!(
            classify_window_close_action("subchar_window_1", false, true),
            WindowClosePolicy::GracefulClose { reason: "user" }
        );
        assert_eq!(
            classify_window_close_action("balloon_window_0", false, true),
            WindowClosePolicy::GracefulClose { reason: "user" }
        );
    }

    #[test]
    fn test_classify_window_close_action_main_and_auxiliary_windows() {
        assert_eq!(
            classify_window_close_action("main", true, true),
            WindowClosePolicy::HideModal
        );
        assert_eq!(
            classify_window_close_action("main", false, true),
            WindowClosePolicy::GracefulClose { reason: "system" }
        );
        assert_eq!(
            classify_window_close_action("main", true, false),
            WindowClosePolicy::GracefulClose { reason: "user" }
        );
        assert_eq!(
            classify_window_close_action("menu_window", false, true),
            WindowClosePolicy::HideOnly
        );
        assert_eq!(
            classify_window_close_action("submenu_window", false, true),
            WindowClosePolicy::HideOnly
        );
        assert_eq!(
            classify_window_close_action("inputbox_window", false, true),
            WindowClosePolicy::HideOnly
        );
        assert_eq!(
            classify_window_close_action("loading_banner", false, true),
            WindowClosePolicy::AllowClose
        );
    }
}
