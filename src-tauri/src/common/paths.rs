pub use nam_vfs::{open_text_file, resolve_vfs_path};
use std::path::{Path, PathBuf};
use tauri::Manager;

/// Trait interface for path resolution utilities to define a stable public API
#[allow(dead_code)]
pub trait PathsInterface: Send + Sync {
    fn resolve_asset_path(
        &self,
        relative_path: &str,
        app_handle: &tauri::AppHandle,
    ) -> Result<PathBuf, String>;

    fn resolve_ghost_directory(
        &self,
        ghost_name: &str,
        app_handle: &tauri::AppHandle,
    ) -> Result<PathBuf, String>;

    fn clean_verbatim_path(&self, path_str: &str) -> String;

    fn normalize_path(&self, path: &Path) -> PathBuf;
}

#[allow(dead_code)]
pub struct AppPathResolver;

impl PathsInterface for AppPathResolver {
    fn resolve_asset_path(
        &self,
        relative_path: &str,
        app_handle: &tauri::AppHandle,
    ) -> Result<PathBuf, String> {
        resolve_asset_path(relative_path, app_handle)
    }

    fn resolve_ghost_directory(
        &self,
        ghost_name: &str,
        app_handle: &tauri::AppHandle,
    ) -> Result<PathBuf, String> {
        resolve_ghost_directory(ghost_name, app_handle)
    }

    fn clean_verbatim_path(&self, path_str: &str) -> String {
        clean_verbatim_path(path_str)
    }

    fn normalize_path(&self, path: &Path) -> PathBuf {
        normalize_path(path)
    }
}

fn expand_app_data_roots(app_data_dir: &Path) -> Vec<PathBuf> {
    vec![app_data_dir.to_path_buf(), app_data_dir.join("files")]
}

const DATA_ROOT_FILE: &str = "data_root.txt";
const EXTRA_DATA_ROOTS_FILE: &str = "extra_data_roots.txt";

/// カスタム設定ファイル (`data_root.txt` / `extra_data_roots.txt`) の読み取り候補パスを返す
fn custom_config_read_candidates(app_handle: &tauri::AppHandle, file_name: &str) -> Vec<PathBuf> {
    let mut candidates = Vec::new();
    if let Ok(exe_path) = std::env::current_exe()
        && let Some(exe_dir) = exe_path.parent()
    {
        candidates.push(exe_dir.join(file_name));
    }
    if let Ok(app_dir) = app_handle.path().app_data_dir() {
        candidates.push(app_dir.join(file_name));
    }
    candidates
}

/// 追加スキャン対象フォルダ (`extra_data_roots.txt`) を読み込む
pub fn read_extra_data_roots(app_handle: &tauri::AppHandle) -> Vec<PathBuf> {
    let mut roots = Vec::new();
    for config_file in custom_config_read_candidates(app_handle, EXTRA_DATA_ROOTS_FILE) {
        if let Ok(raw) = std::fs::read_to_string(&config_file) {
            for line in raw.lines() {
                let trimmed = line.trim();
                if trimmed.is_empty() || trimmed.starts_with('#') || trimmed.starts_with("//") {
                    continue;
                }
                if let Ok(parsed) = parse_user_supplied_path(trimmed)
                    && !roots.contains(&parsed)
                {
                    roots.push(parsed);
                }
            }
            if !roots.is_empty() {
                break;
            }
        }
    }
    roots
}

/// 追加スキャン対象フォルダ (`extra_data_roots.txt`) を保存する
pub fn write_extra_data_roots(
    app_handle: &tauri::AppHandle,
    roots: &[PathBuf],
) -> Result<(), String> {
    let app_dir = app_handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app_data_dir: {e}"))?;
    std::fs::create_dir_all(&app_dir).map_err(|e| format!("Failed to create app_data_dir: {e}"))?;
    let config_file = app_dir.join(EXTRA_DATA_ROOTS_FILE);

    let mut normalized_lines = Vec::new();
    for path in roots {
        let norm = clean_verbatim_path(&normalize_path(path).to_string_lossy());
        if !norm.is_empty() && !normalized_lines.contains(&norm) {
            normalized_lines.push(norm);
        }
    }

    if normalized_lines.is_empty() {
        if config_file.exists() {
            std::fs::remove_file(&config_file)
                .map_err(|e| format!("Failed to remove extra_data_roots.txt: {e}"))?;
        }
        if let Ok(exe_path) = std::env::current_exe()
            && let Some(exe_dir) = exe_path.parent()
        {
            let exe_config = exe_dir.join(EXTRA_DATA_ROOTS_FILE);
            if exe_config.exists() {
                let _ = std::fs::remove_file(&exe_config);
            }
        }
    } else {
        std::fs::write(&config_file, normalized_lines.join("\n"))
            .map_err(|e| format!("Failed to save extra_data_roots.txt: {e}"))?;
    }
    Ok(())
}

