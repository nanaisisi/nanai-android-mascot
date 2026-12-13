#![allow(unused_imports)]
use crate::common::paths::resolve_asset_path;
use nam_vfs::{open_shift_jis_file, resolve_vfs_path};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
#[cfg(desktop)]
use tauri::menu::{MenuBuilder, SubmenuBuilder};
use tauri::{Emitter, Manager};
// 設定読み込みコマンド（config.local.toml優先、フォールバックconfig.initial.toml）
#[tauri::command]
pub fn get_app_config(
    app_handle: tauri::AppHandle<tauri::Wry>,
) -> Result<serde_json::Value, String> {
    use std::fs;

    let initial_path = resolve_asset_path("config.initial.toml", &app_handle)
        .unwrap_or_else(|_| PathBuf::from("config.initial.toml"));
    let local_path = resolve_asset_path("config.local.toml", &app_handle)
        .unwrap_or_else(|_| PathBuf::from("config.local.toml"));

    // config.initial.toml のパース
    let mut config_value: toml::Value = if initial_path.exists() {
        let content = fs::read_to_string(&initial_path)
            .map_err(|e| format!("Failed to read initial config: {}", e))?;
        toml::from_str(&content).unwrap_or(toml::Value::Table(toml::map::Map::new()))
    } else {
        toml::Value::Table(toml::map::Map::new())
    };

    // config.local.toml が存在しない場合は初期設定から自動複製生成
    if !local_path.exists()
        && initial_path.exists()
        && let Ok(content) = fs::read_to_string(&initial_path)
    {
        let _ = fs::write(&local_path, content);
        println!("📄 Initialized config.local.toml from config.initial.toml");
    }

    // config.local.toml の読み込みとマージ
    if local_path.exists()
        && let Ok(local_str) = fs::read_to_string(&local_path)
        && let Ok(toml::Value::Table(local_map)) = toml::from_str::<toml::Value>(&local_str)
        && let toml::Value::Table(ref mut base_map) = config_value
    {
        for (k, v) in local_map {
            match (base_map.get_mut(&k), v) {
                (Some(toml::Value::Table(target_sub)), toml::Value::Table(source_sub)) => {
                    for (sub_k, sub_v) in source_sub {
                        target_sub.insert(sub_k, sub_v);
                    }
                }
                (_, other) => {
                    base_map.insert(k, other);
                }
            }
        }
    }

    // toml::Value -> serde_json::Value へ変換
    let json_val = serde_json::to_value(config_value)
        .map_err(|e| format!("Failed to convert TOML config to JSON: {}", e))?;

    Ok(json_val)
}

