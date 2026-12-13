use crate::common::paths::{open_text_file, resolve_asset_path};
use crate::ui_adapter::shell::Descript;
use base64::Engine;
use std::collections::{BTreeMap, HashMap};
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex};

static BALLOON_SCAN_CACHE: LazyLock<Mutex<Option<Vec<BalloonInfo>>>> =
    LazyLock::new(|| Mutex::new(None));
static BALLOON_DIR_CACHE: LazyLock<Mutex<HashMap<String, PathBuf>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

/// バルーンスキャンキャッシュとディレクトリ解決キャッシュを一括無効化する
pub fn invalidate_balloon_cache() {
    if let Ok(mut scan_cache) = BALLOON_SCAN_CACHE.lock() {
        *scan_cache = None;
    }
    if let Ok(mut dir_cache) = BALLOON_DIR_CACHE.lock() {
        dir_cache.clear();
    }
}

fn update_balloon_scan_cache(result: &[BalloonInfo]) {
    if let Ok(mut scan_cache) = BALLOON_SCAN_CACHE.lock() {
        *scan_cache = Some(result.to_vec());
    }
    if let Ok(mut dir_cache) = BALLOON_DIR_CACHE.lock() {
        dir_cache.clear();
    }
}

pub fn balloon_descript_map(dir: &Path) -> BTreeMap<String, String> {
    let descript = dir.join("descript.txt");
    let path_str = descript.to_string_lossy();
    let clean_path = crate::common::paths::clean_verbatim_path(&path_str);
    let content = open_text_file(Path::new(&clean_path)).unwrap_or_default();
    let parsed = Descript::parse(&content);
    let mut map: BTreeMap<String, String> = parsed.properties().clone().into_iter().collect();
    if let Some(mi) = crate::ghost::scan::descript::read_metainfo_overlay(dir) {
        if let Some(name) = mi.name {
            map.insert("name".to_string(), name);
        }
        if let Some(author) = mi.author {
            map.insert("craftman".to_string(), author);
        }
        if let Some(version) = mi.version {
            map.insert("version".to_string(), version);
        }
        if let Some(license) = mi.license {
            map.insert("license".to_string(), license);
        }
        if let Some(homeurl) = mi.homeurl {
            map.insert("craftmanurl".to_string(), homeurl);
        }
    }
    map
}

#[derive(serde::Serialize, Clone)]
pub struct BalloonInfo {
    pub(crate) dir_name: String,
    pub(crate) name: String,
    pub(crate) descript: std::collections::BTreeMap<String, String>,
    pub(crate) thumbnail: Option<String>,
    pub(crate) readme: Option<String>,
}

#[allow(dead_code)]
impl BalloonInfo {
    pub fn dir_name(&self) -> &str {
        &self.dir_name
    }
    pub fn name(&self) -> &str {
        &self.name
    }
    pub fn descript(&self) -> &std::collections::BTreeMap<String, String> {
        &self.descript
    }
    pub fn thumbnail(&self) -> Option<&str> {
        self.thumbnail.as_deref()
    }
    pub fn readme(&self) -> Option<&str> {
        self.readme.as_deref()
    }
}

fn is_balloon_package_dir(path: &Path) -> bool {
    path.join("descript.txt").is_file()
        || path.join("balloons0.png").is_file()
        || path.join("balloons1.png").is_file()
        || path.join("balloonk0.png").is_file()
}

