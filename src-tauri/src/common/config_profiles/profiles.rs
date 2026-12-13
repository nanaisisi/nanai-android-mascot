use crate::common::config_profiles::setting_txt::{
    overlay_profile_setting_dir, write_profile_setting_dir,
};
use crate::common::paths::{clean_verbatim_path, resolve_user_data_root};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, OnceLock};

static PROFILE_IO_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

fn lock_profile_io() -> MutexGuard<'static, ()> {
    PROFILE_IO_LOCK
        .get_or_init(|| Mutex::new(()))
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

pub const CURRENT_PROFILE_SCHEMA_VERSION: u32 = 1;
const ACTIVE_PROFILE_FILE: &str = "active_profile.txt";
const PROFILES_DIR: &str = "profiles";
const PROFILE_FILE: &str = "profile.toml";
const PROFILE_BACKUP_FILE: &str = "profile.toml.bak";
const SETTING_DIR: &str = "setting";
const DEFAULT_SLOT_NAME: &str = "default";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ConfigProfileData {
    #[serde(default = "default_schema_version")]
    pub schema_version: u32,
    #[serde(default)]
    pub settings: serde_json::Map<String, serde_json::Value>,
    #[serde(default)]
    pub state: serde_json::Map<String, serde_json::Value>,
    #[serde(default)]
    pub os_specific: serde_json::Map<String, serde_json::Value>,
}

fn default_schema_version() -> u32 {
    CURRENT_PROFILE_SCHEMA_VERSION
}

