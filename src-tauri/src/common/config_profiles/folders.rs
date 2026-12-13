//! SSP 互換フォルダ設定・ディレクトリレイアウト管理コマンド

use crate::common::paths::{
    clean_verbatim_path, parse_user_supplied_path, read_extra_data_roots, resolve_user_data_root,
    write_extra_data_roots,
};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

const SSP_FOLDERS_FILE: &str = "ssp_folders.json";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SspFolderEntry {
    pub path: String,
    #[serde(default)]
    pub display_name: Option<String>,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub exclude_random: bool,
    #[serde(default)]
    pub no_auto_check: bool,
    #[serde(default)]
    pub no_auto_switch: bool,
    #[serde(default)]
    pub no_auto_update: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SspFolderConfig {
    #[serde(default)]
    pub ghost: Vec<SspFolderEntry>,
    #[serde(default)]
    pub balloon: Vec<SspFolderEntry>,
    #[serde(default)]
    pub headline: Vec<SspFolderEntry>,
    #[serde(default)]
    pub plugin: Vec<SspFolderEntry>,
    #[serde(default)]
    pub select_ghost_folder_on_boot: bool,
    #[serde(default)]
    pub select_balloon_folder_on_boot: bool,
    #[serde(default)]
    pub select_install_folder: bool,
    #[serde(default)]
    pub temp_dir: String,
    #[serde(default)]
    pub nar_dir: String,
}

fn default_true() -> bool {
    true
}

fn clean_path_string(path: &Path) -> String {
    clean_verbatim_path(&path.to_string_lossy())
}

fn make_default_entry(path: PathBuf, display_name: Option<&str>) -> SspFolderEntry {
    SspFolderEntry {
        path: clean_path_string(&path),
        display_name: display_name.map(ToString::to_string),
        enabled: true,
        exclude_random: false,
        no_auto_check: false,
        no_auto_switch: false,
        no_auto_update: false,
    }
}

/// SSP 互換の標準サブディレクトリ群（`ghost`, `balloon`, `headline`, `plugin`, `temp`, `nar`, `data/profile`, `setting`）を保証する
pub fn ensure_ssp_directory_layout(data_root: &Path) {
    for sub in [
        "ghost", "balloon", "headline", "plugin", "temp", "nar", "setting",
    ] {
        let _ = fs::create_dir_all(data_root.join(sub));
    }
    let _ = fs::create_dir_all(data_root.join("data").join("profile"));
}

fn build_default_folder_config(data_root: &Path, extra_roots: &[PathBuf]) -> SspFolderConfig {
    let mut ghost = vec![make_default_entry(data_root.join("ghost"), Some("標準"))];
    let mut balloon = vec![make_default_entry(data_root.join("balloon"), Some("標準"))];
    let mut headline = vec![make_default_entry(data_root.join("headline"), Some("標準"))];
    let mut plugin = vec![make_default_entry(data_root.join("plugin"), Some("標準"))];

    for root in extra_roots {
        for (list, sub) in [
            (&mut ghost, "ghost"),
            (&mut balloon, "balloon"),
            (&mut headline, "headline"),
            (&mut plugin, "plugin"),
        ] {
            let candidate = root.join(sub);
            let target = if candidate.is_dir() {
                candidate
            } else if sub == "ghost" {
                root.clone()
            } else {
                continue;
            };
            let target_str = clean_path_string(&target);
            if !list
                .iter()
                .any(|e| e.path.eq_ignore_ascii_case(&target_str))
            {
                list.push(make_default_entry(target, None));
            }
        }
    }

    SspFolderConfig {
        ghost,
        balloon,
        headline,
        plugin,
        select_ghost_folder_on_boot: false,
        select_balloon_folder_on_boot: false,
        select_install_folder: false,
        temp_dir: clean_path_string(&data_root.join("temp")),
        nar_dir: clean_path_string(&data_root.join("nar")),
    }
}

fn config_file_path(data_root: &Path) -> PathBuf {
    data_root.join("setting").join(SSP_FOLDERS_FILE)
}

fn normalize_entries(entries: Vec<SspFolderEntry>, fallback_dir: &Path) -> Vec<SspFolderEntry> {
    let mut out = Vec::new();
    for mut entry in entries {
        let trimmed = entry.path.trim().to_string();
        if trimmed.is_empty() {
            continue;
        }
        entry.path = clean_verbatim_path(&trimmed);
        if let Some(name) = entry.display_name.take() {
            let cleaned = name.trim().to_string();
            entry.display_name = if cleaned.is_empty() {
                None
            } else {
                Some(cleaned)
            };
        }
        if !out
            .iter()
            .any(|existing: &SspFolderEntry| existing.path.eq_ignore_ascii_case(&entry.path))
        {
            out.push(entry);
        }
    }
    if out.is_empty() {
        out.push(make_default_entry(fallback_dir.to_path_buf(), Some("標準")));
    } else if !out.iter().any(|e| e.enabled) {
        out[0].enabled = true;
    }
    out
}

/// SSP 互換フォルダ設定を取得する（未作成時は標準レイアウトから初期化する）
#[tauri::command]
pub fn get_ssp_folder_config(app_handle: tauri::AppHandle) -> Result<SspFolderConfig, String> {
    let data_root = resolve_user_data_root(&app_handle)?;
    ensure_ssp_directory_layout(&data_root);
    let file_path = config_file_path(&data_root);
    if file_path.is_file()
        && let Ok(raw) = fs::read_to_string(&file_path)
        && let Ok(mut parsed) = serde_json::from_str::<SspFolderConfig>(&raw)
    {
        parsed.ghost = normalize_entries(parsed.ghost, &data_root.join("ghost"));
        parsed.balloon = normalize_entries(parsed.balloon, &data_root.join("balloon"));
        parsed.headline = normalize_entries(parsed.headline, &data_root.join("headline"));
        parsed.plugin = normalize_entries(parsed.plugin, &data_root.join("plugin"));
        if parsed.temp_dir.trim().is_empty() {
            parsed.temp_dir = clean_path_string(&data_root.join("temp"));
        }
        if parsed.nar_dir.trim().is_empty() {
            parsed.nar_dir = clean_path_string(&data_root.join("nar"));
        }
        return Ok(parsed);
    }

    let extra = read_extra_data_roots(&app_handle);
    Ok(build_default_folder_config(&data_root, &extra))
}

/// SSP 互換フォルダ設定を保存し、追加スキャンルートへ同期する
#[tauri::command]
pub fn save_ssp_folder_config(
    app_handle: tauri::AppHandle,
    mut config: SspFolderConfig,
) -> Result<SspFolderConfig, String> {
    let data_root = resolve_user_data_root(&app_handle)?;
    ensure_ssp_directory_layout(&data_root);

    config.ghost = normalize_entries(config.ghost, &data_root.join("ghost"));
    config.balloon = normalize_entries(config.balloon, &data_root.join("balloon"));
    config.headline = normalize_entries(config.headline, &data_root.join("headline"));
    config.plugin = normalize_entries(config.plugin, &data_root.join("plugin"));

    if config.temp_dir.trim().is_empty() {
        config.temp_dir = clean_path_string(&data_root.join("temp"));
    } else {
        let p = parse_user_supplied_path(config.temp_dir.trim())?;
        config.temp_dir = clean_path_string(&p);
    }
    if config.nar_dir.trim().is_empty() {
        config.nar_dir = clean_path_string(&data_root.join("nar"));
    } else {
        let p = parse_user_supplied_path(config.nar_dir.trim())?;
        config.nar_dir = clean_path_string(&p);
    }

    let file_path = config_file_path(&data_root);
    if let Some(parent) = file_path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create setting dir: {e}"))?;
    }
    let serialized = serde_json::to_string_pretty(&config)
        .map_err(|e| format!("Failed to serialize folder config: {e}"))?;
    fs::write(&file_path, serialized)
        .map_err(|e| format!("Failed to save ssp_folders.json: {e}"))?;

    // 有効な非標準フォルダを追加スキャンルートへ同期
    let default_ghost = clean_path_string(&data_root.join("ghost"));
    let default_balloon = clean_path_string(&data_root.join("balloon"));
    let mut extra_paths: Vec<PathBuf> = Vec::new();
    for entry in config
        .ghost
        .iter()
        .chain(config.balloon.iter())
        .chain(config.headline.iter())
        .chain(config.plugin.iter())
    {
        if !entry.enabled {
            continue;
        }
        if entry.path.eq_ignore_ascii_case(&default_ghost)
            || entry.path.eq_ignore_ascii_case(&default_balloon)
        {
            continue;
        }
        if let Ok(p) = parse_user_supplied_path(&entry.path)
            && p.is_dir()
            && !extra_paths.contains(&p)
        {
            extra_paths.push(p);
        }
    }
    let _ = write_extra_data_roots(&app_handle, &extra_paths);

    Ok(config)
}
