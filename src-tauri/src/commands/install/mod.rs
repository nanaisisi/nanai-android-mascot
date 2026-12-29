pub use crate::common::paths::{clean_verbatim_path, normalize_path, resolve_asset_path};
pub mod archive;
pub mod utils;

use crate::common::models::GhostInfo;
use std::path::Path;
use tauri::Manager;

pub use archive::extract_ghost_archive_from_reader_to;

/// ネイティブのファイル選択ダイアログを開き、選んだアーカイブを取り込む。キャンセル時は None
#[tauri::command]
pub async fn pick_and_install_ghost_archive(
    password: Option<String>,
    target_base_dir: Option<String>,
    app_handle: tauri::AppHandle,
) -> Result<Option<GhostInfo>, String> {
    use tauri_plugin_dialog::DialogExt;
    let state = app_handle.state::<crate::common::AppState>();
    *state.is_dialog_open.lock() = true;

    let picked = tauri::async_runtime::spawn_blocking({
        let app = app_handle.clone();
        move || {
            let mut builder = app.dialog().file();
            #[cfg(not(target_os = "android"))]
            {
                builder = builder.add_filter("Ghost archive", &["nar", "zip"]);
            }
            builder.blocking_pick_file()
        }
    })
    .await
    .map_err(|e| e.to_string())?;

    let state2 = app_handle.state::<crate::common::AppState>();
    *state2.is_dialog_open.lock() = false;

    let Some(fp) = picked else { return Ok(None) };
    let path = fp.into_path().map_err(|e| e.to_string())?;
    install_ghost_archive(
        path.to_string_lossy().to_string(),
        password,
        target_base_dir,
        app_handle,
    )
    .await
    .map(Some)
}

/// ゴーストアーカイブ (.nar / .zip) のパス指定取り込み・解凍コマンド
#[tauri::command]
pub async fn install_ghost_archive(
    archive_path: String,
    password: Option<String>,
    target_base_dir: Option<String>,
    app_handle: tauri::AppHandle,
) -> Result<GhostInfo, String> {
    println!("📦 Installing ghost archive from path: {}", archive_path);
    let clean = clean_verbatim_path(&archive_path);
    let p = Path::new(&clean);
    let fallback = p
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "imported_ghost".to_string());

    if p.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("cab"))
    {
        let ghosts_base = match target_base_dir
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            Some(custom) => crate::common::paths::parse_user_supplied_path(custom)?,
            None => resolve_asset_path("ghost", &app_handle)?,
        };
        let target_dir = ghosts_base.join(&fallback);
        archive::extract_cab_archive(p, &target_dir)?;
        nam_vfs::invalidate_vfs_cache(&target_dir);
        crate::commands::shell::balloon::invalidate_balloon_cache();
        return Ok(archive::build_extracted_ghost_info(&target_dir, &fallback));
    }

    let file = std::fs::File::open(&clean)
        .map_err(|e| format!("Failed to open archive '{}': {}", clean, e))?;

    let zip = zip::ZipArchive::new(file).map_err(|e| format!("Invalid zip/nar archive: {}", e))?;

    extract_ghost_archive_from_reader_to(
        zip,
        &fallback,
        &app_handle,
        password.as_deref(),
        target_base_dir.as_deref(),
    )
}

/// ゴーストアーカイブ (.nar / .zip) のバイナリ直接取り込み・解凍コマンド
#[tauri::command]
pub async fn install_ghost_archive_bytes(
    file_name: String,
    bytes: Vec<u8>,
    password: Option<String>,
    target_base_dir: Option<String>,
    app_handle: tauri::AppHandle,
) -> Result<GhostInfo, String> {
    println!(
        "📦 Installing ghost archive from memory bytes: {} ({} bytes)",
        file_name,
        bytes.len()
    );
    let reader = std::io::Cursor::new(bytes);
    let zip =
        zip::ZipArchive::new(reader).map_err(|e| format!("Invalid zip/nar archive: {}", e))?;

    let p = Path::new(&file_name);
    let fallback = p
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "imported_ghost".to_string());

    extract_ghost_archive_from_reader_to(
        zip,
        &fallback,
        &app_handle,
        password.as_deref(),
        target_base_dir.as_deref(),
    )
}