#[tauri::command]
pub fn scan_balloons(app_handle: tauri::AppHandle) -> Result<Vec<BalloonInfo>, String> {
    let mut balloons = Vec::new();
    let mut search_paths = vec!["assets/balloon".to_string(), "balloon".to_string()];

    for base in crate::common::paths::collect_user_data_roots(&app_handle) {
        search_paths.push(base.join("assets/balloon").to_string_lossy().into_owned());
        search_paths.push(base.join("balloon").to_string_lossy().into_owned());
        if !crate::common::paths::is_structured_data_root(&base) && base.is_dir() {
            search_paths.push(base.to_string_lossy().into_owned());
        }
    }

    if let Ok(res_dir) = app_handle.path().resource_dir() {
        search_paths.push(
            res_dir
                .join("assets/balloon")
                .to_string_lossy()
                .into_owned(),
        );
        search_paths.push(res_dir.join("balloon").to_string_lossy().into_owned());
    }

    let ghosts_root = resolve_asset_path("assets/ghost", &app_handle)
        .unwrap_or_else(|_| PathBuf::from("assets/ghost"));
    if let Ok(ghosts) = std::fs::read_dir(&ghosts_root) {
        for entry in ghosts.flatten() {
            let path = entry.path();
            if path.is_dir() {
                search_paths.push(path.join("balloon").to_string_lossy().into_owned());
                search_paths.push(
                    path.join("ghost")
                        .join("master")
                        .join("balloon")
                        .to_string_lossy()
                        .into_owned(),
                );
            }
        }
    }

    use tauri::Manager;
    let mut scanned_dirs = std::collections::HashSet::new();

    for base_dir in search_paths {
        if let Ok(resolved) = resolve_asset_path(&base_dir, &app_handle)
            && resolved.exists()
            && resolved.is_dir()
        {
            let mut candidates = Vec::new();
            crate::common::paths::collect_subdir_candidates(
                &resolved,
                0,
                2,
                &is_balloon_package_dir,
                &mut candidates,
            );
            for (path, dir_name) in candidates {
                if scanned_dirs.insert(dir_name.clone()) {
                    let descript = balloon_descript_map(&path);
                    let name = descript
                        .get("name")
                        .cloned()
                        .unwrap_or_else(|| dir_name.clone());

                    let thumbnail = read_balloon_thumbnail_from_dir(&path);
                    let readme = read_balloon_readme_from_dir(&path);

                    balloons.push(BalloonInfo {
                        dir_name,
                        name,
                        descript,
                        thumbnail,
                        readme,
                    });
                }
            }
        }
    }

    let mut unique = std::collections::HashMap::new();
    for b in balloons {
        unique.entry(b.dir_name.clone()).or_insert(b);
    }
    let mut result: Vec<_> = unique.into_values().collect();
    result.sort_by(|a, b| a.name.cmp(&b.name));

    update_balloon_scan_cache(&result);

    println!("🎉 [Balloon Scan] スキャン完了: 総数={}個", result.len());
    Ok(result)
}

pub fn read_balloon_readme_from_dir(dir: &Path) -> Option<String> {
    ["readme.txt", "Readme.txt", "README.TXT"]
        .iter()
        .find_map(|f| {
            let p = dir.join(f);
            if p.is_file() {
                open_text_file(&p).ok()
            } else {
                None
            }
        })
}

pub fn read_balloon_thumbnail_from_dir(dir: &Path) -> Option<String> {
    [
        ("thumbnail.png", "image/png"),
        ("thumbnail.jpg", "image/jpeg"),
        ("thumbnail.bmp", "image/bmp"),
    ]
    .iter()
    .find_map(|(f, mime)| {
        let p = dir.join(f);
        if p.is_file() {
            std::fs::read(&p).ok().map(|bytes| {
                format!(
                    "data:{};base64,{}",
                    mime,
                    base64::engine::general_purpose::STANDARD.encode(bytes)
                )
            })
        } else {
            None
        }
    })
}

#[tauri::command]
pub fn get_balloon_readme(
    name: String,
    app_handle: tauri::AppHandle,
) -> Result<Option<String>, String> {
    let dir = resolve_balloon_dir(&name, &app_handle)?;
    Ok(read_balloon_readme_from_dir(&dir))
}

#[tauri::command]
pub fn get_balloon_thumbnail(
    name: String,
    app_handle: tauri::AppHandle,
) -> Result<Option<String>, String> {
    let dir = resolve_balloon_dir(&name, &app_handle)?;
    Ok(read_balloon_thumbnail_from_dir(&dir))
}

fn resolve_candidate_balloon_dir(dir_name: &str, app_handle: &tauri::AppHandle) -> Option<PathBuf> {
    let mut bases = vec![
        format!("assets/balloon/{}", dir_name),
        format!("balloon/{}", dir_name),
    ];
    if let Ok(ghosts_root) = resolve_asset_path("assets/ghost", app_handle)
        && let Ok(ghosts) = std::fs::read_dir(&ghosts_root)
    {
        for entry in ghosts.flatten() {
            let path = entry.path();
            if path.is_dir() {
                bases.push(
                    path.join("balloon")
                        .join(dir_name)
                        .to_string_lossy()
                        .into_owned(),
                );
                bases.push(
                    path.join("ghost")
                        .join("master")
                        .join("balloon")
                        .join(dir_name)
                        .to_string_lossy()
                        .into_owned(),
                );
            }
        }
    } else if let Ok(ghosts) = std::fs::read_dir("assets/ghost") {
        for entry in ghosts.flatten() {
            let path = entry.path();
            if path.is_dir() {
                bases.push(
                    path.join("balloon")
                        .join(dir_name)
                        .to_string_lossy()
                        .into_owned(),
                );
                bases.push(
                    path.join("ghost")
                        .join("master")
                        .join("balloon")
                        .join(dir_name)
                        .to_string_lossy()
                        .into_owned(),
                );
            }
        }
    }
    for base in &bases {
        let direct = PathBuf::from(base);
        if direct.is_dir() {
            return Some(direct);
        }
        if let Ok(resolved) = resolve_asset_path(base, app_handle)
            && resolved.is_dir()
        {
            return Some(resolved);
        }
    }

    // 追加外部フォルダやカテゴリ用サブフォルダ (最大2階層) 配下のバルーンも探索
    let mut extra_roots = vec![];
    for root in crate::common::paths::collect_user_data_roots(app_handle) {
        extra_roots.push(root.join("userData").join("balloon"));
        extra_roots.push(root.join("balloon"));
        if !crate::common::paths::is_structured_data_root(&root) && root.is_dir() {
            extra_roots.push(root);
        }
    }
    if let Ok(resolved_root) = resolve_asset_path("assets/balloon", app_handle) {
        extra_roots.push(resolved_root);
    }
    for root in extra_roots {
        if !root.is_dir() {
            continue;
        }
        let mut candidates = Vec::new();
        crate::common::paths::collect_subdir_candidates(
            &root,
            0,
            2,
            &is_balloon_package_dir,
            &mut candidates,
        );
        if let Some((found, _)) = candidates
            .into_iter()
            .find(|(_, leaf)| leaf.eq_ignore_ascii_case(dir_name))
        {
            return Some(found);
        }
    }
    None
}

