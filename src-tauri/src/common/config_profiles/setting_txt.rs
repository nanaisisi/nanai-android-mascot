//! `setting/*.txt`（`general.txt` / `ghost.txt` / `ssp.txt`）とプロファイル項目間の相互変換ヘルパー。

use crate::common::paths::clean_verbatim_path;
use nanai_vfs::open_shift_jis_file;
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub(crate) enum OutputFile {
    General,
    Ghost,
    Ssp,
}

impl OutputFile {
    pub(crate) fn file_name(self) -> &'static str {
        match self {
            Self::General => "general.txt",
            Self::Ghost => "ghost.txt",
            Self::Ssp => "ssp.txt",
        }
    }
}

#[derive(Clone, Copy)]
pub(crate) enum TargetSection {
    Settings,
    State,
}

#[derive(Clone, Copy)]
pub(crate) enum ValueKind {
    String,
    Integer,
    Boolean,
}

pub(crate) struct KeyMapping {
    pub(crate) ssp_aliases: &'static [&'static str],
    pub(crate) export_key: &'static str,
    pub(crate) output_file: OutputFile,
    pub(crate) section: TargetSection,
    pub(crate) target_key: &'static str,
    pub(crate) kind: ValueKind,
}

pub(crate) const KEY_MAPPINGS: &[KeyMapping] = &[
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

pub(crate) fn read_text_auto(path: &Path) -> Result<String, String> {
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

#[derive(Clone, Copy)]
pub(crate) struct SettingWriteOptions {
    pub(crate) create_backup: bool,
    pub(crate) write_empty_files: bool,
    pub(crate) remove_absent_keys: bool,
}

fn collect_mapped_keys_for_file(file_kind: OutputFile) -> Vec<&'static str> {
    let mut keys = Vec::new();
    for mapping in KEY_MAPPINGS {
        if mapping.output_file == file_kind {
            keys.extend_from_slice(mapping.ssp_aliases);
            keys.push(mapping.export_key);
        }
    }
    keys
}

fn merge_and_write_ssp_file(
    target_path: &Path,
    file_kind: OutputFile,
    updates: &[(&'static str, String)],
    options: SettingWriteOptions,
) -> Result<(), String> {
    let mut preserved_lines = Vec::new();
    let strip_keys: Vec<&str> = if options.remove_absent_keys {
        collect_mapped_keys_for_file(file_kind)
    } else {
        updates.iter().map(|(k, _)| *k).collect()
    };

    if target_path.is_file() {
        if options.create_backup {
            let bak_path = PathBuf::from(format!("{}.bak", target_path.display()));
            if !bak_path.exists() {
                let _ = fs::copy(target_path, &bak_path);
            }
        }
        if let Ok(existing) = read_text_auto(target_path) {
            for line in existing.lines() {
                let trimmed = line.trim();
                let key_opt = trimmed
                    .split_once(',')
                    .or_else(|| trimmed.split_once('='))
                    .map(|(k, _)| k.trim().to_ascii_lowercase());
                if let Some(k) = key_opt
                    && strip_keys.contains(&k.as_str())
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

pub(crate) fn apply_ssp_content_to_maps(
    content: &str,
    settings: &mut serde_json::Map<String, serde_json::Value>,
    state: &mut serde_json::Map<String, serde_json::Value>,
) -> usize {
    let mut applied = 0usize;
    for (k, v) in parse_ssp_kv_lines(content) {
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
            TargetSection::Settings => &mut *settings,
            TargetSection::State => &mut *state,
        };
        target_map.insert(mapping.target_key.to_string(), converted);
        applied += 1;
    }
    applied
}

pub(crate) fn write_setting_dir(
    setting_dir: &Path,
    settings: &serde_json::Map<String, serde_json::Value>,
    state: &serde_json::Map<String, serde_json::Value>,
    options: SettingWriteOptions,
) -> Result<(Vec<String>, usize), String> {
    fs::create_dir_all(setting_dir)
        .map_err(|e| format!("Failed to create setting directory: {e}"))?;

    let mut grouped: BTreeMap<OutputFile, Vec<(&'static str, String)>> = BTreeMap::new();
    let mut exported_keys = 0usize;

    for mapping in KEY_MAPPINGS {
        let source_map = match mapping.section {
            TargetSection::Settings => settings,
            TargetSection::State => state,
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
    for file_kind in [OutputFile::General, OutputFile::Ghost, OutputFile::Ssp] {
        let updates = grouped.get(&file_kind).map(Vec::as_slice).unwrap_or(&[]);
        if updates.is_empty() && !options.write_empty_files {
            continue;
        }
        let target_path = setting_dir.join(file_kind.file_name());
        merge_and_write_ssp_file(&target_path, file_kind, updates, options)?;
        exported_files.push(clean_verbatim_path(&target_path.to_string_lossy()));
    }

    Ok((exported_files, exported_keys))
}

/// プロファイルディレクトリ配下の `setting/{general,ghost,ssp}.txt` へ設定を直接書き出す。
pub(crate) fn write_profile_setting_dir(
    setting_dir: &Path,
    settings: &serde_json::Map<String, serde_json::Value>,
    state: &serde_json::Map<String, serde_json::Value>,
) -> Result<(), String> {
    write_setting_dir(
        setting_dir,
        settings,
        state,
        SettingWriteOptions {
            create_backup: false,
            write_empty_files: true,
            remove_absent_keys: true,
        },
    )?;
    Ok(())
}

/// プロファイルディレクトリ配下の `setting/{general,ghost,ssp}.txt` を読み込み、
/// `KEY_MAPPINGS` に一致するキーを `settings` / `state` へオーバーレイする。
pub(crate) fn overlay_profile_setting_dir(
    setting_dir: &Path,
    settings: &mut serde_json::Map<String, serde_json::Value>,
    state: &mut serde_json::Map<String, serde_json::Value>,
) -> Result<usize, String> {
    if !setting_dir.is_dir() {
        return Ok(0);
    }
    let mut applied = 0usize;
    for file_kind in [OutputFile::General, OutputFile::Ghost, OutputFile::Ssp] {
        let path = setting_dir.join(file_kind.file_name());
        if !path.is_file() {
            continue;
        }
        let content = read_text_auto(&path)?;
        applied += apply_ssp_content_to_maps(&content, settings, state);
    }
    Ok(applied)
}
