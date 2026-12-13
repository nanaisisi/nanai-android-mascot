//! SSP `.ssg` セーブデータ共有互換モジュール
//!
//! ベースウェア設定スロット（`profiles/<slot>/`）とは分離し、
//! ゴーストディレクトリ（`ghost/<name>/ghost/master/`）配下の SHIORI セーブデータを
//! `.ssg`（ZIP アーカイブ）としてエクスポート／インポート／同期（5 秒差ルール）する。

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};
use std::time::UNIX_EPOCH;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

/// SSP の起動時・終了時セーブデータ共有におけるタイムスタンプ比較しきい値（秒）
pub const SSG_SYNC_THRESHOLD_SECS: u64 = 5;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SsgExportResult {
    pub output_path: String,
    pub exported_files: Vec<String>,
    pub total_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SsgImportResult {
    pub ssg_path: String,
    pub imported_files: Vec<String>,
    pub skipped: bool,
    pub reason: Option<String>,
    pub backup_files: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SsgSyncResult {
    pub ssg_path: String,
    pub action: String,
    pub files: Vec<String>,
    pub reason: Option<String>,
}

/// ゴースト ID から安全な `.ssg` ファイル名（`<id>.ssg`）を生成する
pub fn sanitize_ghost_id_for_ssg(ghost_id: &str) -> Result<String, String> {
    let trimmed = ghost_id.trim();
    if trimmed.is_empty() {
        return Err("ghost_id must not be empty".to_string());
    }
    let sanitized: String = trimmed
        .chars()
        .map(|c| match c {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '_',
            c if c.is_control() => '_',
            c => c,
        })
        .collect();
    let sanitized = sanitized.trim_matches('.').trim();
    if sanitized.is_empty() {
        return Err("ghost_id contains only invalid characters".to_string());
    }
    Ok(format!("{sanitized}.ssg"))
}

/// `ghost/master` 内のファイル名が SHIORI セーブデータ対象かどうかを判定する
pub fn is_shiori_save_file_name(file_name: &str) -> bool {
    let lower = file_name.trim().to_ascii_lowercase();
    if lower.is_empty() || lower.ends_with(".bak") {
        return false;
    }
    matches!(
        lower.as_str(),
        "yaya_variable.cfg"
            | "aya_variable.cfg"
            | "aya5_variable.cfg"
            | "satori_savedata.txt"
            | "kawari_savedata.txt"
            | "savedata.txt"
    ) || lower.ends_with("_variable.cfg")
        || lower.ends_with("_savedata.txt")
        || (lower.starts_with("save") && (lower.ends_with(".txt") || lower.ends_with(".dat")))
}

fn resolve_ghost_master_dir(ghost_dir: &Path) -> Result<PathBuf, String> {
    let master = ghost_dir.join("ghost").join("master");
    if master.is_dir() {
        return Ok(master);
    }
    if ghost_dir.is_dir() && ghost_dir.file_name().is_some_and(|n| n == "master") {
        return Ok(ghost_dir.to_path_buf());
    }
    Err(format!(
        "ghost/master directory not found under {}",
        ghost_dir.display()
    ))
}

fn collect_save_files(master_dir: &Path) -> Result<Vec<PathBuf>, String> {
    let entries = fs::read_dir(master_dir)
        .map_err(|e| format!("failed to read {}: {e}", master_dir.display()))?;
    let mut files = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        if let Some(name) = path.file_name().and_then(|n| n.to_str())
            && is_shiori_save_file_name(name)
        {
            files.push(path);
        }
    }
    files.sort();
    Ok(files)
}

fn file_mtime_secs(path: &Path) -> Option<u64> {
    fs::metadata(path)
        .ok()
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
}

fn latest_local_save_mtime_secs(master_dir: &Path) -> Option<u64> {
    collect_save_files(master_dir)
        .ok()?
        .into_iter()
        .filter_map(|p| file_mtime_secs(&p))
        .max()
}

fn validate_safe_relative_entry(raw_name: &str) -> Result<PathBuf, String> {
    let normalized = raw_name.replace('\\', "/");
    let rel = Path::new(&normalized);
    if rel.is_absolute() {
        return Err(format!("unsafe absolute entry in ssg: {raw_name}"));
    }
    let mut clean = PathBuf::new();
    for comp in rel.components() {
        match comp {
            Component::Normal(part) => clean.push(part),
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(format!("unsafe path traversal entry in ssg: {raw_name}"));
            }
        }
    }
    if clean.as_os_str().is_empty() {
        return Err(format!("empty entry in ssg: {raw_name}"));
    }
    Ok(clean)
}

