//! 大小文字不問の仮想パス解決・ファイル読み込みリゾルバー (VfsResolver) モジュール

pub mod io_operations;
pub mod path_resolution;
pub mod vfs_trait;

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, LazyLock, Mutex};

const MAX_GLOBAL_RESOLVER_ROOTS: usize = 128;

static GLOBAL_VFS_RESOLVERS: LazyLock<Mutex<HashMap<PathBuf, VfsResolver>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

/// 大文字・小文字の差異を吸収してファイルパスを解決する VFS リゾルバー（Linux/Android対応）
pub fn resolve_vfs_path(base_dir: &Path, relative_path: &str) -> Option<PathBuf> {
    let resolver = {
        let Ok(mut guard) = GLOBAL_VFS_RESOLVERS.lock() else {
            return VfsResolver::new(base_dir).resolve_cached(relative_path);
        };
        if let Some(existing) = guard.get(base_dir) {
            existing.clone()
        } else {
            if guard.len() >= MAX_GLOBAL_RESOLVER_ROOTS {
                guard.clear();
            }
            let created = VfsResolver::new(base_dir);
            guard.insert(base_dir.to_path_buf(), created.clone());
            created
        }
    };
    resolver.resolve_cached(relative_path)
}

/// すべてのグローバル VfsResolver キャッシュをクリアする
pub fn clear_vfs_cache() {
    if let Ok(mut guard) = GLOBAL_VFS_RESOLVERS.lock() {
        for resolver in guard.values() {
            resolver.clear_cache();
        }
        guard.clear();
    }
}

/// 指定パス（およびその配下・親ルート）に関連するグローバル VfsResolver キャッシュを無効化する
pub fn invalidate_vfs_cache(path: &Path) {
    if let Ok(guard) = GLOBAL_VFS_RESOLVERS.lock() {
        for (root, resolver) in guard.iter() {
            if root.starts_with(path) || path.starts_with(root) {
                resolver.clear_cache();
            }
        }
    }
}

/// 大小文字不問の仮想パス解決・ファイル読み込みを提供するリゾルバー構造体
#[derive(Debug, Clone)]
pub struct VfsResolver {
    pub(crate) root_dir: PathBuf,
    /// パス解決結果の内部キャッシュ (キー: 正規化・小文字化相対パス, 値: 解決結果)
    pub(crate) resolve_cache: Arc<Mutex<HashMap<String, Option<PathBuf>>>>,
    /// ディレクトリ配下エントリの内部キャッシュ (キー: ディレクトリ絶対パス, 値: (小文字名 -> 実際のファイル名))
    pub(crate) dir_entries_cache: Arc<Mutex<HashMap<PathBuf, HashMap<String, String>>>>,
}

impl VfsResolver {
    /// ルートディレクトリを指定して `VfsResolver` を生成
    pub fn new<P: Into<PathBuf>>(root_dir: P) -> Self {
        Self {
            root_dir: root_dir.into(),
            resolve_cache: Arc::new(Mutex::new(HashMap::new())),
            dir_entries_cache: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    /// ルートディレクトリを取得
    pub fn root_dir(&self) -> &Path {
        &self.root_dir
    }
}