/// `base` が `ghost/`・`balloon/`・`plugin/`・`headline/`・`calendar/`・`userData/` を持つ SSP 型のルートか判定する
pub fn is_structured_data_root(base: &Path) -> bool {
    [
        "ghost", "balloon", "plugin", "headline", "calendar", "userData",
    ]
    .iter()
    .any(|sub| base.join(sub).is_dir())
}

/// サブフォルダ分け（最大 `max_depth` 階層）に対応したディレクトリ候補収集ヘルパー
pub fn collect_subdir_candidates<F>(
    scan_dir: &Path,
    depth: usize,
    max_depth: usize,
    is_item_dir: &F,
    out: &mut Vec<(PathBuf, String)>,
) where
    F: Fn(&Path) -> bool,
{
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
        if is_item_dir(&path) {
            out.push((path, dir_name));
        } else if depth < max_depth {
            collect_subdir_candidates(&path, depth + 1, max_depth, is_item_dir, out);
        }
    }
}

fn normalize_path_for_scoop_compare(path: &Path) -> String {
    path.to_string_lossy()
        .replace('\\', "/")
        .trim_end_matches('/')
        .to_ascii_lowercase()
}

pub fn is_scoop_install_path(exe_path: &Path, scoop_roots: &[PathBuf]) -> bool {
    let norm_exe = normalize_path_for_scoop_compare(exe_path);
    if norm_exe.contains("/scoop/apps/") {
        return true;
    }
    for root in scoop_roots {
        let apps_prefix = format!("{}/apps/", normalize_path_for_scoop_compare(root));
        if norm_exe.starts_with(&apps_prefix) {
            return true;
        }
    }
    if let Some(exe_dir) = exe_path.parent()
        && exe_dir.join("install.json").is_file()
        && exe_dir.join("manifest.json").is_file()
    {
        return true;
    }
    false
}

/// Scoop 管理下のインストールかどうかを判定する
pub fn is_scoop_managed_install() -> bool {
    let scoop_roots: Vec<PathBuf> = ["SCOOP", "SCOOP_GLOBAL"]
        .into_iter()
        .filter_map(std::env::var_os)
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
        .collect();
    std::env::current_exe()
        .ok()
        .is_some_and(|p| is_scoop_install_path(&p, &scoop_roots))
}

/// 実行ファイルと同階層に `userData` または `.portable` が存在するか、Scoop 管理下の場合、ポータブル用データルート (`<exe_dir>/userData`) を返す
pub fn detect_portable_root_in(exe_dir: &Path) -> Option<PathBuf> {
    let user_data_dir = exe_dir.join("userData");
    if user_data_dir.is_dir()
        || exe_dir.join(".portable").is_file()
        || (exe_dir.join("install.json").is_file() && exe_dir.join("manifest.json").is_file())
    {
        return Some(normalize_path(&user_data_dir));
    }
    None
}

/// 実行ファイルと同階層に `userData` または `.portable` が存在するか判定する
pub fn detect_portable_root() -> Option<PathBuf> {
    let exe_path = std::env::current_exe().ok()?;
    let exe_dir = exe_path.parent()?;
    if let Some(root) = detect_portable_root_in(exe_dir) {
        return Some(root);
    }
    if is_scoop_managed_install() {
        return Some(normalize_path(&exe_dir.join("userData")));
    }
    None
}

