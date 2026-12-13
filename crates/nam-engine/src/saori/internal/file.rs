//! `internal_file` SAORI-Ex module: sandboxed ghost-directory file operations.

use super::super::env::{MAX_SAORI_BYTES, SaoriCall, SaoriError, SaoriResult};
use std::fs;
use std::path::{Component, Path, PathBuf};

pub fn dispatch(function: &str, call: &SaoriCall<'_>) -> Result<SaoriResult, SaoriError> {
    let root = call
        .env
        .ghost_root()
        .ok_or_else(|| SaoriError::fail("no ghost root"))?;

    match function.to_ascii_lowercase().as_str() {
        "exists" => {
            let path = resolve_sandboxed(root, call.arg(0)?)?;
            Ok(SaoriResult::bool(path.exists()))
        }
        "size" => {
            let path = resolve_sandboxed(root, call.arg(0)?)?;
            let meta = fs::metadata(&path).map_err(|_| SaoriError::fail("io error"))?;
            Ok(SaoriResult::new(meta.len().to_string()))
        }
        "read" => {
            let path = resolve_sandboxed(root, call.arg(0)?)?;
            let meta = fs::metadata(&path).map_err(|_| SaoriError::fail("io error"))?;
            if meta.len() as usize > MAX_SAORI_BYTES {
                return Err(SaoriError::bad("too large"));
            }
            let content = fs::read_to_string(&path).map_err(|_| SaoriError::fail("io error"))?;
            Ok(SaoriResult::new(content))
        }
        "write" => {
            let path = resolve_sandboxed(root, call.arg(0)?)?;
            let content = call.arg(1)?;
            if content.len() > MAX_SAORI_BYTES {
                return Err(SaoriError::bad("too large"));
            }
            if let Some(parent) = path.parent() {
                fs::create_dir_all(parent).map_err(|_| SaoriError::fail("io error"))?;
            }
            fs::write(&path, content.as_bytes()).map_err(|_| SaoriError::fail("io error"))?;
            Ok(SaoriResult::new(content.len().to_string()))
        }
        "delete" => {
            let path = resolve_sandboxed(root, call.arg(0)?)?;
            if path.is_dir() {
                fs::remove_dir_all(&path).map_err(|_| SaoriError::fail("io error"))?;
            } else if path.exists() {
                fs::remove_file(&path).map_err(|_| SaoriError::fail("io error"))?;
            }
            Ok(SaoriResult::new(""))
        }
        "mkdir" => {
            let path = resolve_sandboxed(root, call.arg(0)?)?;
            fs::create_dir_all(&path).map_err(|_| SaoriError::fail("io error"))?;
            Ok(SaoriResult::new(""))
        }
        "list" => {
            let path = resolve_sandboxed(root, call.arg(0)?)?;
            let entries = fs::read_dir(&path).map_err(|_| SaoriError::fail("io error"))?;
            let mut names = Vec::new();
            for entry in entries.flatten() {
                if let Some(name) = entry.file_name().to_str() {
                    names.push(name.to_string());
                }
            }
            names.sort();
            Ok(SaoriResult::list(names))
        }
        _ => Err(SaoriError::bad("unknown function")),
    }
}

fn resolve_sandboxed(root: &Path, rel: &str) -> Result<PathBuf, SaoriError> {
    let normalized = rel.replace('\\', "/");
    let candidate = Path::new(&normalized);
    if candidate.is_absolute() {
        return Err(SaoriError::bad("path outside sandbox"));
    }
    let mut joined = root.to_path_buf();
    for comp in candidate.components() {
        match comp {
            Component::Normal(seg) => joined.push(seg),
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(SaoriError::bad("path outside sandbox"));
            }
        }
    }
    Ok(joined)
}
