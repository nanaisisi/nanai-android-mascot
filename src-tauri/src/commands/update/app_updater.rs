//! アプリ本体アップデーター (tauri-plugin-updater) コマンド

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[cfg_attr(not(target_os = "android"), derive(specta::Type))]
pub struct AppUpdateInfo {
    pub available: bool,
    pub current_version: String,
    pub version: Option<String>,
    pub body: Option<String>,
    pub date: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AppUpdateProgressEvent {
    pub stage: String,
    pub downloaded: u64,
    pub content_length: Option<u64>,
}

/// アプリ本体の更新を確認する（デスクトップのみ対応）
#[tauri::command]
#[cfg_attr(not(target_os = "android"), specta::specta)]
pub async fn check_app_update(app: tauri::AppHandle) -> Result<AppUpdateInfo, String> {
    let current_version = app.package_info().version.to_string();

    #[cfg(not(target_os = "android"))]
    {
        use tauri_plugin_updater::UpdaterExt;

        let updater = app
            .updater()
            .map_err(|e| format!("アップデーターの初期化に失敗しました: {e}"))?;

        match updater.check().await {
            Ok(Some(update)) => Ok(AppUpdateInfo {
                available: true,
                current_version: update.current_version,
                version: Some(update.version),
                body: update.body,
                date: update.date.map(|d| d.to_string()),
            }),
            Ok(None) => Ok(AppUpdateInfo {
                available: false,
                current_version,
                version: None,
                body: None,
                date: None,
            }),
            Err(e) => Err(format!("更新の確認に失敗しました: {e}")),
        }
    }

    #[cfg(target_os = "android")]
    {
        Ok(AppUpdateInfo {
            available: false,
            current_version,
            version: None,
            body: None,
            date: None,
        })
    }
}

/// アプリ本体の更新をダウンロードしてインストールする
#[tauri::command]
#[cfg_attr(not(target_os = "android"), specta::specta)]
pub async fn download_and_install_app_update(app: tauri::AppHandle) -> Result<bool, String> {
    #[cfg(not(target_os = "android"))]
    {
        use std::sync::Arc;
        use std::sync::atomic::{AtomicU64, Ordering};
        use tauri::Emitter;
        use tauri_plugin_updater::UpdaterExt;

        let updater = app
            .updater()
            .map_err(|e| format!("アップデーターの初期化に失敗しました: {e}"))?;

        let Some(update) = updater
            .check()
            .await
            .map_err(|e| format!("更新の取得に失敗しました: {e}"))?
        else {
            return Ok(false);
        };

        let _ = app.emit(
            "app-updater-progress",
            AppUpdateProgressEvent {
                stage: "started".to_string(),
                downloaded: 0,
                content_length: None,
            },
        );

        let downloaded = Arc::new(AtomicU64::new(0));
        let downloaded_for_chunk = Arc::clone(&downloaded);
        let app_for_chunk = app.clone();
        let app_for_finish = app.clone();

        update
            .download_and_install(
                move |chunk_length, content_length| {
                    let total = downloaded_for_chunk
                        .fetch_add(chunk_length as u64, Ordering::Relaxed)
                        + chunk_length as u64;
                    let _ = app_for_chunk.emit(
                        "app-updater-progress",
                        AppUpdateProgressEvent {
                            stage: "downloading".to_string(),
                            downloaded: total,
                            content_length,
                        },
                    );
                },
                move || {
                    let _ = app_for_finish.emit(
                        "app-updater-progress",
                        AppUpdateProgressEvent {
                            stage: "installing".to_string(),
                            downloaded: downloaded.load(Ordering::Relaxed),
                            content_length: None,
                        },
                    );
                },
            )
            .await
            .map_err(|e| format!("更新のダウンロードまたは適用に失敗しました: {e}"))?;

        let _ = app.emit(
            "app-updater-progress",
            AppUpdateProgressEvent {
                stage: "finished".to_string(),
                downloaded: 0,
                content_length: None,
            },
        );

        Ok(true)
    }

    #[cfg(target_os = "android")]
    {
        let _ = app;
        Err("Android版ではアプリ内アップデーターはサポートされていません".to_string())
    }
}

/// アプリを再起動する（アップデート適用後などに使用）
#[tauri::command]
#[cfg_attr(not(target_os = "android"), specta::specta)]
pub fn restart_app(app: tauri::AppHandle) {
    app.restart();
}