/// ゴーストの SHIORI セーブデータを `.ssg`（ZIP）へエクスポートする
pub fn export_ghost_ssg_to_path(
    ghost_dir: &Path,
    output_path: &Path,
) -> Result<SsgExportResult, String> {
    let master_dir = resolve_ghost_master_dir(ghost_dir)?;
    let save_files = collect_save_files(&master_dir)?;
    if save_files.is_empty() {
        return Err(format!(
            "no SHIORI save files found in {}",
            master_dir.display()
        ));
    }

    if let Some(parent) = output_path.parent()
        && !parent.as_os_str().is_empty()
    {
        fs::create_dir_all(parent)
            .map_err(|e| format!("failed to create output dir {}: {e}", parent.display()))?;
    }

    let out_file = File::create(output_path)
        .map_err(|e| format!("failed to create ssg {}: {e}", output_path.display()))?;
    let mut writer = ZipWriter::new(out_file);
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

    let mut exported_files = Vec::new();
    let mut total_bytes = 0u64;
    for path in &save_files {
        let name = path
            .file_name()
            .and_then(|n| n.to_str())
            .ok_or_else(|| format!("invalid file name: {}", path.display()))?;
        let bytes = fs::read(path)
            .map_err(|e| format!("failed to read save file {}: {e}", path.display()))?;
        total_bytes += bytes.len() as u64;
        writer
            .start_file(name, options)
            .map_err(|e| format!("failed to start zip entry {name}: {e}"))?;
        writer
            .write_all(&bytes)
            .map_err(|e| format!("failed to write zip entry {name}: {e}"))?;
        exported_files.push(name.to_string());
    }

    writer
        .finish()
        .map_err(|e| format!("failed to finalize ssg {}: {e}", output_path.display()))?;

    Ok(SsgExportResult {
        output_path: output_path.to_string_lossy().to_string(),
        exported_files,
        total_bytes,
    })
}