impl Default for ConfigProfileData {
    fn default() -> Self {
        Self {
            schema_version: CURRENT_PROFILE_SCHEMA_VERSION,
            settings: serde_json::Map::new(),
            state: serde_json::Map::new(),
            os_specific: serde_json::Map::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfigProfileSummary {
    pub name: String,
    pub schema_version: u32,
    pub has_backup: bool,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfigProfileListResponse {
    pub active_slot: String,
    pub slots: Vec<ConfigProfileSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActiveConfigProfileResponse {
    pub slot_name: String,
    pub profile_path: String,
    pub schema_version: u32,
    pub settings: serde_json::Map<String, serde_json::Value>,
    pub state: serde_json::Map<String, serde_json::Value>,
    pub os_specific: serde_json::Map<String, serde_json::Value>,
    pub migrated_from_legacy: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportProfileResult {
    pub slot_name: String,
    pub migrated_from: String,
    pub source_files: Vec<String>,
    pub warnings: Vec<String>,
}

/// スロット名を安全なディレクトリ名へサニタイズする
pub fn sanitize_slot_name(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Profile slot name must not be empty.".to_string());
    }
    let sanitized: String = trimmed
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    if sanitized.is_empty() || sanitized.chars().all(|c| c == '_') {
        return Err("Profile slot name must contain alphanumeric characters.".to_string());
    }
    Ok(sanitized)
}

pub fn profile_dir_for(data_root: &Path, slot_name: &str) -> PathBuf {
    data_root.join(PROFILES_DIR).join(slot_name)
}

pub fn read_active_slot_name(data_root: &Path) -> String {
    let marker = data_root.join(ACTIVE_PROFILE_FILE);
    if let Ok(raw) = fs::read_to_string(marker)
        && let Ok(valid) = sanitize_slot_name(&raw)
    {
        return valid;
    }
    DEFAULT_SLOT_NAME.to_string()
}

pub fn write_active_slot_name(data_root: &Path, slot_name: &str) -> Result<String, String> {
    let valid = sanitize_slot_name(slot_name)?;
    fs::create_dir_all(data_root)
        .map_err(|e| format!("Failed to create UserDataRoot directory: {e}"))?;
    fs::write(data_root.join(ACTIVE_PROFILE_FILE), &valid)
        .map_err(|e| format!("Failed to save active_profile.txt: {e}"))?;
    Ok(valid)
}

pub fn parse_profile_toml(content: &str) -> Result<ConfigProfileData, String> {
    let mut data: ConfigProfileData =
        toml::from_str(content).map_err(|e| format!("Failed to parse profile.toml: {e}"))?;
    if data.schema_version == 0 {
        data.schema_version = CURRENT_PROFILE_SCHEMA_VERSION;
    }
    Ok(data)
}

pub fn save_profile_to_dir(
    profile_dir: &Path,
    data: &ConfigProfileData,
    create_backup: bool,
) -> Result<(), String> {
    fs::create_dir_all(profile_dir)
        .map_err(|e| format!("Failed to create profile directory: {e}"))?;
    let profile_path = profile_dir.join(PROFILE_FILE);
    if create_backup && profile_path.exists() {
        let backup_path = profile_dir.join(PROFILE_BACKUP_FILE);
        fs::copy(&profile_path, &backup_path)
            .map_err(|e| format!("Failed to create profile backup: {e}"))?;
    }
    let serialized = toml::to_string_pretty(data)
        .map_err(|e| format!("Failed to serialize profile.toml: {e}"))?;
    let tmp_path = profile_dir.join(format!("{PROFILE_FILE}.tmp"));
    fs::write(&tmp_path, serialized)
        .map_err(|e| format!("Failed to write temporary profile.toml: {e}"))?;
    fs::rename(&tmp_path, &profile_path)
        .map_err(|e| format!("Failed to replace profile.toml: {e}"))?;
    write_profile_setting_dir(&profile_dir.join(SETTING_DIR), &data.settings, &data.state)?;
    Ok(())
}

/// 旧 `config.local.toml` が存在し、`profiles/<slot>/profile.toml` が未作成ならバックアップ付きで移行する
fn migrate_legacy_local_toml_if_needed(
    data_root: &Path,
    slot_name: &str,
) -> Result<Option<ConfigProfileData>, String> {
    let profile_dir = profile_dir_for(data_root, slot_name);
    let profile_path = profile_dir.join(PROFILE_FILE);
    if profile_path.exists() {
        return Ok(None);
    }

    let legacy_path = data_root.join("config.local.toml");
    if !legacy_path.exists() {
        return Ok(None);
    }

    let legacy_content = fs::read_to_string(&legacy_path)
        .map_err(|e| format!("Failed to read legacy config.local.toml: {e}"))?;
    let legacy_bak = data_root.join("config.local.toml.bak");
    if !legacy_bak.exists() {
        let _ = fs::copy(&legacy_path, &legacy_bak);
    }

    let mut data = ConfigProfileData::default();
    if let Ok(toml::Value::Table(root)) = toml::from_str::<toml::Value>(&legacy_content)
        && let Some(toml::Value::Table(state_tbl)) = root.get("state")
        && let Ok(serde_json::Value::Object(json_state)) = serde_json::to_value(state_tbl)
    {
        data.state = json_state;
    }

    save_profile_to_dir(&profile_dir, &data, false)?;
    Ok(Some(data))
}

pub fn load_or_init_profile(
    data_root: &Path,
    slot_name: &str,
) -> Result<(ConfigProfileData, bool), String> {
    let valid = sanitize_slot_name(slot_name)?;
    if let Some(migrated) = migrate_legacy_local_toml_if_needed(data_root, &valid)? {
        return Ok((migrated, true));
    }
    let profile_dir = profile_dir_for(data_root, &valid);
    let profile_path = profile_dir.join(PROFILE_FILE);
    if profile_path.exists() {
        let parsed_res = fs::read_to_string(&profile_path)
            .map_err(|e| format!("Failed to read profile.toml: {e}"))
            .and_then(|raw| parse_profile_toml(&raw));
        let mut parsed = match parsed_res {
            Ok(data) => data,
            Err(primary_err) => {
                let backup_path = profile_dir.join(PROFILE_BACKUP_FILE);
                if backup_path.exists() {
                    let bak_raw = fs::read_to_string(&backup_path)
                        .map_err(|e| format!("{primary_err}; backup read failed: {e}"))?;
                    parse_profile_toml(&bak_raw)
                        .map_err(|e| format!("{primary_err}; backup parse failed: {e}"))?
                } else {
                    return Err(primary_err);
                }
            }
        };
        overlay_profile_setting_dir(
            &profile_dir.join(SETTING_DIR),
            &mut parsed.settings,
            &mut parsed.state,
        )?;
        return Ok((parsed, false));
    }
    let fresh = ConfigProfileData::default();
    save_profile_to_dir(&profile_dir, &fresh, false)?;
    Ok((fresh, false))
}

#[tauri::command]
pub fn list_config_profiles(
    app_handle: tauri::AppHandle<tauri::Wry>,
) -> Result<ConfigProfileListResponse, String> {
    let data_root = resolve_user_data_root(&app_handle)?;
    let active_slot = read_active_slot_name(&data_root);
    let _ = load_or_init_profile(&data_root, &active_slot)?;

    let profiles_root = data_root.join(PROFILES_DIR);
    let mut slots = Vec::new();
    if let Ok(entries) = fs::read_dir(&profiles_root) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
                continue;
            };
            let profile_path = path.join(PROFILE_FILE);
            if !profile_path.exists() {
                continue;
            }
            let meta = fs::metadata(&profile_path).ok();
            let size_bytes = meta.map(|m| m.len()).unwrap_or(0);
            let schema_version = fs::read_to_string(&profile_path)
                .ok()
                .and_then(|s| parse_profile_toml(&s).ok())
                .map(|d| d.schema_version)
                .unwrap_or(CURRENT_PROFILE_SCHEMA_VERSION);
            slots.push(ConfigProfileSummary {
                name: name.to_string(),
                schema_version,
                has_backup: path.join(PROFILE_BACKUP_FILE).exists(),
                size_bytes,
            });
        }
    }
    slots.sort_by(|a, b| a.name.cmp(&b.name));

    Ok(ConfigProfileListResponse { active_slot, slots })
}

#[tauri::command]
pub fn get_active_config_profile(
    app_handle: tauri::AppHandle<tauri::Wry>,
) -> Result<ActiveConfigProfileResponse, String> {
    let _guard = lock_profile_io();
    let data_root = resolve_user_data_root(&app_handle)?;
    let active_slot = read_active_slot_name(&data_root);
    let (data, migrated) = load_or_init_profile(&data_root, &active_slot)?;
    let profile_path = profile_dir_for(&data_root, &active_slot).join(PROFILE_FILE);

    Ok(ActiveConfigProfileResponse {
        slot_name: active_slot,
        profile_path: clean_verbatim_path(&profile_path.to_string_lossy()),
        schema_version: data.schema_version,
        settings: data.settings,
        state: data.state,
        os_specific: data.os_specific,
        migrated_from_legacy: migrated,
    })
}

#[tauri::command]
pub fn save_active_config_profile(
    app_handle: tauri::AppHandle<tauri::Wry>,
    settings: serde_json::Map<String, serde_json::Value>,
    state: Option<serde_json::Map<String, serde_json::Value>>,
    os_specific: Option<serde_json::Map<String, serde_json::Value>>,
    create_backup: Option<bool>,
) -> Result<ActiveConfigProfileResponse, String> {
    let _guard = lock_profile_io();
    let data_root = resolve_user_data_root(&app_handle)?;
    let active_slot = read_active_slot_name(&data_root);
    let (mut current, _) = load_or_init_profile(&data_root, &active_slot)?;

    current.schema_version = CURRENT_PROFILE_SCHEMA_VERSION;
    current.settings = settings;
    if let Some(next_state) = state {
        current.state = next_state;
    }
    if let Some(next_os) = os_specific {
        current.os_specific = next_os;
    }

    let profile_dir = profile_dir_for(&data_root, &active_slot);
    save_profile_to_dir(&profile_dir, &current, create_backup.unwrap_or(false))?;

    Ok(ActiveConfigProfileResponse {
        slot_name: active_slot,
        profile_path: clean_verbatim_path(&profile_dir.join(PROFILE_FILE).to_string_lossy()),
        schema_version: current.schema_version,
        settings: current.settings,
        state: current.state,
        os_specific: current.os_specific,
        migrated_from_legacy: false,
    })
}

#[tauri::command]
pub fn switch_config_profile(
    app_handle: tauri::AppHandle<tauri::Wry>,
    slot_name: String,
) -> Result<ActiveConfigProfileResponse, String> {
    let data_root = resolve_user_data_root(&app_handle)?;
    let valid = write_active_slot_name(&data_root, &slot_name)?;
    let (data, migrated) = load_or_init_profile(&data_root, &valid)?;
    let profile_path = profile_dir_for(&data_root, &valid).join(PROFILE_FILE);

    Ok(ActiveConfigProfileResponse {
        slot_name: valid,
        profile_path: clean_verbatim_path(&profile_path.to_string_lossy()),
        schema_version: data.schema_version,
        settings: data.settings,
        state: data.state,
        os_specific: data.os_specific,
        migrated_from_legacy: migrated,
    })
}

#[tauri::command]
pub fn create_config_profile(
    app_handle: tauri::AppHandle<tauri::Wry>,
    slot_name: String,
    copy_from_active: Option<bool>,
) -> Result<ConfigProfileListResponse, String> {
    let data_root = resolve_user_data_root(&app_handle)?;
    let valid = sanitize_slot_name(&slot_name)?;
    let target_dir = profile_dir_for(&data_root, &valid);
    if target_dir.join(PROFILE_FILE).exists() {
        return Err(format!("Profile slot '{valid}' already exists."));
    }

    let data = if copy_from_active.unwrap_or(true) {
        let active = read_active_slot_name(&data_root);
        let (active_data, _) = load_or_init_profile(&data_root, &active)?;
        active_data
    } else {
        ConfigProfileData::default()
    };

    save_profile_to_dir(&target_dir, &data, false)?;
    list_config_profiles(app_handle)
}

#[tauri::command]
pub fn delete_config_profile(
    app_handle: tauri::AppHandle<tauri::Wry>,
    slot_name: String,
) -> Result<ConfigProfileListResponse, String> {
    let data_root = resolve_user_data_root(&app_handle)?;
    let valid = sanitize_slot_name(&slot_name)?;
    if valid == DEFAULT_SLOT_NAME {
        return Err("Cannot delete the 'default' profile slot.".to_string());
    }
    let active = read_active_slot_name(&data_root);
    if valid == active {
        return Err("Cannot delete the currently active profile slot.".to_string());
    }
    let target_dir = profile_dir_for(&data_root, &valid);
    if target_dir.exists() {
        fs::remove_dir_all(&target_dir)
            .map_err(|e| format!("Failed to delete profile slot '{valid}': {e}"))?;
    }
    list_config_profiles(app_handle)
}

#[tauri::command]
pub fn restore_config_profile_backup(
    app_handle: tauri::AppHandle<tauri::Wry>,
    slot_name: Option<String>,
) -> Result<ActiveConfigProfileResponse, String> {
    let data_root = resolve_user_data_root(&app_handle)?;
    let target_slot = match slot_name {
        Some(name) => sanitize_slot_name(&name)?,
        None => read_active_slot_name(&data_root),
    };
    let profile_dir = profile_dir_for(&data_root, &target_slot);
    let backup_path = profile_dir.join(PROFILE_BACKUP_FILE);
    if !backup_path.exists() {
        return Err(format!("No backup found for slot '{target_slot}'."));
    }

    let backup_raw =
        fs::read_to_string(&backup_path).map_err(|e| format!("Failed to read backup file: {e}"))?;
    let restored = parse_profile_toml(&backup_raw)?;
    save_profile_to_dir(&profile_dir, &restored, false)?;

    Ok(ActiveConfigProfileResponse {
        slot_name: target_slot,
        profile_path: clean_verbatim_path(&profile_dir.join(PROFILE_FILE).to_string_lossy()),
        schema_version: restored.schema_version,
        settings: restored.settings,
        state: restored.state,
        os_specific: restored.os_specific,
        migrated_from_legacy: false,
    })
}

pub fn export_profile_zip_to_path(
    data_root: &Path,
    slot_name: &str,
    output_path: &Path,
) -> Result<String, String> {
    let valid = sanitize_slot_name(slot_name)?;
    let (data, _) = load_or_init_profile(data_root, &valid)?;
    let serialized = toml::to_string_pretty(&data)
        .map_err(|e| format!("Failed to serialize profile.toml: {e}"))?;

    if let Some(parent) = output_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create output directory: {e}"))?;
    }
    let file =
        fs::File::create(output_path).map_err(|e| format!("Failed to create export ZIP: {e}"))?;
    let mut zip_writer = zip::ZipWriter::new(file);
    let options = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);

