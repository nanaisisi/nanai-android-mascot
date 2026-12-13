//! ゴーストディレクトリ並列スキャン処理

use super::super::date::{compute_ghost_dates, format_system_time};
use super::super::shell::scan_shells_from_ghost_metadata;
use super::filter::{parse_developer_options, should_skip_directory};
use super::manifest::parse_ghost_manifest;
use super::types::ScanResult;
use crate::common::models::GhostInfo;
use crate::common::state::AppState;
use crate::resolve_asset_path;
use tauri::Manager;

fn collect_ghost_candidate_dirs(
    scan_dir: &std::path::Path,
    depth: usize,
    out: &mut Vec<(std::path::PathBuf, String)>,
) {
    let Ok(entries) = std::fs::read_dir(scan_dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let dir_name = entry.file_name().to_string_lossy().to_string();
        if dir_name.starts_with('.') {
            continue;
        }
        let is_ghost_dir = path.join("ghost").is_dir()
            || path.join("descript.txt").is_file()
            || path.join("install.txt").is_file();
        if is_ghost_dir {
            out.push((path, dir_name));
        } else if depth < 2 {
            collect_ghost_candidate_dirs(&path, depth + 1, out);
        }
    }
}

#[tauri::command]
pub async fn scan_ghost_directory(
    _state: tauri::State<'_, AppState>,
    ghost_dir: String,
    app_handle: tauri::AppHandle,
) -> Result<ScanResult, String> {
    let ghost_path = resolve_asset_path(&ghost_dir, &app_handle)?;

    println!("🔍 Input path: {}", ghost_dir);
    println!("🔍 Resolved absolute path: {:?}", ghost_path);

    let mut paths_to_scan = Vec::new();
    for base in crate::common::paths::collect_user_data_roots(&app_handle) {
        let user_ghost_dir = base.join("userData").join("ghost");
        if user_ghost_dir.exists() && !paths_to_scan.contains(&user_ghost_dir) {
            paths_to_scan.push(user_ghost_dir);
        }
        let alt_user_ghost_dir = base.join("ghost");
        if alt_user_ghost_dir.exists() && !paths_to_scan.contains(&alt_user_ghost_dir) {
            paths_to_scan.push(alt_user_ghost_dir);
        }
    }
    if !paths_to_scan.contains(&ghost_path) {
        paths_to_scan.push(ghost_path.clone());
    }

    // ディレクトリ走査対象のゴーストフォルダ候補を収集（カテゴリ用サブフォルダも最大2階層まで再帰探索）
    let mut candidate_dirs = Vec::new();
    for scan_dir in paths_to_scan {
        collect_ghost_candidate_dirs(&scan_dir, 0, &mut candidate_dirs);
    }

    // 各ゴーストディレクトリの解析を tokio::task::JoinSet により非同期並列実行
    let mut join_set = tokio::task::JoinSet::new();
    for (path, dir_name) in candidate_dirs {
        join_set.spawn_blocking(move || {
            if should_skip_directory(&path) {
                println!("🚫 Skipping ghost directory with ignore file: {:?}", path);
                return None;
            }

            parse_developer_options(&path);

            let manifest = parse_ghost_manifest(&path, &dir_name);
            let (install_date, update_date) = compute_ghost_dates(&path);
            let dau_path = path.join("updates2.dau");

            let update_result = if dau_path.exists() {
                Some("OK(0)".to_string())
            } else {
                Some("-".to_string())
            };

            let shells = scan_shells_from_ghost_metadata(&path);

            Some(GhostInfo {
                assets: crate::ghost::scan::assets::discover_ghost_assets(&path),
                name: manifest.display_name().to_string(),
                version: manifest.version().map(ToString::to_string),
                path: path.to_string_lossy().to_string(),
                sakura_name: manifest.sakura_name().map(ToString::to_string),
                kero_name: manifest.kero_name().map(ToString::to_string),
                num_characters: manifest.num_characters(),
                shiori: manifest.shiori().map(ToString::to_string),
                makoto: manifest.makoto().map(ToString::to_string),
                craftman: manifest.craftman().map(ToString::to_string),
                craftman_url: manifest.craftman_url().map(ToString::to_string),
                license: manifest.license().map(ToString::to_string),
                install_kind: None,
                shells,
                group: manifest.group().map(ToString::to_string),
                install_date,
                update_date,
                update_result,
                recommended_balloon: manifest.recommended_balloon().map(ToString::to_string),
                recommended_balloon_path: manifest
                    .recommended_balloon_path()
                    .map(ToString::to_string),
                default_balloon_path: manifest.default_balloon_path().map(ToString::to_string),
                balloon_defaultsurface: manifest.balloon_defaultsurface(),
                sakura_balloon_defaultsurface: manifest.sakura_balloon_defaultsurface(),
                kero_balloon_defaultsurface: manifest.kero_balloon_defaultsurface(),
                char_balloon_defaultsurfaces: manifest.char_balloon_defaultsurfaces().clone(),
                char_seriko_defaultsurfaces: manifest.char_seriko_defaultsurfaces().clone(),
                shiori_version: manifest.shiori_version().map(ToString::to_string),
                shiori_cache: manifest.shiori_cache().map(ToString::to_string),
                shiori_encoding: manifest.shiori_encoding().map(ToString::to_string),
                shiori_forceencoding: manifest.shiori_forceencoding().map(ToString::to_string),
                shiori_escape_unknown: manifest.shiori_escape_unknown().map(ToString::to_string),
                shiori_logo_file: manifest.shiori_logo_file().map(ToString::to_string),
                shiori_logo_align: manifest.shiori_logo_align().map(ToString::to_string),
                shiori_logo_x: manifest.shiori_logo_x(),
                shiori_logo_y: manifest.shiori_logo_y(),
                dont_need_onmousemove: manifest.dont_need_onmousemove(),
                dont_need_bind: manifest.dont_need_bind(),
                dont_need_seriko_talk: manifest.dont_need_seriko_talk(),
                name_allowoverride: manifest.name_allowoverride(),
            })
        });
    }

    let mut ghosts = Vec::new();
    let mut scanned_names = std::collections::HashSet::new();

    while let Some(res) = join_set.join_next().await {
        if let Ok(Some(ghost_info)) = res
            && !scanned_names.contains(&ghost_info.name)
        {
            scanned_names.insert(ghost_info.name.clone());
            ghosts.push(ghost_info);
        }
    }

    // 名前順で決定論的にソート
    ghosts.sort_by(|a, b| a.name.cmp(&b.name));

    if ghosts.is_empty() {
        let mock_nanai_path = ghost_path.join("mock_nanai");
        if mock_nanai_path.exists() {
            let shells = scan_shells_from_ghost_metadata(&mock_nanai_path);
            let (install_date, update_date) = if let Ok(meta) = std::fs::metadata(&mock_nanai_path)
            {
                let modified = meta.modified().ok().and_then(format_system_time);
                let created = meta.created().ok().and_then(format_system_time);
                (created.or(modified.clone()), modified)
            } else {
                (None, None)
            };
            ghosts.push(GhostInfo {
                assets: Default::default(),
                name: "mock_nanai".to_string(),
                version: Some("1.0.0".to_string()),
                path: mock_nanai_path.to_string_lossy().to_string(),
                sakura_name: Some("なない".to_string()),
                kero_name: None,
                num_characters: 1,
                shiori: None,
                makoto: None,
                craftman: None,
                craftman_url: None,
                license: None,
                install_kind: None,
                shells,
                group: None,
                install_date,
                update_date,
                update_result: Some("OK(0)".to_string()),
                recommended_balloon: Some("default".to_string()),
                recommended_balloon_path: None,
                default_balloon_path: None,
                balloon_defaultsurface: None,
                sakura_balloon_defaultsurface: None,
                kero_balloon_defaultsurface: None,
                char_balloon_defaultsurfaces: std::collections::BTreeMap::new(),
                char_seriko_defaultsurfaces: std::collections::BTreeMap::new(),
                shiori_version: None,
                shiori_cache: None,
                shiori_encoding: None,
                shiori_forceencoding: None,
                shiori_escape_unknown: None,
                shiori_logo_file: None,
                shiori_logo_align: None,
                shiori_logo_x: None,
                shiori_logo_y: None,
                dont_need_onmousemove: false,
                dont_need_bind: false,
                dont_need_seriko_talk: false,
                name_allowoverride: true,
            });
        }
    }

    let result = ScanResult::new(ghosts, ghost_path.to_string_lossy().to_string(), ghost_dir);

    println!("📊 Scan completed: {} ghosts found", result.ghosts().len());

    Ok(result)
}
