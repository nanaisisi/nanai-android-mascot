//! SSP との設定転送互換性（共通項目の持ち運び・変換支援）モジュール
//!
//! `SSP.exe` 本体の内部設定ファイルをそのまま代替するものではなく、
//! 共通概念を持つ設定項目をテキスト形式（`setting/*.txt`）で相互転送・変換するための補助機能を提供する。

use crate::common::config_profiles::profiles::{
    ConfigProfileData, ImportProfileResult, load_or_init_profile, profile_dir_for,
    read_active_slot_name, sanitize_slot_name, save_profile_to_dir,
};
use crate::common::config_profiles::setting_txt::{
    SettingWriteOptions, apply_ssp_content_to_maps, read_text_auto, write_setting_dir,
};
use crate::common::paths::{clean_verbatim_path, resolve_user_data_root};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportSspResult {
    pub output_dir: String,
    pub exported_files: Vec<String>,
    pub exported_keys: usize,
}

fn collect_ssp_candidate_files(ssp_dir: &Path) -> Vec<PathBuf> {
    let mut files = Vec::new();
    let priority = [
        ssp_dir.join("setting").join("nam_export_ssp.txt"),
        ssp_dir.join("setting").join("ssp.txt"),
        ssp_dir.join("setting").join("ghost.txt"),
        ssp_dir.join("setting").join("folder.txt"),
        ssp_dir.join("setting").join("general.txt"),
        ssp_dir.join("ssp.txt"),
    ];
    for p in priority {
        if p.is_file() && !files.contains(&p) {
            files.push(p);
        }
    }
    if let Ok(entries) = fs::read_dir(ssp_dir.join("setting")) {
        let mut extra: Vec<PathBuf> = entries
            .flatten()
            .map(|e| e.path())
            .filter(|p| {
                p.is_file()
                    && p.extension()
                        .and_then(|ext| ext.to_str())
                        .is_some_and(|ext| ext.eq_ignore_ascii_case("txt"))
            })
            .collect();
        extra.sort();
        for p in extra {
            if !files.contains(&p) {
                files.push(p);
            }
        }
    }
    files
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
    let mut source_files = Vec::new();
    let mut warnings = Vec::new();
    let mut imported_count = 0usize;

    for candidate in collect_ssp_candidate_files(ssp_dir) {
        let Ok(content) = read_text_auto(&candidate) else {
            warnings.push(format!("Could not decode {}", candidate.display()));
            continue;
        };
        let applied = apply_ssp_content_to_maps(&content, &mut data.settings, &mut data.state);
        if applied > 0 {
            imported_count += applied;
            source_files.push(clean_verbatim_path(&candidate.to_string_lossy()));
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
        source_files,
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

    let (exported_files, exported_keys) = write_setting_dir(
        &output_dir.join("setting"),
        &data.settings,
        &data.state,
        SettingWriteOptions {
            create_backup: true,
            write_empty_files: false,
            remove_absent_keys: false,
        },
    )?;

    Ok(ExportSspResult {
        output_dir: clean_verbatim_path(&output_dir.to_string_lossy()),
        exported_files,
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
    fn ssp_export_and_import_roundtrip_preserves_existing_lines() {
        let root = temp_dir("ssp_roundtrip");
        let profile_dir = profile_dir_for(&root, "default");
        let mut data = ConfigProfileData::default();
        data.state
            .insert("last_ghost".to_string(), serde_json::json!("mock_nanai"));
        data.settings
            .insert("balloonTheme".to_string(), serde_json::json!("nam"));
        data.settings
            .insert("shellScale".to_string(), serde_json::json!(125));
        data.settings
            .insert("userName".to_string(), serde_json::json!("NanaiUser"));
        data.settings
            .insert("alwaysUtf8Charset".to_string(), serde_json::json!(true));
        data.settings.insert(
            "proxyUrl".to_string(),
            serde_json::json!("http://127.0.0.1:8080"),
        );
        save_profile_to_dir(&profile_dir, &data, false).unwrap();

        let ssp_dir = root.join("ssp_export");
        fs::create_dir_all(ssp_dir.join("setting")).unwrap();
        fs::write(
            ssp_dir.join("setting").join("general.txt"),
            "custom_ssp_key,keep_me\nuser_name,OldUser\n",
        )
        .unwrap();

        let exported = export_slot_to_ssp_dir(&root, "default", &ssp_dir).unwrap();
        assert_eq!(exported.exported_keys, 6);
        assert_eq!(exported.exported_files.len(), 3);
        assert!(ssp_dir.join("setting").join("general.txt.bak").exists());
        let general_txt = fs::read_to_string(ssp_dir.join("setting").join("general.txt")).unwrap();
        assert!(general_txt.contains("custom_ssp_key,keep_me"));
        assert!(general_txt.contains("user_name,NanaiUser"));

        let imported = import_ssp_dir_to_slot(&root, &ssp_dir, "ssp-imported").unwrap();
        assert_eq!(imported.slot_name, "ssp-imported");
        assert_eq!(imported.source_files.len(), 3);
        assert!(imported.warnings.is_empty());

        let (loaded, _) = load_or_init_profile(&root, "ssp-imported").unwrap();
        assert_eq!(loaded.state.get("last_ghost").unwrap(), "mock_nanai");
        assert_eq!(loaded.settings.get("balloonTheme").unwrap(), "nam");
        assert_eq!(loaded.settings.get("shellScale").unwrap(), 125);
        assert_eq!(loaded.settings.get("userName").unwrap(), "NanaiUser");
        assert_eq!(loaded.settings.get("alwaysUtf8Charset").unwrap(), true);
        assert_eq!(
            loaded.settings.get("proxyUrl").unwrap(),
            "http://127.0.0.1:8080"
        );

        let _ = fs::remove_dir_all(&root);
    }
}
