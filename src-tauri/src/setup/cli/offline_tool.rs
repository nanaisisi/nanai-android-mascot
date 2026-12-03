//! `--offline-tool` implementation (`nar`, `updatedata`, `archive`).

use std::fs::File;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use walkdir::WalkDir;
use zip::ZipWriter;
use zip::write::SimpleFileOptions;

use super::types::{OfflineToolKind, OfflineToolOptions};

/// Execute `--offline-tool` and return the process exit code (0, 1, or 2).
pub fn run_offline_tool(opts: &OfflineToolOptions) -> i32 {
    let Some(kind) = &opts.kind else {
        return 1;
    };
    if let OfflineToolKind::Unknown(name) = kind {
        std::eprintln!("Unknown --offline-tool type: {name}");
        return 1;
    }

    let (Some(raw_target), Some(raw_output)) = (&opts.target_dir, &opts.output) else {
        std::eprintln!("--target-dir and --output are required for --offline-tool");
        return 1;
    };

    let cwd = match std::env::current_dir() {
        Ok(d) => d,
        Err(e) => {
            std::eprintln!("Failed to get current directory: {e}");
            return 2;
        }
    };

    let target_dir = resolve_rel(&cwd, raw_target);
    let output_path = resolve_rel(&cwd, raw_output);

    if !target_dir.is_dir() {
        std::eprintln!("Target directory does not exist: {}", target_dir.display());
        return 1;
    }

    if let Some(parent) = output_path.parent()
        && !parent.as_os_str().is_empty()
        && !parent.is_dir()
    {
        std::eprintln!(
            "Output parent directory does not exist: {}",
            parent.display()
        );
        return 2;
    }

    let result = match kind {
        OfflineToolKind::Nar => {
            create_nar_offline(&target_dir, &output_path, opts.password.as_deref())
        }
        OfflineToolKind::UpdateData => create_updatedata_offline(&target_dir, &output_path),
        OfflineToolKind::Archive => {
            create_archive_offline(&target_dir, &output_path, opts.password.as_deref())
        }
        OfflineToolKind::Unknown(_) => return 1,
    };

    match result {
        Ok(()) => 0,
        Err(err) => {
            std::eprintln!("--offline-tool failed: {err}");
            2
        }
    }
}

fn resolve_rel(cwd: &Path, path: &Path) -> PathBuf {
    if path.is_absolute() {
        path.to_path_buf()
    } else {
        cwd.join(path)
    }
}

fn ensure_install_txt(target_dir: &Path) -> Result<(), String> {
    let install_txt = target_dir.join("install.txt");
    if install_txt.is_file() {
        return Ok(());
    }

    let (pkg_type, descript_path) = if target_dir
        .join("ghost")
        .join("master")
        .join("descript.txt")
        .is_file()
    {
        (
            "ghost",
            target_dir.join("ghost").join("master").join("descript.txt"),
        )
    } else if target_dir.join("descript.txt").is_file() {
        let p = target_dir.join("descript.txt");
        let content = read_text_lossy(&p)?;
        let kind = parse_descript_field(&content, "type").unwrap_or_else(|| "ghost".to_string());
        (Box::leak(kind.into_boxed_str()) as &str, p)
    } else {
        return Err("Neither install.txt nor descript.txt found".to_string());
    };

    let content = read_text_lossy(&descript_path)?;
    let name = parse_descript_field(&content, "name")
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Cannot determine package name from descript.txt".to_string())?;
    let directory = target_dir
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(&name);

    let generated =
        format!("charset,UTF-8\r\ntype,{pkg_type}\r\nname,{name}\r\ndirectory,{directory}\r\n");
    std::fs::write(&install_txt, generated).map_err(|e| format!("Failed to write install.txt: {e}"))
}

fn read_text_lossy(path: &Path) -> Result<String, String> {
    let bytes =
        std::fs::read(path).map_err(|e| format!("Failed to read {}: {e}", path.display()))?;
    let (decoded, _, _) = encoding_rs::SHIFT_JIS.decode(&bytes);
    if let Ok(utf8) = std::str::from_utf8(&bytes) {
        return Ok(utf8.to_string());
    }
    Ok(decoded.into_owned())
}

fn parse_descript_field(content: &str, key: &str) -> Option<String> {
    for line in content.lines() {
        let trimmed = line.trim();
        if let Some((k, v)) = trimmed.split_once(',')
            && k.trim().eq_ignore_ascii_case(key)
        {
            return Some(v.trim().to_string());
        }
    }
    None
}

