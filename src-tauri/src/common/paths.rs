pub use nanai_vfs::{open_text_file, resolve_vfs_path};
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

/// 実行ファイルと同階層に `userData` または `.portable` が存在するか判定する
pub fn detect_portable_root() -> Option<PathBuf> {
    let exe_path = std::env::current_exe().ok()?;
    let exe_dir = exe_path.parent()?;
    if exe_dir.join("userData").is_dir() || exe_dir.join(".portable").is_file() {
        return Some(normalize_path(exe_dir));
    }
    None
}

/// カスタムデータディレクトリ設定 (`data_root.txt`) を読み込む
pub fn read_custom_user_data_root(app_handle: &tauri::AppHandle) -> Option<PathBuf> {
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
        }
    }
    Ok(())
}

/// ユーザーデータルート (`UserDataRoot`) を解決する
/// 優先順: 環境変数 `NANAI_DATA_DIR` > ポータブル判定 > `data_root.txt` > `app_data_dir()`
pub fn resolve_user_data_root(app_handle: &tauri::AppHandle) -> Result<PathBuf, String> {
    if let Ok(env_dir) = std::env::var("NANAI_DATA_DIR") {
        let trimmed = clean_verbatim_path(env_dir.trim());
        if !trimmed.is_empty() {
            return Ok(normalize_path(Path::new(&trimmed)));
        }
    }
    if let Some(portable_dir) = detect_portable_root() {
        return Ok(portable_dir);
    }
    if let Some(custom_dir) = read_custom_user_data_root(app_handle) {
        return Ok(custom_dir);
    }
    app_handle
        .path()
        .app_data_dir()
        .map(|p| normalize_path(&p))
        .map_err(|e| format!("Failed to resolve app_data_dir: {e}"))
}

/// 探索対象となるユーザーデータルート群（カスタム／ポータブル優先＋既定フォールバック）を返す
pub fn collect_user_data_roots(app_handle: &tauri::AppHandle) -> Vec<PathBuf> {
    let mut roots = Vec::new();
    if let Ok(primary) = resolve_user_data_root(app_handle) {
        for base in expand_app_data_roots(&primary) {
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
    if let Ok(user_root) = resolve_user_data_root(app_handle) {
        for base in expand_app_data_roots(&user_root) {
            roots.push(base.join("userData").join("ghost"));
            roots.push(base.join("ghost"));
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
        let Ok(entries) = std::fs::read_dir(&resolved_root) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let folder_name = entry.file_name().to_string_lossy().to_string();
            if folder_name == ghost_name || folder_name == safe_ghost_name {
                return Ok(path);
            }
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
                return Ok(path);
            }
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
}