    let manifest = serde_json::json!({
        "format": "nanai-config-profile",
        "schema_version": data.schema_version,
        "slot_name": valid,
    });
    let manifest_bytes = serde_json::to_vec_pretty(&manifest)
        .map_err(|e| format!("Failed to serialize manifest.json: {e}"))?;

    zip_writer
        .start_file("manifest.json", options)
        .map_err(|e| format!("Failed to write manifest.json to ZIP: {e}"))?;
    zip_writer
        .write_all(&manifest_bytes)
        .map_err(|e| format!("Failed to write manifest.json bytes: {e}"))?;

    zip_writer
        .start_file(PROFILE_FILE, options)
        .map_err(|e| format!("Failed to write profile.toml to ZIP: {e}"))?;
    zip_writer
        .write_all(serialized.as_bytes())
        .map_err(|e| format!("Failed to write profile.toml bytes: {e}"))?;

    let schedules_path = data_root.join("schedules.json");
    if schedules_path.is_file()
        && let Ok(schedules_bytes) = fs::read(&schedules_path)
    {
        zip_writer
            .start_file("schedules.json", options)
            .map_err(|e| format!("Failed to write schedules.json to ZIP: {e}"))?;
        zip_writer
            .write_all(&schedules_bytes)
            .map_err(|e| format!("Failed to write schedules.json bytes: {e}"))?;
    }

