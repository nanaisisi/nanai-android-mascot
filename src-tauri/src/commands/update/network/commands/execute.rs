//! ゴーストネットワーク更新実行コマンド

use super::super::helpers::{
    ReportProgressParams, read_dir_homeurl, report_progress, resolve_target_ghost_name,
    resolve_update_balloon_dir, resolve_update_ghost_dir, resolve_update_headline_dir,
    resolve_update_plugin_dir, validate_update_path,
};
use super::check::{check_dir_update, check_ghost_update};
use crate::commands::update::dau::*;
use md5::{Digest, Md5};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

struct TempDirGuard(PathBuf);

impl TempDirGuard {
    fn create(prefix: &str) -> std::io::Result<Self> {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("{}_{}_{}", prefix, std::process::id(), nanos));
        fs::create_dir_all(&dir)?;
        Ok(Self(dir))
    }

    fn path(&self) -> &Path {
        &self.0
    }
}

impl Drop for TempDirGuard {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

enum AppliedOp {
    Created(PathBuf),
    Overwritten { target: PathBuf, backup: PathBuf },
    Deleted { target: PathBuf, backup: PathBuf },
}

fn rollback_applied_ops(ops: Vec<AppliedOp>) {
    for op in ops.into_iter().rev() {
        match op {
            AppliedOp::Created(target) => {
                let _ = fs::remove_file(target);
            }
            AppliedOp::Overwritten { target, backup } | AppliedOp::Deleted { target, backup } => {
                if let Some(parent) = target.parent() {
                    let _ = fs::create_dir_all(parent);
                }
                let _ = fs::copy(&backup, &target);
            }
        }
    }
}

fn build_update_file_url(homeurl: &str, rel_path: &str) -> String {
    let base = format!("{}/", homeurl.trim_end_matches('/'));
    let normalized_rel = rel_path.replace('\\', "/");
    let trimmed_rel = normalized_rel.trim_start_matches('/');
    if let Ok(mut parsed) = reqwest::Url::parse(&base) {
        if let Ok(mut segments) = parsed.path_segments_mut() {
            segments.pop_if_empty();
            for seg in trimmed_rel.split('/').filter(|s| !s.is_empty()) {
                segments.push(seg);
            }
        }
        return parsed.to_string();
    }
    format!("{}{}", base, trimmed_rel)
}

fn is_locked_file_error(err: &std::io::Error) -> bool {
    err.kind() == std::io::ErrorKind::PermissionDenied
        || matches!(err.raw_os_error(), Some(32) | Some(33))
}

fn write_update_file_with_unload_retry(
    local_path: &Path,
    bytes: &[u8],
    ghost_name: &str,
    state: Option<&crate::common::state::AppState>,
) -> std::io::Result<()> {
    match fs::write(local_path, bytes) {
        Ok(()) => Ok(()),
        Err(e) if is_locked_file_error(&e) => {
            if let Some(app_state) = state
                && app_state.current_ghost_name.lock().as_deref() == Some(ghost_name)
                && let Some(mut engine) = app_state.shiori_engine.lock().take()
            {
                let _ = engine.unload();
                return fs::write(local_path, bytes);
            }
            Err(e)
        }
        Err(e) => Err(e),
    }
}

async fn execute_dir_update(
    app_handle: &tauri::AppHandle,
    target_dir: &Path,
    check_result: UpdateCheckResult,
    state: Option<&crate::common::state::AppState>,
) -> Result<UpdateExecutionResult, String> {
    if !check_result.has_update() {
        return Ok(UpdateExecutionResult::new(
            true,
            "none".to_string(),
            Vec::new(),
            check_result.ghost_name().to_string(),
        ));
    }

    let client = reqwest::Client::builder()
        .user_agent("NanaiAndroidMascot/1.0 (SSP Compatible)")
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;

    let staging_guard = TempDirGuard::create("nam_update_stage")
        .map_err(|e| format!("一時ステージング領域の作成に失敗しました: {e}"))?;
    let backup_guard = TempDirGuard::create("nam_update_backup")
        .map_err(|e| format!("バックアップ領域の作成に失敗しました: {e}"))?;

    let entries = check_result.update_files();
    let total_files = entries.len();

    // Stage 1: 全ファイルを一時領域へダウンロード＆MD5検証（既存ファイルは未変更のまま）
    for (idx, entry) in entries.iter().enumerate() {
        validate_update_path(entry.path())?;
        if entry.is_delete() || entry.is_delete_flag() {
            continue;
        }

        let current_num = idx + 1;
        let file_url = build_update_file_url(check_result.homeurl(), entry.path());
        println!("⬇️ Downloading update file: {}", file_url);
        report_progress(
            app_handle,
            ReportProgressParams::new("download-begin", entry.path(), None)
                .with_counts(current_num, total_files),
        );

        let resp = match client.get(&file_url).send().await {
            Ok(r) => {
                if !r.status().is_success() {
                    let status = r.status().as_u16().to_string();
                    report_progress(
                        app_handle,
                        ReportProgressParams::new("download-failed", entry.path(), Some(&status))
                            .with_counts(current_num, total_files),
                    );
                    return Ok(UpdateExecutionResult::new(
                        false,
                        status,
                        Vec::new(),
                        check_result.ghost_name().to_string(),
                    ));
                }
                r
            }
            Err(e) => {
                let reason = if e.is_timeout() { "timeout" } else { "404" };
                report_progress(
                    app_handle,
                    ReportProgressParams::new("download-failed", entry.path(), Some(reason))
                        .with_counts(current_num, total_files),
                );
                return Ok(UpdateExecutionResult::new(
                    false,
                    reason.to_string(),
                    Vec::new(),
                    check_result.ghost_name().to_string(),
                ));
            }
        };

        let bytes = resp.bytes().await.map_err(|e| e.to_string())?;

        if !entry.md5().is_empty() {
            report_progress(
                app_handle,
                ReportProgressParams::new("md5-begin", entry.path(), None)
                    .with_counts(current_num, total_files),
            );
            let mut hasher = Md5::new();
            hasher.update(&bytes);
            let downloaded_md5: String = hasher
                .finalize()
                .iter()
                .map(|b| format!("{:02x}", b))
                .collect();
            if downloaded_md5 != entry.md5() {
                println!(
                    "❌ MD5 mismatch for {}: expected {}, got {}",
                    entry.path(),
                    entry.md5(),
                    downloaded_md5
                );
                report_progress(
                    app_handle,
                    ReportProgressParams::new("md5-failed", entry.path(), Some("md5 miss"))
                        .with_counts(current_num, total_files),
                );
                return Ok(UpdateExecutionResult::new(
                    false,
                    "md5 miss".to_string(),
                    Vec::new(),
                    check_result.ghost_name().to_string(),
                ));
            }
            report_progress(
                app_handle,
                ReportProgressParams::new("md5-complete", entry.path(), None)
                    .with_counts(current_num, total_files),
            );
        }

        let staged_path = staging_guard.path().join(entry.path());
        if let Some(parent) = staged_path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        fs::write(&staged_path, &bytes).map_err(|e| e.to_string())?;
    }

    // Stage 2: バックアップを取りつつ一括反映（失敗時はロールバック）
    let mut applied_ops: Vec<AppliedOp> = Vec::new();
    let mut updated_files = Vec::new();

    for (idx, entry) in entries.iter().enumerate() {
        let current_num = idx + 1;
        let local_path = target_dir.join(entry.path());
        let backup_path = backup_guard.path().join(entry.path());

        if entry.is_delete() || entry.is_delete_flag() {
            if local_path.exists() {
                if let Some(parent) = backup_path.parent() {
                    let _ = fs::create_dir_all(parent);
                }
                if let Err(e) =
                    fs::copy(&local_path, &backup_path).and_then(|_| fs::remove_file(&local_path))
                {
                    println!("❌ File delete error: {}", e);
                    rollback_applied_ops(applied_ops);
                    report_progress(
                        app_handle,
                        ReportProgressParams::new("fileio-failed", entry.path(), None)
                            .with_counts(current_num, total_files),
                    );
                    return Ok(UpdateExecutionResult::new(
                        false,
                        "fileio".to_string(),
                        Vec::new(),
                        check_result.ghost_name().to_string(),
                    ));
                }
                applied_ops.push(AppliedOp::Deleted {
                    target: local_path,
                    backup: backup_path,
                });
                updated_files.push(entry.path().to_string());
            }
            continue;
        }

        let staged_path = staging_guard.path().join(entry.path());
        let bytes = match fs::read(&staged_path) {
            Ok(b) => b,
            Err(e) => {
                println!("❌ Staged file read error: {}", e);
                rollback_applied_ops(applied_ops);
                report_progress(
                    app_handle,
                    ReportProgressParams::new("fileio-failed", entry.path(), None)
                        .with_counts(current_num, total_files),
                );
                return Ok(UpdateExecutionResult::new(
                    false,
                    "fileio".to_string(),
                    Vec::new(),
                    check_result.ghost_name().to_string(),
                ));
            }
        };

        let existed = local_path.exists();
        if existed {
            if let Some(parent) = backup_path.parent() {
                let _ = fs::create_dir_all(parent);
            }
            if let Err(e) = fs::copy(&local_path, &backup_path) {
                println!("❌ Backup copy error: {}", e);
                rollback_applied_ops(applied_ops);
                report_progress(
                    app_handle,
                    ReportProgressParams::new("fileio-failed", entry.path(), None)
                        .with_counts(current_num, total_files),
                );
                return Ok(UpdateExecutionResult::new(
                    false,
                    "fileio".to_string(),
                    Vec::new(),
                    check_result.ghost_name().to_string(),
                ));
            }
        }

        if let Some(parent) = local_path.parent() {
            let _ = fs::create_dir_all(parent);
        }

        if let Err(e) = write_update_file_with_unload_retry(
            &local_path,
            &bytes,
            check_result.ghost_name(),
            state,
        ) {
            println!("❌ File write error: {}", e);
            rollback_applied_ops(applied_ops);
            report_progress(
                app_handle,
                ReportProgressParams::new("fileio-failed", entry.path(), None)
                    .with_counts(current_num, total_files),
            );
            return Ok(UpdateExecutionResult::new(
                false,
                "fileio".to_string(),
                Vec::new(),
                check_result.ghost_name().to_string(),
            ));
        }

        if existed {
            applied_ops.push(AppliedOp::Overwritten {
                target: local_path,
                backup: backup_path,
            });
        } else {
            applied_ops.push(AppliedOp::Created(local_path));
        }

        report_progress(
            app_handle,
            ReportProgressParams::new("saved", entry.path(), None)
                .with_counts(current_num, total_files),
        );
        updated_files.push(entry.path().to_string());
    }

    // 更新後に delete.txt / delete1.txt が存在する場合、旧ファイルのクリーンアップ処理を実行
    crate::commands::install::archive::process_delete_txt(target_dir);
    nam_vfs::invalidate_vfs_cache(target_dir);

    Ok(UpdateExecutionResult::new(
        true,
        "changed".to_string(),
        updated_files,
        check_result.ghost_name().to_string(),
    ))
}

/// ゴーストのネットワーク更新を実行
#[tauri::command]
pub async fn execute_ghost_update(
    state: tauri::State<'_, crate::common::state::AppState>,
    app_handle: tauri::AppHandle,
    ghost_name: Option<String>,
    ghost_path: Option<String>,
    check_result: Option<UpdateCheckResult>,
) -> Result<UpdateExecutionResult, String> {
    let check_result = match check_result {
        Some(res) => res,
        None => {
            check_ghost_update(
                state.clone(),
                app_handle.clone(),
                ghost_name.clone(),
                ghost_path.clone(),
            )
            .await?
        }
    };

    let ghost_dir = resolve_update_ghost_dir(
        check_result.ghost_name(),
        ghost_path.as_deref(),
        &app_handle,
    );

    execute_dir_update(&app_handle, &ghost_dir, check_result, Some(&state)).await
}

/// 追加シェルのネットワーク更新を実行
#[tauri::command]
pub async fn update_shell(
    state: tauri::State<'_, crate::common::state::AppState>,
    app_handle: tauri::AppHandle,
    shell_name: String,
    ghost_name: Option<String>,
    ghost_path: Option<String>,
    check_result: Option<UpdateCheckResult>,
) -> Result<UpdateExecutionResult, String> {
    let target_ghost = resolve_target_ghost_name(&state, ghost_name)?;

    let ghost_dir = resolve_update_ghost_dir(&target_ghost, ghost_path.as_deref(), &app_handle);
    let shell_dir = ghost_dir.join("shell").join(&shell_name);
    let check_result = match check_result {
        Some(res) => res,
        None => {
            let homeurl = read_dir_homeurl(&shell_dir);
            let missing_msg = format!("シェル「{}」に homeurl が設定されていません", shell_name);
            check_dir_update(&shell_dir, &shell_name, homeurl, missing_msg).await?
        }
    };
    execute_dir_update(&app_handle, &shell_dir, check_result, None).await
}

/// バルーンのネットワーク更新を実行
#[tauri::command]
pub async fn update_balloon(
    app_handle: tauri::AppHandle,
    balloon_name: Option<String>,
    balloon_path: Option<String>,
    check_result: Option<UpdateCheckResult>,
) -> Result<UpdateExecutionResult, String> {
    let target_name = balloon_name
        .as_deref()
        .map(str::trim)
        .filter(|n| !n.is_empty())
        .unwrap_or("default")
        .to_string();

    let balloon_dir = resolve_update_balloon_dir(
        balloon_name.as_deref(),
        balloon_path.as_deref(),
        &app_handle,
    );
    let check_result = match check_result {
        Some(res) => res,
        None => {
            let homeurl = read_dir_homeurl(&balloon_dir);
            let missing_msg = format!("バルーン「{}」に homeurl が設定されていません", target_name);
            check_dir_update(&balloon_dir, &target_name, homeurl, missing_msg).await?
        }
    };
    let res = execute_dir_update(&app_handle, &balloon_dir, check_result, None).await;
    if res.is_ok() {
        crate::commands::shell::balloon::invalidate_balloon_cache();
    }
    res
}

async fn update_named_dir(
    app_handle: &tauri::AppHandle,
    target_dir: &Path,
    target_name: &str,
    missing_msg: String,
    check_result: Option<UpdateCheckResult>,
) -> Result<UpdateExecutionResult, String> {
    let check_result = match check_result {
        Some(res) => res,
        None => {
            let homeurl = read_dir_homeurl(target_dir);
            check_dir_update(target_dir, target_name, homeurl, missing_msg).await?
        }
    };
    execute_dir_update(app_handle, target_dir, check_result, None).await
}

/// プラグインのネットワーク更新を実行
#[tauri::command]
pub async fn update_plugin(
    app_handle: tauri::AppHandle,
    plugin_name: String,
    plugin_path: Option<String>,
    check_result: Option<UpdateCheckResult>,
) -> Result<UpdateExecutionResult, String> {
    let target_name = plugin_name.trim().to_string();
    let plugin_dir = resolve_update_plugin_dir(&target_name, plugin_path.as_deref(), &app_handle);
    let missing_msg = format!(
        "プラグイン「{}」に homeurl が設定されていません",
        target_name
    );
    update_named_dir(
        &app_handle,
        &plugin_dir,
        &target_name,
        missing_msg,
        check_result,
    )
    .await
}

/// ヘッドラインのネットワーク更新を実行
#[tauri::command]
pub async fn update_headline(
    app_handle: tauri::AppHandle,
    headline_name: String,
    headline_path: Option<String>,
    check_result: Option<UpdateCheckResult>,
) -> Result<UpdateExecutionResult, String> {
    let target_name = headline_name.trim().to_string();
    let headline_dir =
        resolve_update_headline_dir(&target_name, headline_path.as_deref(), &app_handle);
    let missing_msg = format!(
        "ヘッドライン「{}」に homeurl が設定されていません",
        target_name
    );
    update_named_dir(
        &app_handle,
        &headline_dir,
        &target_name,
        missing_msg,
        check_result,
    )
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn make_temp_dir(prefix: &str) -> std::path::PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("{}_{}", prefix, nanos));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn read_dir_homeurl_returns_none_when_descript_missing() {
        let dir = make_temp_dir("update_no_descript");
        assert_eq!(read_dir_homeurl(&dir), None);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn read_dir_homeurl_appends_trailing_slash() {
        let dir = make_temp_dir("update_with_descript");
        fs::write(
            dir.join("descript.txt"),
            "charset,UTF-8\nhomeurl,https://example.com/plugin\n",
        )
        .unwrap();
        assert_eq!(
            read_dir_homeurl(&dir),
            Some("https://example.com/plugin/".to_string())
        );
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn check_dir_update_reports_missing_homeurl() {
        let dir = make_temp_dir("update_missing_homeurl");
        let rt = tokio::runtime::Runtime::new().unwrap();
        let result = rt
            .block_on(check_dir_update(
                &dir,
                "my_plugin",
                None,
                "プラグイン「my_plugin」に homeurl が設定されていません".to_string(),
            ))
            .unwrap();
        assert!(!result.has_update());
        assert_eq!(result.homeurl(), "");
        assert_eq!(result.ghost_name(), "my_plugin");
        assert!(result.update_files().is_empty());
        assert_eq!(result.total_count(), 0);
        assert!(result.message().contains("my_plugin"));
        assert!(result.message().contains("homeurl"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn build_update_file_url_normalizes_slashes_and_encodes_spaces() {
        assert_eq!(
            build_update_file_url("https://example.com/ghost", "ghost\\master\\my dic.txt"),
            "https://example.com/ghost/ghost/master/my%20dic.txt"
        );
        assert_eq!(
            build_update_file_url("https://example.com/ghost/", "/ghost/master/a.txt"),
            "https://example.com/ghost/ghost/master/a.txt"
        );
    }
}
