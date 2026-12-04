//! SSP との設定転送互換性（共通項目の持ち運び・変換支援）モジュール
//!
//! `SSP.exe` 本体の内部設定ファイルをそのまま代替するものではなく、
//! 共通概念を持つ設定項目をテキスト形式（`setting/*.txt`）で相互転送・変換するための補助機能を提供する。

use crate::common::config_profiles::profiles::{
    ConfigProfileData, ImportProfileResult, load_or_init_profile, profile_dir_for,
    read_active_slot_name, sanitize_slot_name, save_profile_to_dir,
};
use crate::common::paths::{clean_verbatim_path, resolve_user_data_root};
use nanai_vfs::open_shift_jis_file;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportSspResult {
    pub output_dir: String,
    pub exported_files: Vec<String>,
    pub exported_keys: usize,
}

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum OutputFile {
    General,
    Ghost,
    Ssp,
}

impl OutputFile {
    fn file_name(self) -> &'static str {
        match self {
            Self::General => "general.txt",
            Self::Ghost => "ghost.txt",
            Self::Ssp => "ssp.txt",
        }
    }
}

#[derive(Clone, Copy)]
enum TargetSection {
    Settings,
    State,
}

#[derive(Clone, Copy)]
enum ValueKind {
    String,
    Integer,
    Boolean,
}

struct KeyMapping {
    ssp_aliases: &'static [&'static str],
    export_key: &'static str,
    output_file: OutputFile,
    section: TargetSection,
    target_key: &'static str,
    kind: ValueKind,
}

const KEY_MAPPINGS: &[KeyMapping] = &[
    KeyMapping {
        ssp_aliases: &["last_ghost", "lastghost", "ghost"],
        export_key: "last_ghost",
        output_file: OutputFile::Ghost,
        section: TargetSection::State,
        target_key: "last_ghost",
        kind: ValueKind::String,
    },
    KeyMapping {
        ssp_aliases: &["last_shell", "shell"],
        export_key: "last_shell",
        output_file: OutputFile::Ghost,
        section: TargetSection::State,
        target_key: "last_shell",
        kind: ValueKind::String,
    },
    KeyMapping {
        ssp_aliases: &["balloon_theme", "balloontheme", "balloon"],
        export_key: "balloon_theme",
        output_file: OutputFile::Ghost,
        section: TargetSection::Settings,
        target_key: "balloonTheme",
        kind: ValueKind::String,
    },
    KeyMapping {
        ssp_aliases: &["shell_scale", "shellscale", "magnify"],
        export_key: "shell_scale",
        output_file: OutputFile::Ghost,
        section: TargetSection::Settings,
        target_key: "shellScale",
        kind: ValueKind::Integer,
    },
    KeyMapping {
        ssp_aliases: &["balloon_scale", "balloonscale"],
        export_key: "balloon_scale",
        output_file: OutputFile::Ghost,
        section: TargetSection::Settings,
        target_key: "balloonScale",
        kind: ValueKind::Integer,
    },
    KeyMapping {
        ssp_aliases: &["proxy", "http_proxy"],
        export_key: "proxy",
        output_file: OutputFile::Ssp,
        section: TargetSection::Settings,
        target_key: "proxyUrl",
        kind: ValueKind::String,
    },
    KeyMapping {
        ssp_aliases: &["username", "user_name"],
        export_key: "user_name",
        output_file: OutputFile::General,
        section: TargetSection::Settings,
        target_key: "userName",
        kind: ValueKind::String,
    },
    KeyMapping {
        ssp_aliases: &["nickname", "user_nickname"],
        export_key: "user_nickname",
        output_file: OutputFile::General,
        section: TargetSection::Settings,
        target_key: "userNickname",
        kind: ValueKind::String,
    },
    KeyMapping {
        ssp_aliases: &["birthday", "user_birthday"],
        export_key: "user_birthday",
        output_file: OutputFile::General,
        section: TargetSection::Settings,
        target_key: "userBirthday",
        kind: ValueKind::String,
    },
    KeyMapping {
        ssp_aliases: &["sex", "gender", "user_gender"],
        export_key: "user_gender",
        output_file: OutputFile::General,
        section: TargetSection::Settings,
        target_key: "userGender",
        kind: ValueKind::String,
    },
    KeyMapping {
        ssp_aliases: &["fmo_name", "fmoname"],
        export_key: "fmo_name",
        output_file: OutputFile::Ssp,
        section: TargetSection::Settings,
        target_key: "fmoNameInput",
        kind: ValueKind::String,
    },
    KeyMapping {
        ssp_aliases: &["readme_charset", "default_readme_charset"],
        export_key: "default_readme_charset",
        output_file: OutputFile::General,
        section: TargetSection::Settings,
        target_key: "defaultReadmeCharset",
        kind: ValueKind::String,
    },
    KeyMapping {
        ssp_aliases: &["ui_language", "language", "locale"],
        export_key: "ui_language",
        output_file: OutputFile::General,
        section: TargetSection::Settings,
        target_key: "uiLanguage",
        kind: ValueKind::String,
    },
    KeyMapping {
        ssp_aliases: &["always_utf8", "always_utf8_charset"],
        export_key: "always_utf8_charset",
        output_file: OutputFile::General,
        section: TargetSection::Settings,
        target_key: "alwaysUtf8Charset",
        kind: ValueKind::Boolean,
    },
    KeyMapping {
        ssp_aliases: &["hide_missing_surface"],
        export_key: "hide_missing_surface",
        output_file: OutputFile::Ghost,
        section: TargetSection::Settings,
        target_key: "hideMissingSurface",
        kind: ValueKind::Boolean,
    },
    KeyMapping {
        ssp_aliases: &["fake_materia_mutex"],
        export_key: "fake_materia_mutex",
        output_file: OutputFile::Ssp,
        section: TargetSection::Settings,
        target_key: "fakeMateriaMutex",
        kind: ValueKind::Boolean,
    },
    KeyMapping {
        ssp_aliases: &["suppress_vanish"],
        export_key: "suppress_vanish",
        output_file: OutputFile::Ghost,
        section: TargetSection::Settings,
        target_key: "suppressVanish",
        kind: ValueKind::Boolean,
    },
    KeyMapping {
        ssp_aliases: &["unlock_multiple_instance"],
        export_key: "unlock_multiple_instance",
        output_file: OutputFile::Ssp,
        section: TargetSection::Settings,
        target_key: "unlockMultipleInstance",
        kind: ValueKind::Boolean,
    },
    KeyMapping {
        ssp_aliases: &["keep_old_update_files"],
        export_key: "keep_old_update_files",
        output_file: OutputFile::Ssp,
        section: TargetSection::Settings,
        target_key: "keepOldUpdateFiles",
        kind: ValueKind::Boolean,
    },
    KeyMapping {
        ssp_aliases: &["ignore_readonly_files"],
        export_key: "ignore_readonly_files",
        output_file: OutputFile::Ssp,
        section: TargetSection::Settings,
        target_key: "ignoreReadonlyFiles",
        kind: ValueKind::Boolean,
    },
    KeyMapping {
        ssp_aliases: &["notify_warning_error"],
        export_key: "notify_warning_error",
        output_file: OutputFile::Ssp,
        section: TargetSection::Settings,
        target_key: "notifyWarningError",
        kind: ValueKind::Boolean,
    },
];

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

