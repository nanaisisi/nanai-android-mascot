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

#[cfg(test)]
mod tests {
    #[test]
    fn test_install_module() {
        // Module availability verification
    }
}
