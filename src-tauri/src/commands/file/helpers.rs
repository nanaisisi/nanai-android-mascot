//! ファイル探索用ヘルパー

use nam_vfs::resolve_vfs_path;
use std::path::{Path, PathBuf};

/// 大文字・小文字の差異を吸収して実在するファイルを探索するヘルパー
pub fn find_file_case_insensitive(path: &Path) -> Option<PathBuf> {
    if path.exists() && path.is_file() {
        return Some(path.to_path_buf());
    }
    let parent = path.parent()?;
    let file_name = path.file_name()?.to_str()?;
    resolve_vfs_path(parent, file_name)
}