pub fn resolve_balloon_dir(name: &str, app_handle: &tauri::AppHandle) -> Result<PathBuf, String> {
    let effective_name = if name.is_empty() || name.eq_ignore_ascii_case("default") {
        "nam"
    } else {
        name
    };
    let norm_target = effective_name.trim().to_lowercase();

    if let Ok(dir_cache) = BALLOON_DIR_CACHE.lock()
        && let Some(cached) = dir_cache.get(&norm_target)
        && cached.is_dir()
    {
        return Ok(cached.clone());
    }

    let cache_and_return = |resolved: PathBuf| -> Result<PathBuf, String> {
        if let Ok(mut dir_cache) = BALLOON_DIR_CACHE.lock() {
            dir_cache.insert(norm_target.clone(), resolved.clone());
        }
        Ok(resolved)
    };

    if let Some(resolved) = resolve_candidate_balloon_dir(effective_name, app_handle) {
        return cache_and_return(resolved);
    }

    let cached_scan = BALLOON_SCAN_CACHE
        .lock()
        .ok()
        .and_then(|guard| guard.clone());
    let scanned_opt = cached_scan.or_else(|| scan_balloons(app_handle.clone()).ok());
    if let Some(ref scanned) = scanned_opt {
        for b in scanned {
            let b_dir = b.dir_name.trim().to_lowercase();
            let b_name = b.name.trim().to_lowercase();
            if (b_dir == norm_target || b_name == norm_target)
                && let Some(resolved) = resolve_candidate_balloon_dir(&b.dir_name, app_handle)
            {
                return cache_and_return(resolved);
            }
        }
        for b in scanned {
            let b_dir = b.dir_name.trim().to_lowercase();
            let b_name = b.name.trim().to_lowercase();
            if (b_dir.contains(&norm_target)
                || norm_target.contains(&b_dir)
                || b_name.contains(&norm_target))
                && let Some(resolved) = resolve_candidate_balloon_dir(&b.dir_name, app_handle)
            {
                return cache_and_return(resolved);
            }
        }
    }

    let search_bases = vec![
        format!("assets/balloon/{}", effective_name),
        format!("balloon/{}", effective_name),
        "assets/balloon/nam".to_string(),
        "assets/balloon/default".to_string(),
    ];

    let mut all_search_bases = search_bases;

    let ghosts_root = resolve_asset_path("assets/ghost", app_handle)
        .unwrap_or_else(|_| PathBuf::from("assets/ghost"));
    if let Ok(ghosts) = std::fs::read_dir(&ghosts_root) {
        for entry in ghosts.flatten() {
            let path = entry.path();
            if path.is_dir() {
                all_search_bases.push(
                    path.join("balloon")
                        .join(effective_name)
                        .to_string_lossy()
                        .into_owned(),
                );
                all_search_bases.push(
                    path.join("ghost")
                        .join("master")
                        .join("balloon")
                        .join(effective_name)
                        .to_string_lossy()
                        .into_owned(),
                );
            }
        }
    }

    for base in &all_search_bases {
        if let Ok(resolved) = resolve_asset_path(base, app_handle)
            && resolved.is_dir()
        {
            return cache_and_return(resolved);
        }
    }

    if let Some(ref scanned) = scanned_opt
        && let Some(first) = scanned.first()
        && let Some(resolved) = resolve_candidate_balloon_dir(&first.dir_name, app_handle)
    {
        return cache_and_return(resolved);
    }

    if let Ok(resolved_root) = resolve_asset_path("assets/balloon", app_handle)
        && resolved_root.is_dir()
        && let Ok(entries) = std::fs::read_dir(resolved_root)
    {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                return cache_and_return(p);
            }
        }
    }

    Err(format!("balloon directory not found: {}", name))
}

#[tauri::command]
pub fn list_balloons(app_handle: tauri::AppHandle) -> Result<Vec<BalloonInfo>, String> {
    scan_balloons(app_handle)
}
