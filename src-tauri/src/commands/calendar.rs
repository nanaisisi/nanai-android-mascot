//! SSP Calendar & Schedule Manager specification implementation (ukadoc-ssp/functions/calendar)
//! [calendar/index.md], [calendar/schedule.md], [calendar/menu.md], [\![open,calendar]], [\![execute,schedule-add]]
//! Calendar & Schedule SHIORI Events:
//! - caption_schedulesensetiming, caption_scheduletype
//! - OnSchedule5MinutesToGo, OnSchedulepostBegin, OnSchedulepostComplete
//! - OnScheduleRead, OnSchedulesenseBegin, OnSchedulesenseComplete
//! - OnSchedulesenseFailure, OnScheduleTodayNotify

use serde::{Deserialize, Serialize};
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
