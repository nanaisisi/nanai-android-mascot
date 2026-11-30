//! Nanai VFS - Shift_JIS aware archive extraction, virtual file system, and file caching

mod encoding;
mod mock;
mod overlay;
mod path;
mod resolver;
mod traits;

pub use encoding::{
    DecodeResult, denormalize_newlines, detect_and_decode, detect_and_decode_ext, detect_mime_type,
    encode_to_charset, normalize_charset_name, normalize_newlines, open_shift_jis_file,
    open_text_file,
};
pub use mock::MockVfs;
pub use overlay::OverlayVfs;
pub use path::{
    is_safe_vfs_path, is_windows_reserved_name, normalize_vfs_path, sanitize_vfs_path,
};
pub use resolver::{VfsResolver, clear_vfs_cache, invalidate_vfs_cache, resolve_vfs_path};
pub use traits::{VirtualFileSystem, wildcard_match};

#[allow(non_camel_case_types)]
pub type Nanai_vfsInterface = dyn VirtualFileSystem;

#[cfg(test)]
mod tests;