/// フォルダを指定して .nar (ZIP形式) アーカイブを圧縮作成・パッキングするコマンド
#[tauri::command]
pub async fn create_nar_archive(
    folder_path: String,
    output_nar_path: String,
) -> Result<u64, String> {
    println!(
        "📦 Creating NAR archive from folder: {} -> {}",
        folder_path, output_nar_path
    );
    let src = Path::new(&folder_path);
    let dst = Path::new(&output_nar_path);
    archive::create_nar_from_directory(src, dst)
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct DroppedPathInfo {
    pub path: String,
    pub name: String,
    pub is_dir: bool,
    pub is_archive: bool,
    pub has_install_txt: bool,
    pub install_type: Option<String>,
    pub install_name: Option<String>,
    pub default_nar_output_path: Option<String>,
}

fn has_archive_magic_header(path: &Path) -> bool {
    use std::io::Read;
    let Ok(mut file) = std::fs::File::open(path) else {
        return false;
    };
    let mut header = [0u8; 4];
    if file.read_exact(&mut header).is_err() {
        return false;
    }
    // ZIP/NAR (PK\x03\x04 / PK\x05\x06) or CAB (MSCF)
    header == [0x50, 0x4B, 0x03, 0x04]
        || header == [0x50, 0x4B, 0x05, 0x06]
        || header == [0x4D, 0x53, 0x43, 0x46]
}

fn read_install_txt_meta(dir: &Path) -> (bool, Option<String>, Option<String>) {
    let install_txt = dir.join("install.txt");
    let Ok(bytes) = std::fs::read(&install_txt) else {
        return (false, None, None);
    };
    let text = String::from_utf8_lossy(&bytes);
    let mut install_type = None;
    let mut install_name = None;
    for raw_line in text.lines() {
        let line = raw_line.trim();
        if let Some((k, v)) = line.split_once(',') {
            let key = k.trim().to_ascii_lowercase();
            let val = v.trim().to_string();
            if val.is_empty() {
                continue;
            }
            if key == "type" {
                install_type = Some(val);
            } else if key == "name" {
                install_name = Some(val);
            }
        }
    }
    (true, install_type, install_name)
}

pub fn classify_dropped_paths_sync(paths: &[String]) -> Vec<DroppedPathInfo> {
    paths
        .iter()
        .map(|raw| {
            let clean = clean_verbatim_path(raw);
            let p = Path::new(&clean);
            let name = p
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| clean.clone());
            let is_dir = p.is_dir();
            let is_archive = if is_dir {
                false
            } else {
                let by_ext = p.extension().and_then(|e| e.to_str()).is_some_and(|ext| {
                    ext.eq_ignore_ascii_case("nar")
                        || ext.eq_ignore_ascii_case("zip")
                        || ext.eq_ignore_ascii_case("cab")
                });
                by_ext || has_archive_magic_header(p)
            };
            let (has_install_txt, install_type, install_name) = if is_dir {
                read_install_txt_meta(p)
            } else {
                (false, None, None)
            };
            let default_nar_output_path = if is_dir {
                let base_name = p
                    .file_name()
                    .map(|s| s.to_string_lossy().to_string())
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "archive".to_string());
                let out = match p.parent() {
                    Some(parent) if !parent.as_os_str().is_empty() => {
                        parent.join(format!("{base_name}.nar"))
                    }
                    _ => Path::new(&format!("{base_name}.nar")).to_path_buf(),
                };
                Some(out.to_string_lossy().to_string())
            } else {
                None
            };

            DroppedPathInfo {
                path: clean,
                name,
                is_dir,
                is_archive,
                has_install_txt,
                install_type,
                install_name,
                default_nar_output_path,
            }
        })
        .collect()
}

/// D&D されたファイル・フォルダの種別（解凍対象アーカイブ / NAR作成対象フォルダ / 一般ファイル）を判定するコマンド
#[tauri::command]
pub async fn classify_dropped_paths(paths: Vec<String>) -> Result<Vec<DroppedPathInfo>, String> {
    Ok(classify_dropped_paths_sync(&paths))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_classify_dropped_paths_dir_and_archive() {
        let dir = std::env::temp_dir().join("nam_test_classify_dropped_paths");
        let _ = std::fs::remove_dir_all(&dir);
        let ghost_dir = dir.join("sample_ghost");
        std::fs::create_dir_all(&ghost_dir).unwrap();
        std::fs::write(
            ghost_dir.join("install.txt"),
            "charset,UTF-8\ntype,ghost\nname,SampleGhost\ndirectory,sample_ghost\n",
        )
        .unwrap();

        let nar_path = dir.join("sample.nar");
        std::fs::write(&nar_path, b"PK\x03\x04dummy").unwrap();

        let magic_zip = dir.join("noext_archive");
        std::fs::write(&magic_zip, b"PK\x03\x04dummy").unwrap();

        let txt_path = dir.join("readme.txt");
        std::fs::write(&txt_path, b"hello").unwrap();

        let results = classify_dropped_paths_sync(&[
            ghost_dir.to_string_lossy().to_string(),
            nar_path.to_string_lossy().to_string(),
            magic_zip.to_string_lossy().to_string(),
            txt_path.to_string_lossy().to_string(),
        ]);

        assert_eq!(results.len(), 4);
        assert!(results[0].is_dir);
        assert!(!results[0].is_archive);
        assert!(results[0].has_install_txt);
        assert_eq!(results[0].install_type.as_deref(), Some("ghost"));
        assert_eq!(results[0].install_name.as_deref(), Some("SampleGhost"));
        assert!(
            results[0]
                .default_nar_output_path
                .as_deref()
                .is_some_and(|p| p.ends_with("sample_ghost.nar"))
        );

        assert!(!results[1].is_dir);
        assert!(results[1].is_archive);

        assert!(!results[2].is_dir);
        assert!(results[2].is_archive);

        assert!(!results[3].is_dir);
        assert!(!results[3].is_archive);

        let _ = std::fs::remove_dir_all(&dir);
    }
}