fn create_nar_offline(
    target_dir: &Path,
    output_path: &Path,
    _password: Option<&str>,
) -> Result<(), String> {
    ensure_install_txt(target_dir)?;
    crate::commands::install::archive::create_nar_from_directory(target_dir, output_path)
        .map(|_| ())
}

fn create_updatedata_offline(target_dir: &Path, output_path: &Path) -> Result<(), String> {
    let mut noupdate_files = Vec::new();
    let dev_opt_path = target_dir.join("developer_options.txt");
    if dev_opt_path.is_file()
        && let Ok(content) = read_text_lossy(&dev_opt_path)
    {
        for line in content.lines() {
            let trimmed = line.trim();
            if let Some(stripped) = trimmed.strip_prefix("noupdate=") {
                noupdate_files.push(stripped.trim().replace('\\', "/"));
            }
        }
    }

    let upd_filter =
        crate::ghost::scan::directory::package_files::IncludeFilter::load_update(target_dir);
    let is_dau = output_path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("dau"));
    let output_canon = std::fs::canonicalize(output_path).ok();

    let mut lines = Vec::new();
    let walker = WalkDir::new(target_dir)
        .follow_links(false)
        .sort_by_file_name();

    for entry in walker {
        let entry = entry.map_err(|e| format!("Failed walking directory: {e}"))?;
        if entry.depth() > 32 {
            return Err(format!(
                "Directory depth exceeds 32 levels: {}",
                entry.path().display()
            ));
        }
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        if let Some(ref out_c) = output_canon
            && std::fs::canonicalize(path).ok().as_ref() == Some(out_c)
        {
            continue;
        }
        let Ok(rel) = path.strip_prefix(target_dir) else {
            continue;
        };
        let rel_str = rel.to_string_lossy().replace('\\', "/");
        let file_name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
        if file_name.starts_with('.') || file_name == "updates2.dau" || file_name == "updates.txt" {
            continue;
        }
        if upd_filter.excludes(&rel_str)
            || noupdate_files
                .iter()
                .any(|p| rel_str == *p || rel_str.ends_with(p))
        {
            continue;
        }

        let md5 = crate::commands::update::dau::calculate_file_md5(path)
            .ok_or_else(|| format!("Failed to read file for MD5: {}", path.display()))?;
        if is_dau {
            let size = std::fs::metadata(path).map(|m| m.len()).unwrap_or(0);
            lines.push(format!("{rel_str}\x01{md5}\x01size={size}"));
        } else {
            lines.push(format!("{rel_str},{md5}"));
        }
    }

    let content = lines.join("\r\n");
    std::fs::write(output_path, content).map_err(|e| format!("Failed to write output: {e}"))
}

fn create_archive_offline(
    target_dir: &Path,
    output_path: &Path,
    _password: Option<&str>,
) -> Result<(), String> {
    if output_path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("7z"))
    {
        return Err("7z archive creation is not yet supported in this build".to_string());
    }

    let file = File::create(output_path)
        .map_err(|e| format!("Failed to create {}: {e}", output_path.display()))?;
    let mut zip = ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
    let output_canon = std::fs::canonicalize(output_path).ok();

    for entry in WalkDir::new(target_dir)
        .follow_links(false)
        .sort_by_file_name()
    {
        let entry = entry.map_err(|e| format!("Failed walking directory: {e}"))?;
        let path = entry.path();
        if path == target_dir {
            continue;
        }
        if let Some(ref out_c) = output_canon
            && std::fs::canonicalize(path).ok().as_ref() == Some(out_c)
        {
            continue;
        }
        if is_hidden(path) {
            continue;
        }
        let Ok(rel) = path.strip_prefix(target_dir) else {
            continue;
        };
        let rel_str = rel.to_string_lossy().replace('\\', "/");
        if path.is_dir() {
            zip.add_directory(format!("{rel_str}/"), options)
                .map_err(|e| format!("Failed adding dir {rel_str}: {e}"))?;
        } else {
            zip.start_file(&rel_str, options)
                .map_err(|e| format!("Failed adding file {rel_str}: {e}"))?;
            let mut f =
                File::open(path).map_err(|e| format!("Failed opening {}: {e}", path.display()))?;
            let mut buf = Vec::new();
            f.read_to_end(&mut buf)
                .map_err(|e| format!("Failed reading {}: {e}", path.display()))?;
            zip.write_all(&buf)
                .map_err(|e| format!("Failed writing {rel_str}: {e}"))?;
        }
    }

    zip.finish()
        .map_err(|e| format!("Failed finalizing archive: {e}"))?;
    Ok(())
}

fn is_hidden(path: &Path) -> bool {
    path.file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|n| n.starts_with('.'))
}
