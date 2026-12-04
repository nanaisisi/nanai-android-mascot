use crate::common::config_profiles::profiles::{
    ConfigProfileData, ImportProfileResult, load_or_init_profile, profile_dir_for,
    read_active_slot_name, sanitize_slot_name, save_profile_to_dir,
};
use crate::common::paths::{clean_verbatim_path, resolve_user_data_root};
use nanai_vfs::open_shift_jis_file;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportSspResult {
    pub output_dir: String,
    pub exported_files: Vec<String>,
    pub exported_keys: usize,
}

fn read_text_auto(path: &Path) -> Result<String, String> {
    if let Ok(content) = fs::read_to_string(path) {
        return Ok(content);
    }
    open_shift_jis_file(&path.to_string_lossy())
        .map_err(|e| format!("Failed to read {}: {e}", path.display()))
}

fn parse_ssp_kv_lines(content: &str) -> BTreeMap<String, String> {
    let mut map = BTreeMap::new();
    for line in content.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') || trimmed.starts_with(';') {
            continue;
        }
        if let Some((k, v)) = trimmed.split_once(',').or_else(|| trimmed.split_once('=')) {
            let key = k.trim().to_ascii_lowercase();
            let val = v.trim().to_string();
            if !key.is_empty() && !val.is_empty() {
                map.insert(key, val);
            }
        }
    }
    map
}

pub fn import_ssp_dir_to_slot(
    data_root: &Path,
    ssp_dir: &Path,
    target_slot_name: &str,
) -> Result<ImportProfileResult, String> {
    if !ssp_dir.is_dir() {
        return Err(format!(
            "SSP directory does not exist: {}",
            ssp_dir.display()
        ));
    }
    let valid_slot = sanitize_slot_name(target_slot_name)?;
    let mut data = ConfigProfileData::default();
    let mut warnings = Vec::new();
    let mut imported_count = 0usize;

    let candidates = [
        ssp_dir.join("setting").join("nam_export_ssp.txt"),
        ssp_dir.join("setting").join("ssp.txt"),
        ssp_dir.join("setting").join("ghost.txt"),
        ssp_dir.join("setting").join("folder.txt"),
        ssp_dir.join("ssp.txt"),
    ];

    for candidate in &candidates {
        if !candidate.is_file() {
            continue;
        }
        let Ok(content) = read_text_auto(candidate) else {
            warnings.push(format!("Could not decode {}", candidate.display()));
            continue;
        };
        let kv = parse_ssp_kv_lines(&content);
        for (k, v) in kv {
            match k.as_str() {
                "last_ghost" | "lastghost" | "ghost" => {
                    data.state
                        .insert("last_ghost".to_string(), serde_json::json!(v));
                    imported_count += 1;
                }
                "last_shell" | "shell" => {
                    data.state
                        .insert("last_shell".to_string(), serde_json::json!(v));
                    imported_count += 1;
                }
                "balloon" | "balloon_theme" | "balloontheme" => {
                    data.settings
                        .insert("balloonTheme".to_string(), serde_json::json!(v));
                    imported_count += 1;
                }
                "shell_scale" | "shellscale" | "magnify" => {
                    if let Ok(num) = v.parse::<u32>() {
                        data.settings
                            .insert("shellScale".to_string(), serde_json::json!(num));
                        imported_count += 1;
                    }
                }
                "balloon_scale" | "balloonscale" => {
                    if let Ok(num) = v.parse::<u32>() {
                        data.settings
                            .insert("balloonScale".to_string(), serde_json::json!(num));
                        imported_count += 1;
                    }
                }
                "proxy" | "http_proxy" => {
                    data.settings
                        .insert("proxyUrl".to_string(), serde_json::json!(v));
                    imported_count += 1;
                }
                _ => {}
            }
        }
    }

    if imported_count == 0 {
        warnings.push(
            "No recognized SSP text setting keys were found; created an empty profile slot."
                .to_string(),
        );
    }

    let target_dir = profile_dir_for(data_root, &valid_slot);
    save_profile_to_dir(&target_dir, &data, target_dir.join("profile.toml").exists())?;

    Ok(ImportProfileResult {
        slot_name: valid_slot,
        migrated_from: format!("ssp-dir ({imported_count} keys)"),
        warnings,
    })
}