/// ユーザー入力パス文字列の前後空白・引用符除去、環境変数・チルダ展開、正規化を行う
pub fn parse_user_supplied_path(raw: &str) -> Result<PathBuf, String> {
    let mut s = raw.trim();
    if ((s.starts_with('"') && s.ends_with('"')) || (s.starts_with('\'') && s.ends_with('\'')))
        && s.len() >= 2
    {
        s = s[1..s.len() - 1].trim();
    }
    let s = clean_verbatim_path(s);
    if s.is_empty() {
        return Err("パスが空です。".to_string());
    }

    // %VAR% 形式の環境変数展開
    let mut expanded = String::with_capacity(s.len());
    let mut rest = s.as_str();
    while let Some(start) = rest.find('%') {
        expanded.push_str(&rest[..start]);
        let after = &rest[start + 1..];
        if let Some(end) = after.find('%') {
            let var_name = &after[..end];
            if !var_name.is_empty()
                && let Some(val) = std::env::var_os(var_name)
            {
                expanded.push_str(&val.to_string_lossy());
            } else {
                expanded.push('%');
                expanded.push_str(var_name);
                expanded.push('%');
            }
            rest = &after[end + 1..];
        } else {
            expanded.push('%');
            rest = after;
            break;
        }
    }
    expanded.push_str(rest);

    // 先頭 `~` / `~/` / `~\` の展開
    let expanded = if expanded == "~" || expanded.starts_with("~/") || expanded.starts_with("~\\") {
        let home = std::env::var_os("USERPROFILE")
            .or_else(|| std::env::var_os("HOME"))
            .map(PathBuf::from)
            .ok_or_else(|| "ホームディレクトリを取得できませんでした。".to_string())?;
        if expanded.len() <= 1 {
            home.to_string_lossy().to_string()
        } else {
            home.join(&expanded[2..]).to_string_lossy().to_string()
        }
    } else {
        expanded
    };

    let candidate = PathBuf::from(expanded.trim());
    if !candidate.is_absolute() {
        return Err(format!(
            "絶対パスを指定してください (例: D:\\NanaiData): {}",
            candidate.display()
        ));
    }
    if candidate.is_file() {
        return Err(format!(
            "指定されたパスはファイルです。フォルダを指定してください: {}",
            candidate.display()
        ));
    }
    Ok(normalize_path(&candidate))
}

/// 初期保存ディレクトリ（カスタム未設定時のデフォルト）を解決する
/// ポータブル/Scoop 環境では `<exe_dir>/userData`、Windows/Linux の通常新規は `local_data_dir()/nanai-android-mascot`、macOS は `app_local_data_dir()` を優先する
pub fn resolve_default_user_data_root(app_handle: &tauri::AppHandle) -> Result<PathBuf, String> {
    if let Some(portable_dir) = detect_portable_root() {
        return Ok(portable_dir);
    }

    let app_dir = app_handle
        .path()
        .app_data_dir()
        .map(|p| normalize_path(&p))
        .map_err(|e| format!("Failed to resolve app_data_dir: {e}"))?;

    #[cfg(any(target_os = "windows", target_os = "linux"))]
    let preferred_opt = app_handle
        .path()
        .local_data_dir()
        .ok()
        .map(|d| normalize_path(&d.join("nanai-android-mascot")));

    #[cfg(target_os = "macos")]
    let preferred_opt = app_handle
        .path()
        .app_local_data_dir()
        .ok()
        .map(|d| normalize_path(&d));

    #[cfg(not(target_os = "android"))]
    if let Some(preferred) = preferred_opt
        && preferred != app_dir
    {
        let has_new_data = ["ghost", "balloon", "profiles", "config.local.toml"]
            .iter()
            .any(|entry| preferred.join(entry).exists());
        if has_new_data {
            return Ok(preferred);
        }
        let has_legacy_data = ["ghost", "balloon", "profiles", "config.local.toml"]
            .iter()
            .any(|entry| app_dir.join(entry).exists());
        if !has_legacy_data {
            return Ok(preferred);
        }
    }

    Ok(app_dir)
}

/// カスタムデータディレクトリ設定 (`data_root.txt`) を読み込む
/// 優先順: 実行ファイル同階層 `data_root.txt` > `app_data_dir()/data_root.txt`
pub fn read_custom_user_data_root(app_handle: &tauri::AppHandle) -> Option<PathBuf> {
    if let Ok(exe_path) = std::env::current_exe()
        && let Some(exe_dir) = exe_path.parent()
    {
        let exe_config = exe_dir.join(DATA_ROOT_FILE);
        if let Ok(raw) = std::fs::read_to_string(&exe_config) {
            let trimmed = clean_verbatim_path(raw.trim());
            if !trimmed.is_empty() {
                return Some(normalize_path(Path::new(&trimmed)));
            }
        }
    }
    let app_dir = app_handle.path().app_data_dir().ok()?;
    let config_file = app_dir.join(DATA_ROOT_FILE);
    let raw = std::fs::read_to_string(config_file).ok()?;
    let trimmed = clean_verbatim_path(raw.trim());
    if trimmed.is_empty() {
        return None;
    }
    Some(normalize_path(Path::new(&trimmed)))
}

