//! SSP Calendar & Schedule Manager specification implementation (ukadoc-ssp/functions/calendar)
//! [calendar/index.md], [calendar/schedule.md], [calendar/menu.md], [\![open,calendar]], [\![execute,schedule-add]]
//! Calendar & Schedule SHIORI Events:
//! - caption_schedulesensetiming, caption_scheduletype
//! - OnSchedule5MinutesToGo, OnSchedulepostBegin, OnSchedulepostComplete
//! - OnScheduleRead, OnSchedulesenseBegin, OnSchedulesenseComplete
//! - OnSchedulesenseFailure, OnScheduleTodayNotify

use base64::Engine as _;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::PathBuf;
use tauri::Emitter;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScheduleItem {
    id: String,
    date: String,
    time: String,
    title: String,
    memo: String,
    notified: bool,
    #[serde(default)]
    ghost: Option<String>,
}

#[allow(dead_code)]
impl ScheduleItem {
    pub fn new(
        id: String,
        date: String,
        time: String,
        title: String,
        memo: String,
        notified: bool,
    ) -> Self {
        Self {
            id,
            date,
            time,
            title,
            memo,
            notified,
            ghost: None,
        }
    }

    pub fn ghost(&self) -> Option<&str> {
        self.ghost.as_deref()
    }

    pub fn id(&self) -> &str {
        &self.id
    }
    pub fn date(&self) -> &str {
        &self.date
    }
    pub fn time(&self) -> &str {
        &self.time
    }
    pub fn title(&self) -> &str {
        &self.title
    }
    pub fn memo(&self) -> &str {
        &self.memo
    }
    pub fn notified(&self) -> bool {
        self.notified
    }
}

fn get_schedules_file_path(app_handle: &tauri::AppHandle) -> Result<PathBuf, String> {
    let data_root = crate::common::paths::resolve_user_data_root(app_handle)?;
    fs::create_dir_all(&data_root).map_err(|e| e.to_string())?;
    Ok(data_root.join("schedules.json"))
}

#[tauri::command]
pub async fn get_schedules(app_handle: tauri::AppHandle) -> Result<Vec<ScheduleItem>, String> {
    let path = get_schedules_file_path(&app_handle)?;
    if !path.exists() {
        return Ok(Vec::new());
    }
    let content = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let items: Vec<ScheduleItem> = serde_json::from_str(&content).unwrap_or_default();
    Ok(items)
}