pub fn export_slot_to_ssp_dir(
    data_root: &Path,
    slot_name: &str,
    output_dir: &Path,
) -> Result<ExportSspResult, String> {
    let valid_slot = sanitize_slot_name(slot_name)?;
    let (data, _) = load_or_init_profile(data_root, &valid_slot)?;

    let setting_dir = output_dir.join("setting");
    fs::create_dir_all(&setting_dir)
        .map_err(|e| format!("Failed to create setting directory: {e}"))?;

    let mut lines = Vec::new();
    lines.push("# Exported from Nanai Android Mascot (SSP-compatible text mapping)".to_string());
    let mut exported_keys = 0usize;

    if let Some(val) = data.state.get("last_ghost").and_then(|v| v.as_str()) {
        lines.push(format!("last_ghost,{val}"));
        exported_keys += 1;
    }
    if let Some(val) = data.state.get("last_shell").and_then(|v| v.as_str()) {
        lines.push(format!("last_shell,{val}"));
        exported_keys += 1;
    }
    if let Some(val) = data.settings.get("balloonTheme").and_then(|v| v.as_str()) {
        lines.push(format!("balloon_theme,{val}"));
        exported_keys += 1;
    }
    if let Some(val) = data.settings.get("shellScale") {
        lines.push(format!("shell_scale,{val}"));
        exported_keys += 1;
    }
    if let Some(val) = data.settings.get("balloonScale") {
        lines.push(format!("balloon_scale,{val}"));
        exported_keys += 1;
    }
    if let Some(val) = data.settings.get("proxyUrl").and_then(|v| v.as_str()) {
        lines.push(format!("proxy,{val}"));
        exported_keys += 1;
    }

    let export_file = setting_dir.join("nam_export_ssp.txt");
    fs::write(&export_file, lines.join("\n") + "\n")
        .map_err(|e| format!("Failed to write SSP export file: {e}"))?;

    Ok(ExportSspResult {
        output_dir: clean_verbatim_path(&output_dir.to_string_lossy()),
        exported_files: vec![clean_verbatim_path(&export_file.to_string_lossy())],
        exported_keys,
    })
}

#[tauri::command]
pub fn import_ssp_settings(
    app_handle: tauri::AppHandle<tauri::Wry>,
    ssp_dir_path: String,
    target_slot_name: String,
) -> Result<ImportProfileResult, String> {
    let data_root = resolve_user_data_root(&app_handle)?;
    import_ssp_dir_to_slot(
        &data_root,
        Path::new(ssp_dir_path.trim()),
        &target_slot_name,
    )
}

#[tauri::command]
pub fn export_ssp_settings(
    app_handle: tauri::AppHandle<tauri::Wry>,
    slot_name: Option<String>,
    output_dir_path: String,
) -> Result<ExportSspResult, String> {
    let data_root = resolve_user_data_root(&app_handle)?;
    let target_slot = match slot_name {
        Some(name) => sanitize_slot_name(&name)?,
        None => read_active_slot_name(&data_root),
    };
    export_slot_to_ssp_dir(&data_root, &target_slot, Path::new(output_dir_path.trim()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_dir(name: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let dir = std::env::temp_dir().join(format!("nanai_ssp_port_test_{name}_{nanos}"));
        let _ = fs::create_dir_all(&dir);
        dir
    }

    #[test]
    fn ssp_export_and_import_roundtrip() {
        let root = temp_dir("ssp_roundtrip");
        let profile_dir = profile_dir_for(&root, "default");
        let mut data = ConfigProfileData::default();
        data.state
            .insert("last_ghost".to_string(), serde_json::json!("mock_nanai"));
        data.settings
            .insert("balloonTheme".to_string(), serde_json::json!("nam"));
        data.settings
            .insert("shellScale".to_string(), serde_json::json!(125));
        save_profile_to_dir(&profile_dir, &data, false).unwrap();

        let ssp_dir = root.join("ssp_export");
        let exported = export_slot_to_ssp_dir(&root, "default", &ssp_dir).unwrap();
        assert_eq!(exported.exported_keys, 3);

        let imported = import_ssp_dir_to_slot(&root, &ssp_dir, "ssp-imported").unwrap();
        assert_eq!(imported.slot_name, "ssp-imported");
        assert!(imported.warnings.is_empty());

        let (loaded, _) = load_or_init_profile(&root, "ssp-imported").unwrap();
        assert_eq!(loaded.state.get("last_ghost").unwrap(), "mock_nanai");
        assert_eq!(loaded.settings.get("balloonTheme").unwrap(), "nam");
        assert_eq!(loaded.settings.get("shellScale").unwrap(), 125);

        let _ = fs::remove_dir_all(&root);
    }
}
