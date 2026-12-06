#![allow(dead_code)]

use tauri_plugin_android_overlay::AndroidOverlayExt;

/// Androidオーバーレイ権限状態取得コマンド
#[tauri::command]
#[specta::specta]
pub async fn get_overlay_permission_state(app_handle: tauri::AppHandle) -> Result<bool, String> {
    app_handle
        .android_overlay()
        .get_overlay_permission_state()
        .map_err(|e| e.to_string())
}

/// Androidオーバーレイ権限リクエスト・案内コマンド
#[tauri::command]
#[specta::specta]
pub async fn request_overlay_permission(app_handle: tauri::AppHandle) -> Result<String, String> {
    app_handle
        .android_overlay()
        .request_overlay_permission()
        .map_err(|e| e.to_string())
}

/// Androidフォアグラウンドサービス通知チャネル設定コマンド
#[tauri::command]
#[specta::specta]
pub async fn setup_foreground_service(
    app_handle: tauri::AppHandle,
    enabled: bool,
) -> Result<String, String> {
    app_handle
        .android_overlay()
        .setup_foreground_service(enabled)
        .map_err(|e| e.to_string())
}

/// Androidオーバーレイ透明度設定コマンド (0.0 〜 1.0)
#[tauri::command]
#[specta::specta]
pub async fn set_overlay_transparency(
    app_handle: tauri::AppHandle,
    alpha: f64,
) -> Result<f64, String> {
    app_handle
        .android_overlay()
        .set_overlay_transparency(alpha)
        .map_err(|e| e.to_string())
}

/// Androidクリックスルー（背面タッチ透過）切り替えコマンド
#[tauri::command]
#[specta::specta]
pub async fn set_click_through(
    app_handle: tauri::AppHandle,
    enabled: bool,
) -> Result<bool, String> {
    app_handle
        .android_overlay()
        .set_click_through(enabled)
        .map_err(|e| e.to_string())
}

/// Android統合オーバーレイウインドウのサイズ変更コマンド (全キャラ単一ウインドウ表示用)
#[tauri::command]
#[specta::specta]
pub async fn resize_overlay_window(
    app_handle: tauri::AppHandle,
    width: u32,
    height: u32,
) -> Result<(u32, u32), String> {
    app_handle
        .android_overlay()
        .resize_overlay_window(width, height)
        .map_err(|e| e.to_string())
}

/// Android低メモリ通知 (onTrimMemory) 処理コマンド
#[tauri::command]
#[specta::specta]
pub async fn trim_memory_command(level: u32) -> Result<u32, String> {
    if let Ok(mut cache) = nam_surface::GLOBAL_SURFACE_CACHE.lock() {
        cache.clear();
    }
    nam_vfs::clear_vfs_cache();
    Ok(level)
}

/// Android常駐通知・アプリ内メニューボタン向けトレイ画像再利用更新コマンド (#295)
#[tauri::command]
pub async fn update_android_notification_tray_icon(
    app_handle: tauri::AppHandle,
    tray_icon_uri: Option<String>,
    ghost_name: Option<String>,
    in_app_menu_button_source: Option<String>,
) -> Result<(), String> {
    let source = in_app_menu_button_source.unwrap_or_else(|| {
        if tray_icon_uri.is_some() {
            "ghost_tray".to_string()
        } else {
            "app_default_tray".to_string()
        }
    });
    app_handle
        .android_overlay()
        .update_notification_tray_icon(
            tauri_plugin_android_overlay::UpdateNotificationTrayIconRequest {
                tray_icon_uri,
                ghost_name,
                in_app_menu_button_source: source,
            },
        )
        .map_err(|e| e.to_string())
}

/// Androidインアプリ表示⇔オーバーレイ表示の連続性スナップショット同期コマンド (#319)
#[tauri::command]
pub async fn sync_android_display_continuity(
    app_handle: tauri::AppHandle,
    mode: String,
    snapshot_json: String,
) -> Result<(), String> {
    app_handle
        .android_overlay()
        .sync_display_continuity(
            tauri_plugin_android_overlay::DisplayContinuitySnapshotRequest {
                mode,
                snapshot_json,
            },
        )
        .map_err(|e| e.to_string())
}

/// Androidバックグラウンド／オーバーレイ音声ポリシー設定コマンド (#324)
#[tauri::command]
pub async fn set_android_background_audio_policy(
    app_handle: tauri::AppHandle,
    allow_background_audio: bool,
    audio_focus_state: Option<String>,
    foreground_service_active: Option<bool>,
) -> Result<(), String> {
    app_handle
        .android_overlay()
        .set_background_audio_policy(tauri_plugin_android_overlay::BackgroundAudioPolicyRequest {
            allow_background_audio,
            audio_focus_state: audio_focus_state.unwrap_or_else(|| "gain".to_string()),
            foreground_service_active: foreground_service_active.unwrap_or(false),
        })
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_trim_memory_command() {
        if let Ok(mut cache) = nam_surface::GLOBAL_SURFACE_CACHE.lock() {
            cache.insert("trim_test", nam_surface::SurfaceFrameBuffer::new(4, 4));
            assert!(!cache.is_empty());
        }
        let trim = trim_memory_command(80).await.unwrap();
        assert_eq!(trim, 80);
        if let Ok(cache) = nam_surface::GLOBAL_SURFACE_CACHE.lock() {
            assert!(cache.is_empty());
        }
    }
}
