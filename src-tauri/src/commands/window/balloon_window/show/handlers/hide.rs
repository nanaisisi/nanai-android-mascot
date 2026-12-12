use super::params::HideBalloonWindowParams;
#[cfg(any(desktop, target_os = "android"))]
use super::params::resolve_hide_balloon_scope;

#[allow(non_snake_case)]
#[cfg_attr(not(any(desktop, target_os = "android")), allow(unused_variables))]
pub async fn execute_hide_balloon_window(
    app_handle: tauri::AppHandle,
    params: Option<HideBalloonWindowParams>,
    scope_id: Option<i32>,
    scopeId: Option<i32>,
    scope_id_legacy: Option<i32>,
) -> Result<(), String> {
    #[cfg(desktop)]
    {
        let target_scope = resolve_hide_balloon_scope(params, scope_id, scopeId, scope_id_legacy);
        use tauri::Manager;
        let label = format!("balloon_window_{}", target_scope);
        if let Some(balloon_win) = app_handle.get_webview_window(&label) {
            let _ = balloon_win.set_ignore_cursor_events(false);
            if balloon_win.is_visible().unwrap_or(true) {
                let _ = balloon_win.hide();
            }
        }
    }
    #[cfg(target_os = "android")]
    {
        use tauri_plugin_android_overlay::AndroidOverlayExt;
        let target_scope = resolve_hide_balloon_scope(params, scope_id, scopeId, scope_id_legacy);
        let _ = app_handle.android_overlay().hide_balloon(target_scope);
    }
    Ok(())
}