// ゴースト読み込み順序・前回ゴーストを config.local.toml に記録
#[tauri::command]
pub fn record_ghost_loaded(
    ghost_name: String,
    app_handle: tauri::AppHandle<tauri::Wry>,
) -> Result<(), String> {
    use std::fs;

    let initial_path = resolve_asset_path("config.initial.toml", &app_handle)
        .unwrap_or_else(|_| PathBuf::from("config.initial.toml"));
    let local_path = resolve_asset_path("config.local.toml", &app_handle)
        .unwrap_or_else(|_| PathBuf::from("config.local.toml"));

    // ファイルが存在しなければ初期ファイルから作成
    if !local_path.exists()
        && initial_path.exists()
        && let Ok(content) = fs::read_to_string(&initial_path)
    {
        let _ = fs::write(&local_path, content);
    }

    let content = if local_path.exists() {
        fs::read_to_string(&local_path).unwrap_or_default()
    } else {
        String::new()
    };

    let mut toml_val: toml::Value =
        toml::from_str(&content).unwrap_or_else(|_| toml::Value::Table(toml::map::Map::new()));

    if let toml::Value::Table(ref mut root) = toml_val {
        let state_val = root
            .entry("state".to_string())
            .or_insert_with(|| toml::Value::Table(toml::map::Map::new()));

        if let toml::Value::Table(state_table) = state_val {
            // last_ghost を更新
            state_table.insert(
                "last_ghost".to_string(),
                toml::Value::String(ghost_name.clone()),
            );

            // last_ghosts のリストを更新（先頭に追加し重複排除）
            let mut list: Vec<String> =
                if let Some(toml::Value::Array(arr)) = state_table.get("last_ghosts") {
                    arr.iter()
                        .filter_map(|v| v.as_str().map(|s| s.to_string()))
                        .collect()
                } else {
                    Vec::new()
                };

            list.retain(|name| name != &ghost_name);
            list.insert(0, ghost_name);
            list.truncate(20); // 直近20件

            let toml_arr = list.into_iter().map(toml::Value::String).collect();
            state_table.insert("last_ghosts".to_string(), toml::Value::Array(toml_arr));
        }
    }

    if let Ok(serialized) = toml::to_string_pretty(&toml_val)
        && let Err(e) = fs::write(&local_path, serialized)
    {
        eprintln!("⚠️ Failed to save config.local.toml (non-fatal): {}", e);
    }

    if let Ok(data_root) = crate::common::paths::resolve_user_data_root(&app_handle) {
        use crate::common::config_profiles::profiles::{
            load_or_init_profile, profile_dir_for, read_active_slot_name, save_profile_to_dir,
        };
        let slot = read_active_slot_name(&data_root);
        if let Ok((mut profile, _)) = load_or_init_profile(&data_root, &slot) {
            if let Some(root) = toml_val.as_table()
                && let Some(toml::Value::Table(state_tbl)) = root.get("state")
            {
                if let Some(last) = state_tbl.get("last_ghost").and_then(|v| v.as_str()) {
                    profile
                        .state
                        .insert("last_ghost".to_string(), serde_json::json!(last));
                }
                if let Some(list) = state_tbl.get("last_ghosts").and_then(|v| v.as_array()) {
                    let arr: Vec<String> = list
                        .iter()
                        .filter_map(|v| v.as_str().map(|s| s.to_string()))
                        .collect();
                    profile
                        .state
                        .insert("last_ghosts".to_string(), serde_json::json!(arr));
                }
            }
            let _ = save_profile_to_dir(&profile_dir_for(&data_root, &slot), &profile, false);
        }
    }

    if let Ok(data_root) = crate::common::paths::resolve_user_data_root(&app_handle) {
        use crate::common::config_profiles::profiles::{
            load_or_init_profile, profile_dir_for, read_active_slot_name, save_profile_to_dir,
        };
        let slot = read_active_slot_name(&data_root);
        if let Ok((mut profile, _)) = load_or_init_profile(&data_root, &slot) {
            if let Some(root) = toml_val.as_table()
                && let Some(toml::Value::Table(state_tbl)) = root.get("state")
            {
                if let Some(last) = state_tbl.get("last_ghost").and_then(|v| v.as_str()) {
                    profile
                        .state
                        .insert("last_ghost".to_string(), serde_json::json!(last));
                }
                if let Some(list) = state_tbl.get("last_ghosts").and_then(|v| v.as_array()) {
                    let arr: Vec<String> = list
                        .iter()
                        .filter_map(|v| v.as_str().map(|s| s.to_string()))
                        .collect();
                    profile
                        .state
                        .insert("last_ghosts".to_string(), serde_json::json!(arr));
                }
            }
            let _ = save_profile_to_dir(&profile_dir_for(&data_root, &slot), &profile, false);
        }
    }

    Ok(())
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct UserDataRootInfo {
    pub current_root: String,
    pub default_root: String,
    pub custom_root: Option<String>,
    pub is_portable: bool,
}

fn build_user_data_root_info(app_handle: &tauri::AppHandle) -> Result<UserDataRootInfo, String> {
    use crate::common::paths::{
        clean_verbatim_path, detect_portable_root, read_custom_user_data_root,
        resolve_default_user_data_root, resolve_user_data_root,
    };

    let current = resolve_user_data_root(app_handle)?;
    let default_dir = resolve_default_user_data_root(app_handle)?;
    let custom = read_custom_user_data_root(app_handle);

    Ok(UserDataRootInfo {
        current_root: clean_verbatim_path(&current.to_string_lossy()),
        default_root: clean_verbatim_path(&default_dir.to_string_lossy()),
        custom_root: custom.map(|p| clean_verbatim_path(&p.to_string_lossy())),
        is_portable: detect_portable_root().is_some(),
    })
}

/// 現在のユーザーデータルート (`UserDataRoot`) 情報を取得する
#[tauri::command]
pub fn get_user_data_root(app_handle: tauri::AppHandle) -> Result<UserDataRootInfo, String> {
    build_user_data_root_info(&app_handle)
}

const USER_DATA_MIGRATION_ENTRIES: &[&str] = &[
    "ghost",
    "balloon",
    "plugin",
    "headline",
    "userData",
    "schedules.json",
    "config.local.toml",
    "profiles",
    "active_profile.txt",
];

fn validate_migration_roots(src_root: &Path, dst_root: &Path) -> Result<(), String> {
    if (dst_root.starts_with(src_root) || src_root.starts_with(dst_root)) && dst_root != src_root {
        return Err(
            "移行元と移行先が親子関係にあるため移動できません。別のフォルダを指定してください。"
                .to_string(),
        );
    }
    Ok(())
}

fn migrate_user_data_entries(src_root: &Path, dst_root: &Path) -> Result<Vec<String>, String> {
    use crate::common::paths::move_path_cross_drive;

    if src_root == dst_root {
        return Ok(Vec::new());
    }
    validate_migration_roots(src_root, dst_root)?;

    let mut newly_moved: Vec<(std::path::PathBuf, std::path::PathBuf)> = Vec::new();
    let mut migrated_names: Vec<String> = Vec::new();
    for &name in USER_DATA_MIGRATION_ENTRIES {
        let src = src_root.join(name);
        let dst = dst_root.join(name);
        if src.exists() {
            let dst_existed = dst.exists();
            if let Err(err) = move_path_cross_drive(&src, &dst) {
                for (prev_src, prev_dst) in newly_moved.into_iter().rev() {
                    let _ = move_path_cross_drive(&prev_dst, &prev_src);
                }
                return Err(err);
            }
            if !dst_existed {
                newly_moved.push((src, dst));
            }
            migrated_names.push(name.to_string());
        }
    }
    Ok(migrated_names)
}

/// カスタムユーザーデータルート (`UserDataRoot`) を設定・解除する（必要に応じて既存データを移行）
#[tauri::command]
pub async fn set_user_data_root(
    app_handle: tauri::AppHandle,
    custom_path: Option<String>,
    migrate_existing: Option<bool>,
) -> Result<UserDataRootInfo, String> {
    use crate::common::paths::{
        parse_user_supplied_path, read_custom_user_data_root, resolve_user_data_root,
        write_custom_user_data_root,
    };

    let prev_custom = read_custom_user_data_root(&app_handle);
    let old_root = resolve_user_data_root(&app_handle)?;
    let next_path = match custom_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(raw) => Some(parse_user_supplied_path(raw)?),
        None => None,
    };

    if migrate_existing.unwrap_or(false)
        && let Some(ref target) = next_path
    {
        validate_migration_roots(&old_root, target)?;
    }

    write_custom_user_data_root(&app_handle, next_path.as_deref())?;
    let new_root = resolve_user_data_root(&app_handle)?;

    if migrate_existing.unwrap_or(false)
        && old_root != new_root
        && let Err(err) = migrate_user_data_entries(&old_root, &new_root)
    {
        let _ = write_custom_user_data_root(&app_handle, prev_custom.as_deref());
        return Err(err);
    }

    build_user_data_root_info(&app_handle)
}