/// `.ssg`（ZIP）からゴーストの SHIORI セーブデータをインポートする
///
/// `force == false` の場合、SSP の 5 秒差ルールに従い、`.ssg` の更新時刻が
/// ローカルの最新セーブファイルより 5 秒超新しい場合のみ取り込む。
pub fn import_ghost_ssg_from_path(
    ghost_dir: &Path,
    ssg_path: &Path,
    force: bool,
) -> Result<SsgImportResult, String> {
    if !ssg_path.is_file() {
        return Err(format!("ssg file not found: {}", ssg_path.display()));
    }
    let master_dir = resolve_ghost_master_dir(ghost_dir)?;

    if !force
        && let (Some(ssg_mtime), Some(local_mtime)) = (
            file_mtime_secs(ssg_path),
            latest_local_save_mtime_secs(&master_dir),
        )
        && ssg_mtime <= local_mtime.saturating_add(SSG_SYNC_THRESHOLD_SECS)
    {
        return Ok(SsgImportResult {
            ssg_path: ssg_path.to_string_lossy().to_string(),
            imported_files: Vec::new(),
            skipped: true,
            reason: Some("local save data is newer or within 5-second threshold".to_string()),
            backup_files: Vec::new(),
        });
    }

    let file = File::open(ssg_path)
        .map_err(|e| format!("failed to open ssg {}: {e}", ssg_path.display()))?;
    let mut archive = ZipArchive::new(file)
        .map_err(|e| format!("failed to parse ssg archive {}: {e}", ssg_path.display()))?;

    let mut pending_entries: Vec<(PathBuf, Vec<u8>)> = Vec::new();
    for idx in 0..archive.len() {
        let mut entry = archive
            .by_index(idx)
            .map_err(|e| format!("failed to read ssg entry #{idx}: {e}"))?;
        if entry.is_dir() {
            continue;
        }
        let entry_name = entry
            .name()
            .map_err(|e| format!("invalid zip entry name #{idx}: {e}"))?
            .into_owned();
        let rel = validate_safe_relative_entry(&entry_name)?;
        let mut buf = Vec::new();
        entry
            .read_to_end(&mut buf)
            .map_err(|e| format!("failed to extract {entry_name}: {e}"))?;
        pending_entries.push((rel, buf));
    }

    let mut backups: HashMap<PathBuf, Vec<u8>> = HashMap::new();
    let mut backup_files = Vec::new();
    let mut imported_files = Vec::new();

    for (rel, bytes) in &pending_entries {
        let dest = master_dir.join(rel);
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("failed to create parent {}: {e}", parent.display()))?;
        }
        if dest.is_file()
            && !backups.contains_key(&dest)
            && let Ok(old_bytes) = fs::read(&dest)
        {
            let bak_path = PathBuf::from(format!("{}.bak", dest.display()));
            if fs::write(&bak_path, &old_bytes).is_ok() {
                backup_files.push(bak_path.to_string_lossy().to_string());
            }
            backups.insert(dest.clone(), old_bytes);
        }
        if let Err(e) = fs::write(&dest, bytes) {
            for (orig_path, old_bytes) in backups {
                let _ = fs::write(orig_path, old_bytes);
            }
            return Err(format!("failed to write {}: {e}", dest.display()));
        }
        imported_files.push(rel.to_string_lossy().replace('\\', "/"));
    }

    Ok(SsgImportResult {
        ssg_path: ssg_path.to_string_lossy().to_string(),
        imported_files,
        skipped: false,
        reason: None,
        backup_files,
    })
}

/// 5 秒差ルールに基づき、共有フォルダ上の `<ghost_id>.ssg` とローカルセーブデータを同期する
pub fn sync_ghost_ssg_with_dir(
    ghost_dir: &Path,
    share_dir: &Path,
    ghost_id: &str,
) -> Result<SsgSyncResult, String> {
    let master_dir = resolve_ghost_master_dir(ghost_dir)?;
    let ssg_name = sanitize_ghost_id_for_ssg(ghost_id)?;
    let ssg_path = share_dir.join(ssg_name);

    let local_mtime = latest_local_save_mtime_secs(&master_dir);
    let ssg_mtime = if ssg_path.is_file() {
        file_mtime_secs(&ssg_path)
    } else {
        None
    };

    match (ssg_mtime, local_mtime) {
        (Some(remote), Some(local)) if remote > local.saturating_add(SSG_SYNC_THRESHOLD_SECS) => {
            let res = import_ghost_ssg_from_path(ghost_dir, &ssg_path, true)?;
            Ok(SsgSyncResult {
                ssg_path: res.ssg_path,
                action: "imported".to_string(),
                files: res.imported_files,
                reason: Some("remote .ssg is more than 5 seconds newer".to_string()),
            })
        }
        (Some(remote), None) => {
            let _ = remote;
            let res = import_ghost_ssg_from_path(ghost_dir, &ssg_path, true)?;
            Ok(SsgSyncResult {
                ssg_path: res.ssg_path,
                action: "imported".to_string(),
                files: res.imported_files,
                reason: Some("no local save files exist".to_string()),
            })
        }
        (None, Some(_)) => {
            let res = export_ghost_ssg_to_path(ghost_dir, &ssg_path)?;
            Ok(SsgSyncResult {
                ssg_path: res.output_path,
                action: "exported".to_string(),
                files: res.exported_files,
                reason: Some("remote .ssg does not exist".to_string()),
            })
        }
        (Some(remote), Some(local)) if local > remote.saturating_add(SSG_SYNC_THRESHOLD_SECS) => {
            let res = export_ghost_ssg_to_path(ghost_dir, &ssg_path)?;
            Ok(SsgSyncResult {
                ssg_path: res.output_path,
                action: "exported".to_string(),
                files: res.exported_files,
                reason: Some("local save data is more than 5 seconds newer".to_string()),
            })
        }
        _ => Ok(SsgSyncResult {
            ssg_path: ssg_path.to_string_lossy().to_string(),
            action: "noop".to_string(),
            files: Vec::new(),
            reason: Some("timestamps are within 5-second threshold or no files".to_string()),
        }),
    }
}