/// カスタムデータディレクトリ設定 (`data_root.txt`) を保存・解除する
pub fn write_custom_user_data_root(
    app_handle: &tauri::AppHandle,
    new_root: Option<&Path>,
) -> Result<(), String> {
    let app_dir = app_handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app_data_dir: {e}"))?;
    std::fs::create_dir_all(&app_dir).map_err(|e| format!("Failed to create app_data_dir: {e}"))?;
    let config_file = app_dir.join(DATA_ROOT_FILE);
    match new_root {
        Some(path) => {
            std::fs::create_dir_all(path)
                .map_err(|e| format!("Failed to create custom data directory: {e}"))?;
            let normalized = clean_verbatim_path(&normalize_path(path).to_string_lossy());
            std::fs::write(&config_file, normalized)
                .map_err(|e| format!("Failed to save data_root.txt: {e}"))?;
        }
        None => {
            if config_file.exists() {
                std::fs::remove_file(&config_file)
                    .map_err(|e| format!("Failed to remove data_root.txt: {e}"))?;
            }
            if let Ok(exe_path) = std::env::current_exe()
                && let Some(exe_dir) = exe_path.parent()
            {
                let exe_config = exe_dir.join(DATA_ROOT_FILE);
                if exe_config.exists() {
                    let _ = std::fs::remove_file(&exe_config);
                }
            }
        }
    }
    Ok(())
}

/// ユーザーデータルート (`UserDataRoot`) を解決する
/// 優先順: 環境変数 `NAM_DATA_DIR` (互換: `NANAI_DATA_DIR`) > `data_root.txt` > ポータブル判定 > `resolve_default_user_data_root()`
pub fn resolve_user_data_root(app_handle: &tauri::AppHandle) -> Result<PathBuf, String> {
    for var_name in ["NAM_DATA_DIR", "NANAI_DATA_DIR"] {
        if let Ok(env_dir) = std::env::var(var_name)
            && let Ok(parsed) = parse_user_supplied_path(&env_dir)
        {
            return Ok(parsed);
        }
    }
    if let Some(custom_dir) = read_custom_user_data_root(app_handle) {
        return Ok(custom_dir);
    }
    if let Some(portable_dir) = detect_portable_root() {
        return Ok(portable_dir);
    }
    resolve_default_user_data_root(app_handle)
}

/// 探索対象となるユーザーデータルート群（カスタム／ポータブル優先＋追加外部フォルダ＋既定フォールバック）を返す
pub fn collect_user_data_roots(app_handle: &tauri::AppHandle) -> Vec<PathBuf> {
    let mut roots = Vec::new();
    if let Ok(primary) = resolve_user_data_root(app_handle) {
        for base in expand_app_data_roots(&primary) {
            if !roots.contains(&base) {
                roots.push(base);
            }
        }
    }
    for extra in read_extra_data_roots(app_handle) {
        for base in expand_app_data_roots(&extra) {
            if !roots.contains(&base) {
                roots.push(base);
            }
        }
    }
    if let Ok(app_dir) = app_handle.path().app_data_dir() {
        for base in expand_app_data_roots(&app_dir) {
            if !roots.contains(&base) {
                roots.push(base);
            }
        }
    }
    roots
}

/// 初期アセット (`mock_nanai`, `nam`, `nam_vertical`, `calendar/skin/default`) を `UserDataRoot` へ一度だけ展開する
pub fn seed_default_assets_from_sources(
    user_root: &Path,
    source_roots: &[PathBuf],
) -> Result<bool, String> {
    let marker = user_root.join(".defaults_seeded");
    if marker.is_file() {
        return Ok(false);
    }

    std::fs::create_dir_all(user_root)
        .map_err(|e| format!("Failed to create UserDataRoot {user_root:?}: {e}"))?;

    let items = [
        "ghost/mock_nanai",
        "balloon/nam",
        "balloon/nam_vertical",
        "calendar/skin/default",
    ];
    let mut seeded_any = false;
    for rel in items {
        let dst = user_root.join(rel);
        if dst.exists() {
            continue;
        }
        let src_opt = source_roots.iter().find_map(|root| {
            let direct = root.join(rel);
            if direct.is_dir() {
                return Some(direct);
            }
            let under_assets = root.join("assets").join(rel);
            if under_assets.is_dir() {
                return Some(under_assets);
            }
            None
        });
        if let Some(src) = src_opt {
            copy_dir_all(&src, &dst)?;
            seeded_any = true;
        }
    }

    let _ = std::fs::write(&marker, b"1");
    Ok(seeded_any)
}

/// アプリ起動時に標準ゴースト・バルーン・カレンダースキンを `UserDataRoot` へシード展開する
pub fn ensure_default_assets_seeded(app_handle: &tauri::AppHandle) {
    let Ok(user_root) = resolve_user_data_root(app_handle) else {
        return;
    };
    let mut source_roots = Vec::new();
    if let Ok(res_dir) = app_handle.path().resource_dir() {
        source_roots.push(res_dir);
    }
    if let Ok(cwd) = std::env::current_dir() {
        source_roots.push(cwd.clone());
        if let Some(parent) = cwd.parent() {
            source_roots.push(parent.to_path_buf());
        }
    }
    if let Err(err) = seed_default_assets_from_sources(&user_root, &source_roots) {
        println!("⚠️ デフォルトアセットのシード展開をスキップしました: {err}");
    }
}