    zip_writer
        .finish()
        .map_err(|e| format!("Failed to finalize export ZIP: {e}"))?;

    Ok(clean_verbatim_path(&output_path.to_string_lossy()))
}

pub fn import_profile_zip_from_path(
    data_root: &Path,
    zip_path: &Path,
    target_slot_name: &str,
) -> Result<ImportProfileResult, String> {
    let valid_slot = sanitize_slot_name(target_slot_name)?;
    let file = fs::File::open(zip_path).map_err(|e| format!("Failed to open import ZIP: {e}"))?;
    let mut archive =
        zip::ZipArchive::new(file).map_err(|e| format!("Invalid ZIP archive: {e}"))?;

    let mut source_files = Vec::new();
    let mut warnings = Vec::new();
    let (data, migrated_from) = if let Ok(mut entry) = archive.by_name(PROFILE_FILE) {
        let mut raw = String::new();
        entry
            .read_to_string(&mut raw)
            .map_err(|e| format!("Failed to read profile.toml from ZIP: {e}"))?;
        source_files.push(format!(
            "{}:{PROFILE_FILE}",
            clean_verbatim_path(&zip_path.to_string_lossy())
        ));
        (parse_profile_toml(&raw)?, "nanai-profile-zip".to_string())
    } else if let Ok(mut legacy) = archive.by_name("config.local.toml") {
        let mut raw = String::new();
        legacy
            .read_to_string(&mut raw)
            .map_err(|e| format!("Failed to read config.local.toml from ZIP: {e}"))?;
        source_files.push(format!(
            "{}:config.local.toml",
            clean_verbatim_path(&zip_path.to_string_lossy())
        ));
        let mut imported = ConfigProfileData::default();
        if let Ok(toml::Value::Table(root)) = toml::from_str::<toml::Value>(&raw)
            && let Some(toml::Value::Table(state_tbl)) = root.get("state")
            && let Ok(serde_json::Value::Object(json_state)) = serde_json::to_value(state_tbl)
        {
            imported.state = json_state;
        }
        warnings.push("Imported legacy config.local.toml as schema v1 profile.".to_string());
        (imported, "legacy-config-toml".to_string())
    } else {
        return Err("ZIP does not contain profile.toml or config.local.toml.".to_string());
    };

    let target_dir = profile_dir_for(data_root, &valid_slot);
    save_profile_to_dir(&target_dir, &data, target_dir.join(PROFILE_FILE).exists())?;

    if let Ok(mut schedules_entry) = archive.by_name("schedules.json") {
        let mut schedules_raw = String::new();
        if schedules_entry.read_to_string(&mut schedules_raw).is_ok() {
            let schedules_dst = data_root.join("schedules.json");
            if schedules_dst.is_file() {
                let bak = data_root.join("schedules.json.bak");
                let _ = fs::copy(&schedules_dst, &bak);
            }
            let _ = fs::write(&schedules_dst, schedules_raw);
            source_files.push(format!(
                "{}:schedules.json",
                clean_verbatim_path(&zip_path.to_string_lossy())
            ));
        }
    }

    Ok(ImportProfileResult {
        slot_name: valid_slot,
        migrated_from,
        source_files,
        warnings,
    })
}

