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

#[derive(serde::Serialize, Clone, Debug)]
pub struct BalloonInfo {
    pub(crate) dir_name: String,
    pub(crate) name: String,
    pub(crate) descript: std::collections::BTreeMap<String, String>,
    pub(crate) thumbnail: Option<String>,
    pub(crate) readme: Option<String>,
    /// ゴースト専用バルーン (`(myghost)/balloon/(private_balloon)/`) の場合 true (SSP 2.9.54)
    #[serde(default)]
    pub(crate) is_private: bool,
    /// バルーン実体ディレクトリのパス
    #[serde(default)]
    pub(crate) path: String,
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
    pub fn is_private(&self) -> bool {
        self.is_private
    }
    pub fn path(&self) -> &str {
        &self.path
    }
}

fn is_balloon_package_dir(path: &Path) -> bool {
    path.join("descript.txt").is_file()
        || path.join("balloons0.png").is_file()
        || path.join("balloons1.png").is_file()
        || path.join("balloonk0.png").is_file()
}

fn build_balloon_info(path: &Path, dir_name: String, is_private: bool) -> BalloonInfo {
    let descript = balloon_descript_map(path);
    let name = descript
        .get("name")
        .cloned()
        .unwrap_or_else(|| dir_name.clone());
    let thumbnail = read_balloon_thumbnail_from_dir(path);
    let readme = read_balloon_readme_from_dir(path);
    let path_str = crate::common::paths::clean_verbatim_path(&path.to_string_lossy());
    BalloonInfo {
        dir_name,
        name,
        descript,
        thumbnail,
        readme,
        is_private,
        path: path_str,
    }
}

/// 対象ゴーストの `(myghost)/balloon/(private_balloon)/` 直下（1階層下）にある専用バルーンを走査する (SSP 2.9.54)
pub fn scan_private_balloons_in_ghost_dir(ghost_dir: &Path) -> Vec<BalloonInfo> {
    let private_root = ghost_dir.join("balloon");
    let Ok(entries) = std::fs::read_dir(&private_root) else {
        return Vec::new();
    };
    let mut result = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() || !is_balloon_package_dir(&path) {
            continue;
        }
        let dir_name = entry.file_name().to_string_lossy().into_owned();
        if dir_name.starts_with('.') {
            continue;
        }
        result.push(build_balloon_info(&path, dir_name, true));
    }
    result.sort_by(|a, b| {
        a.name
            .cmp(&b.name)
            .then_with(|| a.dir_name.cmp(&b.dir_name))
    });
    result
}

/// 対象ゴーストの専用バルーン一覧からフォルダ名・バルーン名・UUID で一致する実体ディレクトリを解決する
pub fn resolve_private_balloon_dir_in_ghost(ghost_dir: &Path, target: &str) -> Option<PathBuf> {
    let wanted = target.trim();
    if wanted.is_empty() {
        return None;
    }
    let private_balloons = scan_private_balloons_in_ghost_dir(ghost_dir);
    let wanted_lower = wanted.to_lowercase();
    let leaf = wanted
        .trim_end_matches(['/', '\\'])
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(wanted)
        .to_lowercase();

    for b in &private_balloons {
        if b.dir_name.trim().to_lowercase() == wanted_lower
            || b.dir_name.trim().to_lowercase() == leaf
            || b.name.trim().to_lowercase() == wanted_lower
            || b.path.trim().to_lowercase() == wanted_lower
            || b.descript
                .get("uuid")
                .is_some_and(|u| u.trim().eq_ignore_ascii_case(wanted))
        {
            let p = PathBuf::from(&b.path);
            if p.is_dir() {
                return Some(p);
            }
        }
    }
    None
}

fn current_ghost_dir_from_state(app_handle: &tauri::AppHandle) -> Option<PathBuf> {
    use tauri::Manager;
    let state = app_handle.try_state::<crate::common::AppState>()?;
    let ghost_name = state.current_ghost_name.lock().clone()?;
    if ghost_name.trim().is_empty() {
        return None;
    }
    crate::common::paths::resolve_ghost_directory(&ghost_name, app_handle).ok()
}

/// 全ゴーストで共有管理されるバルーンのみを走査する（他ゴーストの専用バルーンは含めない）
pub fn scan_shared_balloons(app_handle: &tauri::AppHandle) -> Vec<BalloonInfo> {
    use tauri::Manager;

    let mut balloons = Vec::new();
    let mut search_paths = vec!["assets/balloon".to_string(), "balloon".to_string()];

    for base in crate::common::paths::collect_user_data_roots(app_handle) {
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

    let mut scanned_dirs = std::collections::HashSet::new();

    for base_dir in search_paths {
        if let Ok(resolved) = resolve_asset_path(&base_dir, app_handle)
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
                    balloons.push(build_balloon_info(&path, dir_name, false));
                }
            }
        }
    }

    let mut unique = std::collections::HashMap::new();
    for b in balloons {
        unique.entry(b.dir_name.clone()).or_insert(b);
    }
    let mut result: Vec<_> = unique.into_values().collect();
    result.sort_by(|a, b| {
        a.name
            .cmp(&b.name)
            .then_with(|| a.dir_name.cmp(&b.dir_name))
    });

    update_balloon_scan_cache(&result);
    result
}