/// ディレクトリを再帰的にコピーする（クロスドライブ移動フォールバック用）
pub fn copy_dir_all(src: &Path, dst: &Path) -> Result<(), String> {
    std::fs::create_dir_all(dst).map_err(|e| format!("Failed to create dir {dst:?}: {e}"))?;
    let entries = std::fs::read_dir(src).map_err(|e| format!("Failed to read dir {src:?}: {e}"))?;
    for entry in entries.flatten() {
        let src_path = entry.path();
        let dst_path = dst.join(entry.file_name());
        if src_path.is_dir() {
            copy_dir_all(&src_path, &dst_path)?;
        } else {
            std::fs::copy(&src_path, &dst_path)
                .map_err(|e| format!("Failed to copy {src_path:?} to {dst_path:?}: {e}"))?;
        }
    }
    Ok(())
}

/// 同一ドライブなら `rename`、別ドライブ間 (`EXDEV`) なら `copy + remove` で移動する。
/// 移動先が既にディレクトリとして存在する場合は中身を再帰的にマージ移動し、既存ファイルは保護する。
pub fn move_path_cross_drive(src: &Path, dst: &Path) -> Result<(), String> {
    if src == dst {
        return Ok(());
    }
    if let Some(parent) = dst.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create parent dir {parent:?}: {e}"))?;
    }
    if dst.exists() {
        if src.is_dir() && dst.is_dir() {
            let entries = std::fs::read_dir(src)
                .map_err(|e| format!("Failed to read source dir {src:?}: {e}"))?;
            for entry in entries.flatten() {
                let child_src = entry.path();
                let child_dst = dst.join(entry.file_name());
                move_path_cross_drive(&child_src, &child_dst)?;
            }
            let is_empty = std::fs::read_dir(src)
                .map(|mut d| d.next().is_none())
                .unwrap_or(false);
            if is_empty {
                std::fs::remove_dir(src)
                    .map_err(|e| format!("Failed to remove empty source dir {src:?}: {e}"))?;
            }
        }
        return Ok(());
    }
    if std::fs::rename(src, dst).is_ok() {
        return Ok(());
    }
    if src.is_dir() {
        if let Err(err) = copy_dir_all(src, dst) {
            let _ = std::fs::remove_dir_all(dst);
            return Err(err);
        }
        std::fs::remove_dir_all(src)
            .map_err(|e| format!("Failed to remove source dir {src:?}: {e}"))?;
    } else {
        if let Err(e) = std::fs::copy(src, dst) {
            let _ = std::fs::remove_file(dst);
            return Err(format!("Failed to copy file {src:?} to {dst:?}: {e}"));
        }
        std::fs::remove_file(src)
            .map_err(|e| format!("Failed to remove source file {src:?}: {e}"))?;
    }
    Ok(())
}

