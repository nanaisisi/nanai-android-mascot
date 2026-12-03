//! 一般ファイルオープン、最近開いたファイル履歴管理、ゴーストフォルダオープンコマンド

use super::helpers::find_file_case_insensitive;
use crate::common::paths::{clean_verbatim_path, resolve_asset_path};
use crate::common::state::AppState;
use nanai_vfs::open_shift_jis_file;
use std::path::PathBuf;
use tauri::Manager;
use tauri_plugin_store::StoreExt;

const RECENT_FILES_STORE: &str = "recent-files.json";
const RECENT_FILES_KEY: &str = "recent_files";

fn load_recent_files_from_store(app_handle: &tauri::AppHandle<tauri::Wry>) -> Vec<String> {
    let Ok(store) = app_handle.store(RECENT_FILES_STORE) else {
        return Vec::new();
    };
    let Some(val) = store.get(RECENT_FILES_KEY) else {
        return Vec::new();
    };
    serde_json::from_value::<Vec<String>>(val).unwrap_or_default()
}

fn save_recent_files_to_store(app_handle: &tauri::AppHandle<tauri::Wry>, files: &[String]) {
    if let Ok(store) = app_handle.store(RECENT_FILES_STORE) {
        store.set(RECENT_FILES_KEY, serde_json::json!(files));
        let _ = store.save();
    }
}

// ファイルを開くコマンド
#[tauri::command]
pub fn open_file(path: String, app_handle: tauri::AppHandle<tauri::Wry>) -> Result<String, String> {
    let clean_path = clean_verbatim_path(&path);
    let resolved_path =
        resolve_asset_path(&clean_path, &app_handle).unwrap_or_else(|_| PathBuf::from(&clean_path));

    let final_path = find_file_case_insensitive(&resolved_path).unwrap_or(resolved_path);

    match open_shift_jis_file(&final_path.to_string_lossy()) {
        Ok(content) => Ok(content),
        Err(e) => Err(format!("ファイルの読み込みに失敗しました: {e}")),
    }
}

// 最近開いたファイル履歴を管理するための関数
#[tauri::command]
pub fn add_to_recent_files(
    path: String,
    app_handle: tauri::AppHandle<tauri::Wry>,
) -> Result<(), String> {
    let app_state = app_handle.state::<tauri::State<AppState>>();
    let mut recent_files = app_state.recent_files.lock();

    if recent_files.is_empty() {
        *recent_files = load_recent_files_from_store(&app_handle);
    }

    if let Some(index) = recent_files.iter().position(|x| *x == path) {
        recent_files.remove(index);
    }

    recent_files.insert(0, path);

    if recent_files.len() > 10 {
        recent_files.truncate(10);
    }

    save_recent_files_to_store(&app_handle, &recent_files);

    Ok(())
}

#[tauri::command]
pub fn get_recent_files(app_handle: tauri::AppHandle<tauri::Wry>) -> Result<Vec<String>, String> {
    let app_state = app_handle.state::<tauri::State<AppState>>();
    let mut recent_files = app_state.recent_files.lock();
    if recent_files.is_empty() {
        let loaded = load_recent_files_from_store(&app_handle);
        if !loaded.is_empty() {
            *recent_files = loaded;
        }
    }
    Ok(recent_files.clone())
}

#[tauri::command]
pub fn open_path(path: String, app_handle: tauri::AppHandle<tauri::Wry>) -> Result<(), String> {
    let clean_path = clean_verbatim_path(&path);
    let resolved_path =
        resolve_asset_path(&clean_path, &app_handle).unwrap_or_else(|_| PathBuf::from(&clean_path));
    let final_path = find_file_case_insensitive(&resolved_path).unwrap_or(resolved_path);

    tauri_plugin_opener::open_path(final_path, None::<&str>)
        .map_err(|e| format!("Failed to open path: {}", e))
}

#[tauri::command]
pub fn open_ghost_directory(app_handle: tauri::AppHandle<tauri::Wry>) -> Result<(), String> {
    let base = resolve_asset_path("assets/ghost", &app_handle)
        .unwrap_or_else(|_| PathBuf::from("assets/ghost"));

    tauri_plugin_opener::reveal_item_in_dir(base)
        .map_err(|e| format!("Failed to open directory: {}", e))
}