#[tauri::command]
pub fn export_config_profile_zip(
    app_handle: tauri::AppHandle<tauri::Wry>,
    slot_name: Option<String>,
    output_path: String,
) -> Result<String, String> {
    let data_root = resolve_user_data_root(&app_handle)?;
    let target_slot = match slot_name {
        Some(name) => sanitize_slot_name(&name)?,
        None => read_active_slot_name(&data_root),
    };
    export_profile_zip_to_path(&data_root, &target_slot, Path::new(output_path.trim()))
}

#[tauri::command]
pub fn import_config_profile_zip(
    app_handle: tauri::AppHandle<tauri::Wry>,
    zip_path: String,
    target_slot_name: String,
) -> Result<ImportProfileResult, String> {
    let data_root = resolve_user_data_root(&app_handle)?;
    import_profile_zip_from_path(&data_root, Path::new(zip_path.trim()), &target_slot_name)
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
        let dir = std::env::temp_dir().join(format!("nanai_profile_test_{name}_{nanos}"));
        let _ = fs::create_dir_all(&dir);
        dir
    }

    #[test]
    fn sanitize_slot_name_rejects_empty_and_sanitizes_symbols() {
        assert!(sanitize_slot_name("   ").is_err());
        assert!(sanitize_slot_name("../..").is_err());
        assert_eq!(
            sanitize_slot_name("ssp imported!").unwrap(),
            "ssp_imported_"
        );
        assert_eq!(sanitize_slot_name("android-sync").unwrap(), "android-sync");
    }

    #[test]
    fn profile_backup_and_restore_roundtrip() {
        let root = temp_dir("backup_restore");
        let dir = profile_dir_for(&root, "default");

        let mut initial = ConfigProfileData::default();
        initial
            .settings
            .insert("shellScale".to_string(), serde_json::json!(120));
        save_profile_to_dir(&dir, &initial, false).unwrap();

        let mut updated = initial.clone();
        updated
            .settings
            .insert("shellScale".to_string(), serde_json::json!(80));
        save_profile_to_dir(&dir, &updated, true).unwrap();

        let backup_raw = fs::read_to_string(dir.join(PROFILE_BACKUP_FILE)).unwrap();
        let restored = parse_profile_toml(&backup_raw).unwrap();
        assert_eq!(restored.settings.get("shellScale").unwrap(), 120);

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn export_and_import_zip_roundtrip() {
        let root = temp_dir("zip_roundtrip");
        let dir = profile_dir_for(&root, "work");
        let mut data = ConfigProfileData::default();
        data.settings
            .insert("balloonTheme".to_string(), serde_json::json!("nam"));
        data.state
            .insert("last_ghost".to_string(), serde_json::json!("mock_nanai"));
        data.os_specific.insert(
            "desktop".to_string(),
            serde_json::json!({ "alwaysOnTop": true }),
        );
        save_profile_to_dir(&dir, &data, false).unwrap();
        fs::write(root.join("schedules.json"), "[{\"title\":\"test\"}]").unwrap();

        let zip_path = root.join("work_export.zip");
        export_profile_zip_to_path(&root, "work", &zip_path).unwrap();
        assert!(zip_path.exists());

        fs::write(root.join("schedules.json"), "[]").unwrap();
        let result = import_profile_zip_from_path(&root, &zip_path, "imported").unwrap();
        assert_eq!(result.slot_name, "imported");
        assert_eq!(result.source_files.len(), 2);
        assert!(root.join("schedules.json.bak").exists());

        let (loaded, _) = load_or_init_profile(&root, "imported").unwrap();
        assert_eq!(loaded.settings.get("balloonTheme").unwrap(), "nam");
        assert_eq!(loaded.state.get("last_ghost").unwrap(), "mock_nanai");
        assert_eq!(
            loaded.os_specific.get("desktop").unwrap()["alwaysOnTop"],
            true
        );

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn save_profile_to_dir_writes_and_updates_setting_txt_files() {
        let root = temp_dir("save_setting_txt");
        let dir = profile_dir_for(&root, "default");

        let mut data = ConfigProfileData::default();
        data.settings
            .insert("userName".to_string(), serde_json::json!("Alice"));
        data.settings
            .insert("shellScale".to_string(), serde_json::json!(120));
        data.settings.insert(
            "proxyUrl".to_string(),
            serde_json::json!("http://localhost:8888"),
        );
        data.state
            .insert("last_ghost".to_string(), serde_json::json!("nanai"));

        save_profile_to_dir(&dir, &data, false).unwrap();

        let setting_dir = dir.join(SETTING_DIR);
        let general = fs::read_to_string(setting_dir.join("general.txt")).unwrap();
        let ghost = fs::read_to_string(setting_dir.join("ghost.txt")).unwrap();
        let ssp = fs::read_to_string(setting_dir.join("ssp.txt")).unwrap();

        assert!(general.contains("user_name,Alice"));
        assert!(ghost.contains("last_ghost,nanai"));
        assert!(ghost.contains("shell_scale,120"));
        assert!(ssp.contains("proxy,http://localhost:8888"));
        assert!(!setting_dir.join("general.txt.bak").exists());

        data.settings.remove("userName");
        data.settings
            .insert("shellScale".to_string(), serde_json::json!(150));
        save_profile_to_dir(&dir, &data, false).unwrap();

        let general_after = fs::read_to_string(setting_dir.join("general.txt")).unwrap();
        let ghost_after = fs::read_to_string(setting_dir.join("ghost.txt")).unwrap();
        assert!(!general_after.contains("user_name,"));
        assert!(ghost_after.contains("shell_scale,150"));
        assert!(!ghost_after.contains("shell_scale,120"));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn load_or_init_profile_overlays_direct_setting_txt_edits() {
        let root = temp_dir("load_overlay_setting_txt");
        let dir = profile_dir_for(&root, "default");

        let mut initial = ConfigProfileData::default();
        initial
            .settings
            .insert("userName".to_string(), serde_json::json!("InitialUser"));
        initial
            .settings
            .insert("shellScale".to_string(), serde_json::json!(100));
        initial
            .settings
            .insert("customUnmapped".to_string(), serde_json::json!("keep_me"));
        initial
            .state
            .insert("last_ghost".to_string(), serde_json::json!("initial_ghost"));
        save_profile_to_dir(&dir, &initial, false).unwrap();

        let setting_dir = dir.join(SETTING_DIR);
        fs::write(
            setting_dir.join("general.txt"),
            "user_name,EditedOnDisk\nalways_utf8_charset,1\n",
        )
        .unwrap();
        fs::write(
            setting_dir.join("ghost.txt"),
            "last_ghost,edited_ghost\nshell_scale,175\n",
        )
        .unwrap();
        fs::write(
            setting_dir.join("ssp.txt"),
            "proxy,http://127.0.0.1:9999\nfake_materia_mutex,1\n",
        )
        .unwrap();

        let (loaded, migrated) = load_or_init_profile(&root, "default").unwrap();
        assert!(!migrated);
        assert_eq!(loaded.settings.get("userName").unwrap(), "EditedOnDisk");
        assert_eq!(loaded.settings.get("alwaysUtf8Charset").unwrap(), true);
        assert_eq!(loaded.settings.get("shellScale").unwrap(), 175);
        assert_eq!(
            loaded.settings.get("proxyUrl").unwrap(),
            "http://127.0.0.1:9999"
        );
        assert_eq!(loaded.settings.get("fakeMateriaMutex").unwrap(), true);
        assert_eq!(loaded.settings.get("customUnmapped").unwrap(), "keep_me");
        assert_eq!(loaded.state.get("last_ghost").unwrap(), "edited_ghost");

        let _ = fs::remove_dir_all(&root);
    }
}
