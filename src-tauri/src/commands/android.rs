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
    if let Ok(mut cache) = nanai_surface::GLOBAL_SURFACE_CACHE.lock() {
        cache.clear();
    }
    nanai_vfs::clear_vfs_cache();
    Ok(level)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_trim_memory_command() {
        if let Ok(mut cache) = nanai_surface::GLOBAL_SURFACE_CACHE.lock() {
            cache.insert("trim_test", nanai_surface::SurfaceFrameBuffer::new(4, 4));
            assert!(!cache.is_empty());
        }
        let trim = trim_memory_command(80).await.unwrap();
        assert_eq!(trim, 80);
        if let Ok(cache) = nanai_surface::GLOBAL_SURFACE_CACHE.lock() {
            assert!(cache.is_empty());
        }
    }
}