fn strip_assets_prefix(clean: &str) -> Option<PathBuf> {
    if clean == "assets" {
        return Some(PathBuf::from("."));
    }
    clean
        .strip_prefix("assets/")
        .or_else(|| clean.strip_prefix(r"assets\"))
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
}

pub fn resolve_asset_path(
    relative_path: &str,
    app_handle: &tauri::AppHandle,
) -> Result<PathBuf, String> {
    let clean = clean_verbatim_path(relative_path);
    let path = PathBuf::from(&clean);

    if path.is_absolute() {
        if path.exists() {
            return Ok(normalize_path(&path));
        }
        return Ok(path);
    }

    let mut path_candidates = vec![
        {
            let current_dir = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."));
            let project_root = current_dir
                .ancestors()
                .find(|p| p.join("assets").exists())
                .or_else(|| {
                    current_dir.ancestors().find(|p| {
                        p.join("Cargo.toml").exists()
                            && p.file_name().is_none_or(|n| n != "src-tauri")
                    })
                })
                .unwrap_or(&current_dir);
            project_root.join(&path)
        },
        app_handle
            .path()
            .resource_dir()
            .map(|resource_dir| resource_dir.join(&path))
            .unwrap_or_else(|_| PathBuf::from(&path)),
        app_handle
            .path()
            .app_data_dir()
            .map(|app_dir| app_dir.join(&path))
            .unwrap_or_else(|_| PathBuf::from(&path)),
        std::env::current_dir()
            .unwrap_or_else(|_| PathBuf::from("."))
            .join(&path),
    ];

    if let Ok(user_root) = resolve_user_data_root(app_handle) {
        for base in expand_app_data_roots(&user_root) {
            let candidate = base.join(&path);
            if !path_candidates.contains(&candidate) {
                path_candidates.push(candidate);
            }
        }
    }
    if let Ok(app_dir) = app_handle.path().app_data_dir() {
        for base in expand_app_data_roots(&app_dir) {
            let candidate = base.join(&path);
            if !path_candidates.contains(&candidate) {
                path_candidates.push(candidate);
            }
        }
    }

    if let Some(stripped) = strip_assets_prefix(&clean) {
        if let Ok(user_root) = resolve_user_data_root(app_handle) {
            for base in expand_app_data_roots(&user_root) {
                let candidate = base.join(&stripped);
                if !path_candidates.contains(&candidate) {
                    path_candidates.push(candidate);
                }
            }
        }
        if let Ok(app_dir) = app_handle.path().app_data_dir() {
            for base in expand_app_data_roots(&app_dir) {
                let candidate = base.join(&stripped);
                if !path_candidates.contains(&candidate) {
                    path_candidates.push(candidate);
                }
            }
        }
        if let Ok(resource_dir) = app_handle.path().resource_dir() {
            path_candidates.push(resource_dir.join(&stripped));
        }
    }

    for candidate in &path_candidates {
        if candidate.exists() {
            let normalized = normalize_path(candidate);
            return Ok(normalized);
        }

        if let Some(parent) = candidate.parent()
            && parent.exists()
            && let Some(file_name) = candidate.file_name().and_then(|n| n.to_str())
            && let Some(resolved) = resolve_vfs_path(parent, file_name)
        {
            let normalized = normalize_path(&resolved);
            return Ok(normalized);
        }
    }

    let fallback = if let Ok(user_root) = resolve_user_data_root(app_handle) {
        let target = strip_assets_prefix(&clean).unwrap_or(path);
        user_root.join(target)
    } else {
        std::env::current_dir()
            .unwrap_or_else(|_| PathBuf::from("."))
            .join(&path)
    };

    Ok(normalize_path(&fallback))
}

fn find_ghost_dir_recursive(
    dir: &Path,
    ghost_name: &str,
    safe_ghost_name: &str,
    depth: usize,
) -> Option<PathBuf> {
    let entries = std::fs::read_dir(dir).ok()?;
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let folder_name = entry.file_name().to_string_lossy().to_string();
        if folder_name.starts_with('.') {
            continue;
        }
        let is_ghost_dir = path.join("ghost").is_dir()
            || path.join("descript.txt").is_file()
            || path.join("install.txt").is_file();
        if (folder_name == ghost_name || folder_name == safe_ghost_name)
            && (is_ghost_dir || depth == 0)
        {
            return Some(path);
        }
        if is_ghost_dir {
            let descriptors = [
                path.join("ghost").join("master").join("descript.txt"),
                path.join("descript.txt"),
                path.join("install.txt"),
            ];
            if descriptors
                .iter()
                .filter_map(|p| read_descript_file(p))
                .any(|meta| {
                    meta.get("name").is_some_and(|name| name == ghost_name)
                        || meta.get("directory").is_some_and(|dir| dir == ghost_name)
                })
            {
                return Some(path);
            }
        } else if depth < 2
            && let Some(found) =
                find_ghost_dir_recursive(&path, ghost_name, safe_ghost_name, depth + 1)
        {
            return Some(found);
        }
    }
    None
}

pub fn resolve_ghost_directory(
    ghost_name: &str,
    app_handle: &tauri::AppHandle,
) -> Result<PathBuf, String> {
    let safe_ghost_name: String = ghost_name
        .chars()
        .map(|c| if r#"\/:*?"<>| "#.contains(c) { '_' } else { c })
        .collect();
    let direct_candidates = [
        format!("assets/ghost/{ghost_name}"),
        format!("ghost/{ghost_name}"),
        format!("assets/ghost/{safe_ghost_name}"),
        format!("ghost/{safe_ghost_name}"),
    ];
    for candidate in direct_candidates {
        let resolved = resolve_asset_path(&candidate, app_handle)?;
        if resolved.is_dir() {
            return Ok(resolved);
        }
    }

    let mut roots = Vec::new();
    for base in collect_user_data_roots(app_handle) {
        roots.push(base.join("userData").join("ghost"));
        roots.push(base.join("ghost"));
        if !is_structured_data_root(&base) && base.is_dir() && !roots.contains(&base) {
            roots.push(base);
        }
    }
    if let Ok(app_data_dir) = app_handle.path().app_data_dir() {
        for base in expand_app_data_roots(&app_data_dir) {
            let ud = base.join("userData").join("ghost");
            let g = base.join("ghost");
            if !roots.contains(&ud) {
                roots.push(ud);
            }
            if !roots.contains(&g) {
                roots.push(g);
            }
        }
    }
    for root in ["assets/ghost", "ghost"] {
        if let Ok(resolved_root) = resolve_asset_path(root, app_handle) {
            roots.push(resolved_root);
        }
    }

    for resolved_root in roots {
        if let Some(found) =
            find_ghost_dir_recursive(&resolved_root, ghost_name, &safe_ghost_name, 0)
        {
            return Ok(found);
        }
    }

    Err(format!("Ghost directory not found: {ghost_name}"))
}

pub fn clean_verbatim_path(path_str: &str) -> String {
    let mut s = path_str.to_string();
    if let Some(stripped) = s.strip_prefix(r"\\?\") {
        s = stripped.to_string();
    }
    s.replace('/', std::path::MAIN_SEPARATOR_STR)
}

/// descript.txt の内容をパース（Shift_JIS / UTF-8 両対応）
pub fn read_descript_file(file_path: &Path) -> Option<std::collections::HashMap<String, String>> {
    if !file_path.exists() {
        return None;
    }
    let bytes = std::fs::read(file_path).ok()?;
    let text = if let Ok(utf8_str) = std::str::from_utf8(&bytes) {
        if utf8_str.to_lowercase().contains("charset,shift_jis")
            || utf8_str.to_lowercase().contains("charset,sjis")
        {
            let (sjis_decoded, _, _) = encoding_rs::SHIFT_JIS.decode(&bytes);
            sjis_decoded.into_owned()
        } else {
            utf8_str.to_string()
        }
    } else {
        let (sjis_decoded, _, _) = encoding_rs::SHIFT_JIS.decode(&bytes);
        sjis_decoded.into_owned()
    };

    let mut map = std::collections::HashMap::new();
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with("//") || trimmed.starts_with('#') {
            continue;
        }
        if let Some((key, val)) = trimmed.split_once(',') {
            map.insert(key.trim().to_lowercase(), val.trim().to_string());
        } else if let Some((key, val)) = trimmed.split_once(':') {
            map.insert(key.trim().to_lowercase(), val.trim().to_string());
        }
    }
    Some(map)
}

pub fn normalize_path(path: &Path) -> PathBuf {
    let canonical = if let Ok(canonical) = path.canonicalize() {
        canonical
    } else {
        let mut components = Vec::new();
        for component in path.components() {
            match component {
                std::path::Component::ParentDir => {
                    components.pop();
                }
                std::path::Component::CurDir => {}
                _ => {
                    components.push(component);
                }
            }
        }
        components.iter().collect()
    };

    let path_str = canonical.to_string_lossy();
    if let Some(stripped) = path_str.strip_prefix(r"\\?\") {
        PathBuf::from(stripped)
    } else {
        canonical
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_clean_verbatim_path() {
        assert_eq!(
            clean_verbatim_path(r"\\?\C:\path\to\file"),
            r"C:\path\to\file"
        );
        let expected = format!("normal{}path", std::path::MAIN_SEPARATOR);
        assert_eq!(clean_verbatim_path("normal/path"), expected);
    }

    #[test]
    fn test_strip_assets_prefix() {
        assert_eq!(
            strip_assets_prefix("assets/ghost/mock_nanai"),
            Some(PathBuf::from("ghost/mock_nanai"))
        );
        assert_eq!(
            strip_assets_prefix(r"assets\balloon\nam"),
            Some(PathBuf::from(r"balloon\nam"))
        );
        assert_eq!(strip_assets_prefix("ghost/mock_nanai"), None);
        assert_eq!(strip_assets_prefix("assets"), Some(PathBuf::from(".")));
    }

    #[test]
    fn test_expand_app_data_roots() {
        let base = Path::new("/data/user/0/com.nanai_android_mascot.mascot");
        assert_eq!(
            expand_app_data_roots(base),
            vec![base.to_path_buf(), base.join("files")]
        );
    }

    #[test]
    fn test_move_path_cross_drive_file_and_dir() {
        let temp_base = std::env::temp_dir().join("nanai_test_move_cross_drive");
        let _ = std::fs::remove_dir_all(&temp_base);
        let src_dir = temp_base.join("src_dir");
        let dst_dir = temp_base.join("dst_dir");
        std::fs::create_dir_all(src_dir.join("nested")).unwrap();
        std::fs::write(src_dir.join("nested").join("hello.txt"), b"world").unwrap();

        move_path_cross_drive(&src_dir, &dst_dir).unwrap();
        assert!(!src_dir.exists());
        assert_eq!(
            std::fs::read(dst_dir.join("nested").join("hello.txt")).unwrap(),
            b"world"
        );

        let _ = std::fs::remove_dir_all(&temp_base);
    }

    #[test]
    fn test_move_path_cross_drive_merges_existing_dir() {
        let temp_base = std::env::temp_dir().join("nanai_test_move_cross_drive_merge");
        let _ = std::fs::remove_dir_all(&temp_base);
        let src_dir = temp_base.join("src");
        let dst_dir = temp_base.join("dst");

        std::fs::create_dir_all(src_dir.join("ghost_a")).unwrap();
        std::fs::write(src_dir.join("ghost_a").join("a.txt"), b"new_a").unwrap();
        std::fs::create_dir_all(src_dir.join("shared")).unwrap();
        std::fs::write(src_dir.join("shared").join("conflict.txt"), b"from_src").unwrap();
        std::fs::write(src_dir.join("shared").join("only_src.txt"), b"only_src").unwrap();

        std::fs::create_dir_all(dst_dir.join("shared")).unwrap();
        std::fs::write(dst_dir.join("shared").join("conflict.txt"), b"keep_dst").unwrap();

        move_path_cross_drive(&src_dir, &dst_dir).unwrap();

        assert_eq!(
            std::fs::read(dst_dir.join("ghost_a").join("a.txt")).unwrap(),
            b"new_a"
        );
        assert_eq!(
            std::fs::read(dst_dir.join("shared").join("only_src.txt")).unwrap(),
            b"only_src"
        );
        assert_eq!(
            std::fs::read(dst_dir.join("shared").join("conflict.txt")).unwrap(),
            b"keep_dst"
        );
        assert!(!src_dir.join("ghost_a").exists());
        assert!(src_dir.join("shared").join("conflict.txt").exists());

        let _ = std::fs::remove_dir_all(&temp_base);
    }

    #[test]
    fn test_detect_portable_root_in_uses_userdata_subdir() {
        let temp_base = std::env::temp_dir().join("nanai_test_portable_root");
        let _ = std::fs::remove_dir_all(&temp_base);
        std::fs::create_dir_all(&temp_base).unwrap();

        assert_eq!(detect_portable_root_in(&temp_base), None);

        std::fs::write(temp_base.join(".portable"), b"").unwrap();
        assert_eq!(
            detect_portable_root_in(&temp_base),
            Some(normalize_path(&temp_base.join("userData")))
        );

        let _ = std::fs::remove_file(temp_base.join(".portable"));
        std::fs::create_dir_all(temp_base.join("userData")).unwrap();
        assert_eq!(
            detect_portable_root_in(&temp_base),
            Some(normalize_path(&temp_base.join("userData")))
        );

        let _ = std::fs::remove_dir_all(&temp_base);
    }

    #[test]
    fn test_parse_user_supplied_path_quotes_and_relative_rejection() {
        #[cfg(windows)]
        {
            let parsed = parse_user_supplied_path(r#"  "D:\NanaiData\Ghosts"  "#).unwrap();
            assert_eq!(parsed, PathBuf::from(r"D:\NanaiData\Ghosts"));
            assert!(parse_user_supplied_path("D:NanaiData").is_err());
        }
        assert!(parse_user_supplied_path("relative/path").is_err());
        assert!(parse_user_supplied_path("   ").is_err());
    }

    #[test]
    fn test_seed_default_assets_respects_marker_and_existing() {
        let temp_base = std::env::temp_dir().join("nanai_test_seed_defaults");
        let _ = std::fs::remove_dir_all(&temp_base);
        let src_root = temp_base.join("res");
        let user_root = temp_base.join("user");

        std::fs::create_dir_all(src_root.join("ghost/mock_nanai/ghost/master")).unwrap();
        std::fs::write(
            src_root.join("ghost/mock_nanai/ghost/master/descript.txt"),
            b"name,mock_nanai\n",
        )
        .unwrap();
        std::fs::create_dir_all(src_root.join("balloon/nam")).unwrap();
        std::fs::write(src_root.join("balloon/nam/descript.txt"), b"name,nam\n").unwrap();

        let seeded =
            seed_default_assets_from_sources(&user_root, std::slice::from_ref(&src_root)).unwrap();
        assert!(seeded);
        assert!(
            user_root
                .join("ghost/mock_nanai/ghost/master/descript.txt")
                .is_file()
        );
        assert!(user_root.join("balloon/nam/descript.txt").is_file());
        assert!(user_root.join(".defaults_seeded").is_file());

        // ユーザーが削除してもマーカーがあれば再シードしない
        std::fs::remove_dir_all(user_root.join("ghost/mock_nanai")).unwrap();
        let seeded_again = seed_default_assets_from_sources(&user_root, &[src_root]).unwrap();
        assert!(!seeded_again);
        assert!(!user_root.join("ghost/mock_nanai").exists());

        let _ = std::fs::remove_dir_all(&temp_base);
    }
}
