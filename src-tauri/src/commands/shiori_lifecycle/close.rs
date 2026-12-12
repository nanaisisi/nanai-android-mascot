use crate::common::state::AppState;

/// 単一ゴーストを終了 (SSP準拠: そのゴーストのみ終了。残りが無ければプロセス終了)
#[tauri::command]
pub(crate) async fn close_ghost(
    state: tauri::State<'_, AppState>,
    ghost_id: Option<String>,
    app_handle: tauri::AppHandle,
) -> Result<(), String> {
    let target_id = ghost_id.unwrap_or_else(|| "main".to_string());
    println!("❌ Closing ghost instance: {}", target_id);

    let lock_timeout = std::time::Duration::from_millis(1500);
    if let Some(mut engines) = state.ghost_engines.try_lock_for(lock_timeout)
        && let Some(mut engine) = engines.remove(&target_id)
    {
        let _ = engine.unload();
    }
    if target_id == "main"
        && let Some(mut guard) = state.shiori_engine.try_lock_for(lock_timeout)
        && let Some(mut engine) = guard.take()
    {
        let _ = engine.unload();
    }

    let mut active = state.active_ghosts.lock();
    active.remove(&target_id);
    let remaining_count = active.len();
    drop(active);

    if remaining_count == 0 {
        #[cfg(not(target_os = "android"))]
        {
            let _ = crate::tray::reset_tray_to_default(&app_handle);
        }
        println!("🚪 すべてのゴーストが終了したためアプリケーションを終了します");
        crate::commands::window::lifecycle::shutdown_application(&app_handle);
        app_handle.exit(0);
    }

    Ok(())
}

/// 現在のゴーストのSHIORIをアンロード
#[tauri::command]
pub(crate) async fn unload_current_ghost(
    state: tauri::State<'_, AppState>,
    app_handle: tauri::AppHandle,
) -> Result<(), String> {
    let lock_timeout = std::time::Duration::from_millis(1500);
    if let Some(mut guard) = state.shiori_engine.try_lock_for(lock_timeout)
        && let Some(mut engine) = guard.take()
    {
        let _ = engine.unload();
    }
    if let Ok(mut cache) = nam_surface::GLOBAL_SURFACE_CACHE.lock() {
        cache.clear();
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = crate::tray::reset_tray_to_default(&app_handle);
    }
    Ok(())
}