#[tauri::command]
pub async fn add_schedule(
    item: ScheduleItem,
    app_handle: tauri::AppHandle,
) -> Result<bool, String> {
    let mut items = get_schedules(app_handle.clone()).await.unwrap_or_default();
    items.retain(|i| i.id != item.id);
    items.push(item);
    let path = get_schedules_file_path(&app_handle)?;
    let json = serde_json::to_string_pretty(&items).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub async fn delete_schedule(id: String, app_handle: tauri::AppHandle) -> Result<bool, String> {
    let mut items = get_schedules(app_handle.clone()).await.unwrap_or_default();
    items.retain(|i| i.id != id);
    let path = get_schedules_file_path(&app_handle)?;
    let json = serde_json::to_string_pretty(&items).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub async fn trigger_calendar_event(
    event_id: String,
    app_handle: tauri::AppHandle,
) -> Result<String, String> {
    println!(
        "📅 [Calendar Event] Triggering calendar event: {}",
        event_id
    );
    app_handle
        .emit("calendar-event-triggered", &event_id)
        .map_err(|e| e.to_string())?;
    Ok(format!("Triggered {}", event_id))
}

#[derive(Debug, Clone, Serialize)]
pub struct CalendarSkinInfo {
    pub name: String,
    pub dir_name: String,
    pub path: String,
    pub descript: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CalendarPluginInfo {
    pub name: String,
    pub dir_name: String,
    pub path: String,
}

fn collect_calendar_asset_dirs(app_handle: &tauri::AppHandle, sub_dirs: &[&str]) -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    let mut seen = HashSet::new();
    let mut push_dir = |p: PathBuf| {
        if seen.insert(p.clone()) {
            dirs.push(p);
        }
    };
    for base in crate::common::paths::collect_user_data_roots(app_handle) {
        for sub in sub_dirs {
            push_dir(base.join("userData").join("calendar").join(sub));
            push_dir(base.join("calendar").join(sub));
        }
    }
    for sub in sub_dirs {
        if let Ok(resolved) = crate::common::paths::resolve_asset_path(
            &format!("assets/calendar/{}", sub),
            app_handle,
        ) {
            push_dir(resolved);
        }
    }
    if let Ok(current_dir) = std::env::current_dir() {
        for sub in sub_dirs {
            push_dir(current_dir.join("assets").join("calendar").join(sub));
        }
    }
    dirs
}

fn is_calendar_skin_dir(path: &std::path::Path) -> bool {
    path.join("descript.txt").is_file()
        || path.join("calendar.png").is_file()
        || path.join("base.png").is_file()
}

fn is_calendar_plugin_dir(path: &std::path::Path) -> bool {
    path.join("descript.txt").is_file()
}

#[tauri::command]
pub async fn scan_calendar_skins(
    app_handle: tauri::AppHandle,
) -> Result<Vec<CalendarSkinInfo>, String> {
    let mut skins = Vec::new();
    let mut seen_names = HashSet::new();

    for dir in collect_calendar_asset_dirs(&app_handle, &["skin", "skins"]) {
        if !dir.exists() || !dir.is_dir() {
            continue;
        }
        let mut candidates = Vec::new();
        crate::common::paths::collect_subdir_candidates(
            &dir,
            0,
            2,
            &is_calendar_skin_dir,
            &mut candidates,
        );
        for (path, dir_name) in candidates {
            let desc_path = path.join("descript.txt");
            let descript = crate::ghost::scan::read_descript_file(&desc_path).unwrap_or_default();
            let name = descript
                .get("name")
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| dir_name.clone());
            if seen_names.insert(name.clone()) {
                skins.push(CalendarSkinInfo {
                    name,
                    dir_name,
                    path: path.to_string_lossy().to_string(),
                    descript,
                });
            }
        }
    }
    skins.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(skins)
}

#[tauri::command]
pub async fn load_calendar_skin_image(
    skin_name: String,
    file: String,
    app_handle: tauri::AppHandle,
) -> Result<Option<String>, String> {
    let trimmed = file.trim();
    if trimmed.is_empty() || trimmed.contains("..") {
        return Ok(None);
    }
    let skins = scan_calendar_skins(app_handle).await?;
    let Some(skin) = skins
        .into_iter()
        .find(|s| s.name == skin_name || s.dir_name == skin_name)
    else {
        return Ok(None);
    };
    let skin_dir = PathBuf::from(&skin.path);
    let normalized = trimmed.replace('\\', "/");
    let mut target = skin_dir.join(&normalized);
    if !target.is_file() {
        let lower = normalized.to_ascii_lowercase();
        if !lower.ends_with(".png")
            && !lower.ends_with(".jpg")
            && !lower.ends_with(".jpeg")
            && !lower.ends_with(".bmp")
            && !lower.ends_with(".gif")
            && !lower.ends_with(".webp")
        {
            let with_png = skin_dir.join(format!("{normalized}.png"));
            if with_png.is_file() {
                target = with_png;
            }
        }
    }
    let Ok(canon_dir) = fs::canonicalize(&skin_dir) else {
        return Ok(None);
    };
    let Ok(canon_file) = fs::canonicalize(&target) else {
        return Ok(None);
    };
    if !canon_file.starts_with(&canon_dir) || !canon_file.is_file() {
        return Ok(None);
    }
    let bytes = fs::read(&canon_file).map_err(|e| e.to_string())?;
    let ext = canon_file
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("png")
        .to_ascii_lowercase();
    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "bmp" => "image/bmp",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        _ => "application/octet-stream",
    };
    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Ok(Some(format!("data:{};base64,{}", mime, b64)))
}

#[tauri::command]
pub async fn scan_calendar_plugins(
    app_handle: tauri::AppHandle,
) -> Result<Vec<CalendarPluginInfo>, String> {
    let mut plugins = Vec::new();
    let mut seen_names = HashSet::new();

    for dir in collect_calendar_asset_dirs(&app_handle, &["plugin", "plugins"]) {
        if !dir.exists() || !dir.is_dir() {
            continue;
        }
        let mut candidates = Vec::new();
        crate::common::paths::collect_subdir_candidates(
            &dir,
            0,
            2,
            &is_calendar_plugin_dir,
            &mut candidates,
        );
        for (path, dir_name) in candidates {
            let desc_path = path.join("descript.txt");
            let descript = crate::ghost::scan::read_descript_file(&desc_path).unwrap_or_default();
            let name = descript
                .get("name")
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| dir_name.clone());
            if seen_names.insert(name.clone()) {
                plugins.push(CalendarPluginInfo {
                    name,
                    dir_name,
                    path: path.to_string_lossy().to_string(),
                });
            }
        }
    }
    plugins.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(plugins)
}