#[tauri::command]
pub fn export_ghost_ssg(ghost_dir: String, output_path: String) -> Result<SsgExportResult, String> {
    export_ghost_ssg_to_path(Path::new(ghost_dir.trim()), Path::new(output_path.trim()))
}

#[tauri::command]
pub fn import_ghost_ssg(
    ghost_dir: String,
    ssg_path: String,
    force: Option<bool>,
) -> Result<SsgImportResult, String> {
    import_ghost_ssg_from_path(
        Path::new(ghost_dir.trim()),
        Path::new(ssg_path.trim()),
        force.unwrap_or(false),
    )
}

#[tauri::command]
pub fn sync_ghost_ssg(
    ghost_dir: String,
    share_dir: String,
    ghost_id: String,
) -> Result<SsgSyncResult, String> {
    sync_ghost_ssg_with_dir(
        Path::new(ghost_dir.trim()),
        Path::new(share_dir.trim()),
        &ghost_id,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{Duration, SystemTime};

    fn temp_dir(name: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let dir = std::env::temp_dir().join(format!("nanai_ssg_test_{name}_{nanos}"));
        let _ = fs::create_dir_all(&dir);
        dir
    }

    #[test]
    fn sanitize_ghost_id_handles_special_chars() {
        assert_eq!(
            sanitize_ghost_id_for_ssg("Emily/Phase4.5").unwrap(),
            "Emily_Phase4.5.ssg"
        );
        assert!(sanitize_ghost_id_for_ssg("   ").is_err());
    }

    #[test]
    fn export_and_force_import_round_trip() {
        let root = temp_dir("roundtrip");
        let master = root.join("ghost_a").join("ghost").join("master");
        fs::create_dir_all(&master).unwrap();
        fs::write(master.join("yaya_variable.cfg"), b"var1=123\n").unwrap();
        fs::write(master.join("satori_savedata.txt"), b"flag=1\n").unwrap();
        fs::write(master.join("readme.txt"), b"ignored\n").unwrap();

        let ssg_path = root.join("share").join("ghost_a.ssg");
        let exported = export_ghost_ssg_to_path(&root.join("ghost_a"), &ssg_path).unwrap();
        assert_eq!(
            exported.exported_files,
            vec!["satori_savedata.txt", "yaya_variable.cfg"]
        );

        let dest_master = root.join("ghost_b").join("ghost").join("master");
        fs::create_dir_all(&dest_master).unwrap();
        fs::write(dest_master.join("yaya_variable.cfg"), b"old=0\n").unwrap();

        let skipped = import_ghost_ssg_from_path(&root.join("ghost_b"), &ssg_path, false).unwrap();
        assert!(skipped.skipped);

        let imported = import_ghost_ssg_from_path(&root.join("ghost_b"), &ssg_path, true).unwrap();
        assert!(!imported.skipped);
        assert_eq!(
            fs::read(dest_master.join("yaya_variable.cfg")).unwrap(),
            b"var1=123\n"
        );
        assert!(dest_master.join("yaya_variable.cfg.bak").is_file());

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn reject_path_traversal_entries() {
        assert!(validate_safe_relative_entry("../evil.txt").is_err());
        assert!(validate_safe_relative_entry("/abs/evil.txt").is_err());
        assert_eq!(
            validate_safe_relative_entry("yaya_variable.cfg").unwrap(),
            PathBuf::from("yaya_variable.cfg")
        );
        let _ = Duration::from_secs(SSG_SYNC_THRESHOLD_SECS);
    }
}