/// 対象ゴースト向けのバルーン一覧を返す（自ゴーストの専用バルーンを先頭に並べ、共有バルーンが続く）
pub fn scan_balloons_for_ghost_dir(
    ghost_dir: Option<&Path>,
    app_handle: &tauri::AppHandle,
) -> Vec<BalloonInfo> {
    let mut result = ghost_dir
        .map(scan_private_balloons_in_ghost_dir)
        .unwrap_or_default();
    let shared = scan_shared_balloons(app_handle);
    result.extend(shared);
    result
}

#[tauri::command]
pub fn scan_balloons(
    ghost_name: Option<String>,
    app_handle: tauri::AppHandle,
) -> Result<Vec<BalloonInfo>, String> {
    let ghost_dir = ghost_name
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .and_then(|name| crate::common::paths::resolve_ghost_directory(name, &app_handle).ok())
        .or_else(|| current_ghost_dir_from_state(&app_handle));

    let result = scan_balloons_for_ghost_dir(ghost_dir.as_deref(), &app_handle);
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

fn resolve_shared_candidate_balloon_dir(
    dir_name: &str,
    app_handle: &tauri::AppHandle,
) -> Option<PathBuf> {
    let bases = vec![
        format!("assets/balloon/{}", dir_name),
        format!("balloon/{}", dir_name),
    ];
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

    // 追加外部フォルダやカテゴリ用サブフォルダ (最大2階層) 配下の共有バルーンを探索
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

/// 対象ゴースト向けのバルーン実体ディレクトリを解決する。
/// 1. 対象ゴーストの専用バルーン (`(myghost)/balloon/`) を最優先照合 (SSP 2.9.54)
/// 2. 見つからなければ共有バルーンのみから解決（他ゴーストの専用バルーンは対象外）
pub fn resolve_balloon_dir_for_ghost(
    name: &str,
    ghost_dir: Option<&Path>,
    app_handle: &tauri::AppHandle,
) -> Result<PathBuf, String> {
    let effective_name = if name.is_empty() || name.eq_ignore_ascii_case("default") {
        "nam"
    } else {
        name
    };
    let norm_target = effective_name.trim().to_lowercase();

    // 1. 対象ゴーストの専用バルーンを最優先で照合（共有キャッシュとは分離して他ゴースト汚染を防ぐ）
    if let Some(gdir) = ghost_dir
        && let Some(private_dir) = resolve_private_balloon_dir_in_ghost(gdir, effective_name)
    {
        return Ok(private_dir);
    }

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

    if let Some(resolved) = resolve_shared_candidate_balloon_dir(effective_name, app_handle) {
        return cache_and_return(resolved);
    }

    let cached_scan = BALLOON_SCAN_CACHE
        .lock()
        .ok()
        .and_then(|guard| guard.clone());
    let scanned_opt = cached_scan.or_else(|| Some(scan_shared_balloons(app_handle)));
    if let Some(ref scanned) = scanned_opt {
        for b in scanned {
            let b_dir = b.dir_name.trim().to_lowercase();
            let b_name = b.name.trim().to_lowercase();
            let b_uuid = b
                .descript
                .get("uuid")
                .is_some_and(|u| u.trim().eq_ignore_ascii_case(effective_name.trim()));
            if (b_dir == norm_target || b_name == norm_target || b_uuid)
                && let Some(resolved) =
                    resolve_shared_candidate_balloon_dir(&b.dir_name, app_handle)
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
                && let Some(resolved) =
                    resolve_shared_candidate_balloon_dir(&b.dir_name, app_handle)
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

    for base in &search_bases {
        if let Ok(resolved) = resolve_asset_path(base, app_handle)
            && resolved.is_dir()
        {
            return cache_and_return(resolved);
        }
    }

    if let Some(ref scanned) = scanned_opt
        && let Some(first) = scanned.first()
        && let Some(resolved) = resolve_shared_candidate_balloon_dir(&first.dir_name, app_handle)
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

pub fn resolve_balloon_dir(name: &str, app_handle: &tauri::AppHandle) -> Result<PathBuf, String> {
    let ghost_dir = current_ghost_dir_from_state(app_handle);
    resolve_balloon_dir_for_ghost(name, ghost_dir.as_deref(), app_handle)
}

#[tauri::command]
pub fn list_balloons(
    ghost_name: Option<String>,
    app_handle: tauri::AppHandle,
) -> Result<Vec<BalloonInfo>, String> {
    scan_balloons(ghost_name, app_handle)
}

/// 指定ディレクトリがゴースト専用バルーン (`(myghost)/balloon/(private_balloon)/`) かを判定する (SSP 2.9.54)
pub fn is_private_balloon_path(balloon_dir: &Path, ghost_dir: Option<&Path>) -> bool {
    if let Some(gdir) = ghost_dir
        && balloon_dir
            .parent()
            .is_some_and(|p| p == gdir.join("balloon"))
    {
        return true;
    }
    let Some(parent) = balloon_dir.parent() else {
        return false;
    };
    let parent_is_balloon = parent
        .file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|n| n.eq_ignore_ascii_case("balloon"));
    if !parent_is_balloon {
        return false;
    }
    let Some(grandparent) = parent.parent() else {
        return false;
    };
    grandparent.join("ghost").join("master").is_dir()
        || grandparent.join("shell").join("master").is_dir()
}

fn copy_balloon_dir_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    std::fs::create_dir_all(dst)
        .map_err(|e| format!("移動先ディレクトリの作成に失敗しました: {e}"))?;
    let entries = std::fs::read_dir(src)
        .map_err(|e| format!("移動元ディレクトリの読み取りに失敗しました: {e}"))?;
    for entry in entries {
        let entry = entry.map_err(|e| format!("エントリ読み取り失敗: {e}"))?;
        let src_path = entry.path();
        let dst_path = dst.join(entry.file_name());
        if src_path.is_dir() {
            copy_balloon_dir_recursive(&src_path, &dst_path)?;
        } else {
            std::fs::copy(&src_path, &dst_path)
                .map_err(|e| format!("ファイルコピー失敗 ({}): {e}", src_path.display()))?;
        }
    }
    Ok(())
}

/// 共有バルーンを別の読み込みフォルダ（グループ）へ移動する。
/// SSP 2.9.54 準拠: 使用中のバルーンおよびゴーストの専用バルーンは移動対象外として拒否する。
#[tauri::command]
pub async fn move_balloon_to_folder(
    balloon_name: String,
    target_folder: String,
    current_balloon: Option<String>,
    ghost_name: Option<String>,
    app_handle: tauri::AppHandle,
) -> Result<String, String> {
    let ghost_dir = ghost_name
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .and_then(|name| crate::common::paths::resolve_ghost_directory(name, &app_handle).ok())
        .or_else(|| current_ghost_dir_from_state(&app_handle));

    if let Some(ref gdir) = ghost_dir
        && resolve_private_balloon_dir_in_ghost(gdir, &balloon_name).is_some()
    {
        return Err("ゴーストの専用バルーンは別のフォルダへ移動できません。".to_string());
    }

    let dir = resolve_balloon_dir_for_ghost(&balloon_name, ghost_dir.as_deref(), &app_handle)?;
    if is_private_balloon_path(&dir, ghost_dir.as_deref()) {
        return Err("ゴーストの専用バルーンは別のフォルダへ移動できません。".to_string());
    }

    if let Some(active) = current_balloon
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let dir_leaf = dir.file_name().and_then(|n| n.to_str()).unwrap_or_default();
        let descript = balloon_descript_map(&dir);
        let disp_name = descript.get("name").map(String::as_str).unwrap_or_default();
        if active.eq_ignore_ascii_case(&balloon_name)
            || active.eq_ignore_ascii_case(dir_leaf)
            || (!disp_name.is_empty() && active.eq_ignore_ascii_case(disp_name))
        {
            return Err("使用中のバルーンは別のフォルダへ移動できません。".to_string());
        }
    }

    let dest_root = crate::common::paths::parse_user_supplied_path(target_folder.trim())?;
    if !dest_root.exists() {
        std::fs::create_dir_all(&dest_root)
            .map_err(|e| format!("移動先フォルダの作成に失敗しました: {e}"))?;
    }
    if !dest_root.is_dir() {
        return Err(format!(
            "移動先がディレクトリではありません: {}",
            dest_root.display()
        ));
    }

    let src_folder_name = dir
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "移動元バルーンフォルダ名を解決できませんでした。".to_string())?
        .to_string();

    if dir.parent().is_some_and(|p| p == dest_root) {
        return Ok(crate::common::paths::clean_verbatim_path(
            &dir.to_string_lossy(),
        ));
    }

    let mut dest_dir = dest_root.join(&src_folder_name);
    if dest_dir.exists() {
        let mut idx = 2usize;
        loop {
            let candidate = dest_root.join(format!("{src_folder_name} ({idx})"));
            if !candidate.exists() {
                dest_dir = candidate;
                break;
            }
            idx += 1;
        }
    }

    if std::fs::rename(&dir, &dest_dir).is_err() {
        copy_balloon_dir_recursive(&dir, &dest_dir)?;
        std::fs::remove_dir_all(&dir)
            .map_err(|e| format!("移動元ディレクトリの削除に失敗しました: {e}"))?;
    }

    invalidate_balloon_cache();
    Ok(crate::common::paths::clean_verbatim_path(
        &dest_dir.to_string_lossy(),
    ))
}