/// 指定したフォルダから現在の `UserDataRoot` へ既存データを移行する
#[tauri::command]
pub async fn migrate_user_data_from(
    app_handle: tauri::AppHandle,
    source_path: String,
) -> Result<Vec<String>, String> {
    use crate::common::paths::{parse_user_supplied_path, resolve_user_data_root};

    let src_root = parse_user_supplied_path(&source_path)?;
    if !src_root.is_dir() {
        return Err(format!(
            "移行元フォルダが見つかりません: {}",
            src_root.display()
        ));
    }
    let dst_root = resolve_user_data_root(&app_handle)?;
    if src_root == dst_root {
        return Err("移行元と現在の保存フォルダが同じです。".to_string());
    }
    migrate_user_data_entries(&src_root, &dst_root)
}

/// 追加スキャン対象フォルダ一覧を取得する
#[tauri::command]
pub fn get_extra_data_roots(app_handle: tauri::AppHandle) -> Vec<String> {
    crate::common::paths::read_extra_data_roots(&app_handle)
        .into_iter()
        .map(|p| crate::common::paths::clean_verbatim_path(&p.to_string_lossy()))
        .collect()
}

/// 追加スキャン対象フォルダ一覧を保存する
#[tauri::command]
pub fn set_extra_data_roots(
    app_handle: tauri::AppHandle,
    paths: Vec<String>,
) -> Result<Vec<String>, String> {
    use crate::common::paths::{
        clean_verbatim_path, parse_user_supplied_path, read_extra_data_roots,
        write_extra_data_roots,
    };

    let mut parsed = Vec::new();
    for raw in paths {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            continue;
        }
        let path = parse_user_supplied_path(trimmed)?;
        if !path.is_dir() {
            return Err(format!("フォルダが見つかりません: {}", path.display()));
        }
        if !parsed.contains(&path) {
            parsed.push(path);
        }
    }

    write_extra_data_roots(&app_handle, &parsed)?;
    crate::commands::shell::balloon::invalidate_balloon_cache();

    Ok(read_extra_data_roots(&app_handle)
        .into_iter()
        .map(|p| clean_verbatim_path(&p.to_string_lossy()))
        .collect())
}

/// ユーザーデータルート（または指定フォルダ）を OS のファイラーで開く
#[tauri::command]
pub async fn open_user_data_root(
    app_handle: tauri::AppHandle,
    sub_dir: Option<String>,
) -> Result<String, String> {
    let root = crate::common::paths::resolve_user_data_root(&app_handle)?;
    let target = match sub_dir.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(sub) if !sub.contains("..") && !sub.starts_with(['/', '\\']) => root.join(sub),
        _ => root,
    };
    if !target.exists() {
        std::fs::create_dir_all(&target)
            .map_err(|e| format!("フォルダの作成に失敗しました: {e}"))?;
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&target)
            .spawn()
            .map_err(|e| format!("エクスプローラーの起動に失敗しました: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&target)
            .spawn()
            .map_err(|e| format!("Finder の起動に失敗しました: {e}"))?;
    }
    #[cfg(all(
        not(target_os = "windows"),
        not(target_os = "macos"),
        not(target_os = "android")
    ))]
    {
        std::process::Command::new("xdg-open")
            .arg(&target)
            .spawn()
            .map_err(|e| format!("ファイラーの起動に失敗しました: {e}"))?;
    }
    #[cfg(target_os = "android")]
    {
        return Err("Android ではエクスプローラー起動は未対応です".to_string());
    }

    Ok(crate::common::paths::clean_verbatim_path(
        &target.to_string_lossy(),
    ))
}