fn parse_bool_str(raw: &str) -> Option<bool> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "1" | "true" | "yes" | "on" => Some(true),
        "0" | "false" | "no" | "off" => Some(false),
        _ => None,
    }
}

fn convert_value(raw: &str, kind: ValueKind) -> Option<serde_json::Value> {
    match kind {
        ValueKind::String => Some(serde_json::json!(raw)),
        ValueKind::Integer => raw.parse::<i64>().ok().map(|n| serde_json::json!(n)),
        ValueKind::Boolean => parse_bool_str(raw).map(|b| serde_json::json!(b)),
    }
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

fn merge_and_write_ssp_file(
    target_path: &Path,
    updates: &[(&'static str, String)],
) -> Result<(), String> {
    let mut preserved_lines = Vec::new();
    let update_keys: Vec<&str> = updates.iter().map(|(k, _)| *k).collect();

    if target_path.is_file() {
        let bak_path = PathBuf::from(format!("{}.bak", target_path.display()));
        if !bak_path.exists() {
            let _ = fs::copy(target_path, &bak_path);
        }
        if let Ok(existing) = read_text_auto(target_path) {
            for line in existing.lines() {
                let trimmed = line.trim();
                let key_opt = trimmed
                    .split_once(',')
                    .or_else(|| trimmed.split_once('='))
                    .map(|(k, _)| k.trim().to_ascii_lowercase());
                if let Some(k) = key_opt
                    && update_keys.contains(&k.as_str())
                {
                    continue;
                }
                preserved_lines.push(line.to_string());
            }
        }
    } else {
        preserved_lines
            .push("# Exported from Nanai Android Mascot (SSP-compatible text mapping)".to_string());
    }

    for (k, v) in updates {
        preserved_lines.push(format!("{k},{v}"));
    }

    fs::write(target_path, preserved_lines.join("\n") + "\n")
        .map_err(|e| format!("Failed to write {}: {e}", target_path.display()))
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
        let mut matched_in_file = false;
        let kv = parse_ssp_kv_lines(&content);
        for (k, v) in kv {
            let Some(mapping) = KEY_MAPPINGS
                .iter()
                .find(|m| m.ssp_aliases.contains(&k.as_str()))
            else {
                continue;
            };
            let Some(converted) = convert_value(&v, mapping.kind) else {
                continue;
            };
            let target_map = match mapping.section {
                TargetSection::Settings => &mut data.settings,
                TargetSection::State => &mut data.state,
            };
            target_map.insert(mapping.target_key.to_string(), converted);
            imported_count += 1;
            matched_in_file = true;
        }
        if matched_in_file {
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

    let setting_dir = output_dir.join("setting");
    fs::create_dir_all(&setting_dir)
        .map_err(|e| format!("Failed to create setting directory: {e}"))?;

    let mut grouped: BTreeMap<OutputFile, Vec<(&'static str, String)>> = BTreeMap::new();
    let mut exported_keys = 0usize;

    for mapping in KEY_MAPPINGS {
        let source_map = match mapping.section {
            TargetSection::Settings => &data.settings,
            TargetSection::State => &data.state,
        };
        let Some(val) = source_map.get(mapping.target_key) else {
            continue;
        };
        let formatted = match val {
            serde_json::Value::String(s) if !s.is_empty() => s.clone(),
            serde_json::Value::Number(n) => n.to_string(),
            serde_json::Value::Bool(b) => if *b { "1" } else { "0" }.to_string(),
            _ => continue,
        };
        grouped
            .entry(mapping.output_file)
            .or_default()
            .push((mapping.export_key, formatted));
        exported_keys += 1;
    }

    let mut exported_files = Vec::new();
    for (file_kind, updates) in grouped {
        let target_path = setting_dir.join(file_kind.file_name());
        merge_and_write_ssp_file(&target_path, &updates)?;
        exported_files.push(clean_verbatim_path(&target_path.to_string_lossy()));
    }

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
