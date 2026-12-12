use super::super::types::{BundledResourceTarget, InstallInspectionResult};
use super::resource_resolver::resolve_bundled_resources_config;
use crate::commands::install::resolve_asset_path;
use crate::commands::install::utils::*;
use crate::ui_adapter::update::InstallResourceConfig;

pub fn normalize_install_kind(raw: Option<&str>) -> String {
    raw.map(|s| {
        let first = s.split(',').next().unwrap_or(s).trim().to_lowercase();
        let trimmed = first.split(" with ").next().unwrap_or(&first).trim();
        match trimmed {
            "calendar" | "calendar skin" => "calendar.skin".to_string(),
            "calendar plugin" => "calendar.plugin".to_string(),
            other => other.to_string(),
        }
    })
    .filter(|s| !s.is_empty())
    .unwrap_or_else(|| "ghost".to_string())
}

pub fn inspect_zip_archive<R: std::io::Read + std::io::Seek>(
    zip: &mut zip::ZipArchive<R>,
    fallback_name: &str,
    app_handle: &tauri::AppHandle,
) -> Result<InstallInspectionResult, String> {
    let mut best_install_idx: Option<(usize, usize)> = None;
    let mut best_descript_idx: Option<(usize, usize)> = None;

    for i in 0..zip.len() {
        if let Ok(entry) = zip.by_index(i) {
            let decoded_name = decode_zip_entry_name(entry.name_raw());
            let name = decoded_name.replace('\\', "/");
            let lower = name.to_lowercase();
            let depth = lower.matches('/').count();

            if lower == "install.txt" || lower.ends_with("/install.txt") {
                if best_install_idx.is_none_or(|(best_depth, _)| depth < best_depth) {
                    best_install_idx = Some((depth, i));
                }
            } else if lower == "descript.txt" || lower.ends_with("/descript.txt") {
                let prio = if lower.ends_with("ghost/master/descript.txt") {
                    0
                } else {
                    1 + depth
                };
                if best_descript_idx.is_none_or(|(best_prio, _)| prio < best_prio) {
                    best_descript_idx = Some((prio, i));
                }
            }
        }
    }

    let mut ghost_name = String::new();
    let mut root_prefix = String::new();
    let mut install_type: Option<String> = None;
    let mut install_directory: Option<String> = None;
    let mut accept: Option<String> = None;
    let mut bootghost: Option<String> = None;
    let mut refresh = false;
    let mut refresh_undelete_mask: Vec<String> = Vec::new();
    let mut bundled_resources_config: Vec<InstallResourceConfig> = Vec::new();

    if let Some((_, idx)) = best_install_idx
        && let Ok(mut entry) = zip.by_index(idx)
    {
        let name = decode_zip_entry_name(entry.name_raw()).replace('\\', "/");
        if let Some(slash_idx) = name.rfind('/') {
            root_prefix = name[..=slash_idx].to_string();
        }
        let map = parse_zip_entry_descript(&mut entry);

        if let Some(val) = map.get("name") {
            ghost_name = val.clone();
        }
        if let Some(val) = map.get("type") {
            install_type = Some(val.clone());
        }
        if let Some(val) = map.get("directory") {
            install_directory = Some(val.clone());
        }
        if let Some(val) = map.get("accept") {
            accept = Some(val.clone());
        }
        if let Some(val) = map.get("bootghost") {
            bootghost = Some(val.clone());
        }
        if let Some(val) = map.get("refresh") {
            refresh = val.trim() == "1";
        }
        if let Some(val) = map.get("refreshundeletemask") {
            refresh_undelete_mask = val
                .split(':')
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect();
        }

        bundled_resources_config = resolve_bundled_resources_config(&map);
    }

    if ghost_name.is_empty()
        && let Some((_, idx)) = best_descript_idx
        && let Ok(mut entry) = zip.by_index(idx)
    {
        let map = parse_zip_entry_descript(&mut entry);
        if let Some(val) = map.get("name") {
            ghost_name = val.clone();
        }
        if install_type.is_none()
            && let Some(val) = map.get("type")
        {
            install_type = Some(val.clone());
        }
    }

    if ghost_name.is_empty() {
        ghost_name = fallback_name.to_string();
    }

    let kind = normalize_install_kind(install_type.as_deref());
    if kind != "ghost"
        && kind != "balloon"
        && kind != "shell"
        && kind != "plugin"
        && kind != "headline"
        && kind != "supplement"
        && kind != "package"
        && kind != "calendar.skin"
        && kind != "calendar.plugin"
    {
        let label = install_type.unwrap_or_default();
        return Err(format!(
            "invalid type: install.txt type={label} ({kind}): サポートされていないアーカイブ種別です"
        ));
    }

    let raw_dir_name = install_directory
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(&ghost_name);
    let safe_dir_name = sanitize_dir_name(raw_dir_name);
    let alt_safe_name = sanitize_dir_name(&ghost_name);

    let target_base_str = match kind.as_str() {
        "balloon" => "assets/balloon",
        "shell" => "assets/shell",
        "plugin" => "assets/plugin",
        "headline" => "assets/headline",
        "calendar.skin" => "assets/calendar/skin",
        "calendar.plugin" => "assets/calendar/plugin",
        _ => "assets/ghost",
    };

    let mut bundled_resources = Vec::new();
    if kind == "ghost" || kind == "package" || kind == "shell" {
        for res_config in bundled_resources_config {
            let src_dir = res_config.source_directory().trim_matches('/').to_string();
            let dest_name = sanitize_dir_name(res_config.target_directory());
            if !src_dir.is_empty() && !dest_name.is_empty() {
                let base_path = match res_config.resource_type() {
                    "balloon" => resolve_asset_path("assets/balloon", app_handle).ok(),
                    "headline" => resolve_asset_path("assets/headline", app_handle).ok(),
                    "plugin" => resolve_asset_path("assets/plugin", app_handle).ok(),
                    "shell" => {
                        if kind == "ghost" {
                            resolve_asset_path("assets/ghost", app_handle)
                                .ok()
                                .map(|ghosts_base| {
                                    let ghost_dir = if ghosts_base.join(&alt_safe_name).exists() {
                                        ghosts_base.join(&alt_safe_name)
                                    } else {
                                        ghosts_base.join(&safe_dir_name)
                                    };
                                    ghost_dir.join("shell")
                                })
                        } else {
                            resolve_asset_path("assets/shell", app_handle).ok()
                        }
                    }
                    "calendar.skin" => resolve_asset_path("assets/calendar/skin", app_handle).ok(),
                    "calendar.plugin" => {
                        resolve_asset_path("assets/calendar/plugin", app_handle).ok()
                    }
                    _ => None,
                };

                if let Some(base) = base_path {
                    let dest = base.join(&dest_name);
                    std::fs::create_dir_all(&dest).ok();
                    bundled_resources.push(BundledResourceTarget::new(
                        format!("{src_dir}/"),
                        dest,
                        res_config.refresh(),
                        res_config.refresh_undelete_mask().to_vec(),
                    ));
                }
            }
        }
    }

    Ok(InstallInspectionResult::new(
        ghost_name,
        root_prefix,
        kind,
        target_base_str.to_string(),
        safe_dir_name,
        alt_safe_name,
        bundled_resources,
        accept,
        bootghost,
        refresh,
        refresh_undelete_mask,
    ))
}
