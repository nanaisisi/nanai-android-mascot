//! UKADOC Property System 仕様に準拠したプロパティ問い合わせ評価モジュール

#![allow(dead_code)]

pub mod evaluator;

#[cfg(test)]
mod tests;

use crate::common::state::AppState;
#[allow(unused_imports)]
pub use evaluator::{
    PropertyBalloonInfo, SystemMonitorInfo, evaluate_property_query, evaluate_property_query_full,
    evaluate_property_query_with_balloons, evaluate_property_query_with_context,
    evaluate_property_query_with_ghost_info,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PropertyQueryRequest {
    query: String,
}

impl PropertyQueryRequest {
    pub fn new(query: String) -> Self {
        Self { query }
    }

    // Add getter methods
    pub fn query(&self) -> &str {
        &self.query
    }
}

#[cfg(target_os = "windows")]
fn query_win32_monitors() -> Vec<SystemMonitorInfo> {
    use windows_sys::Win32::Foundation::RECT;
    use windows_sys::Win32::Graphics::Gdi::{
        EnumDisplayMonitors, GetMonitorInfoW, HDC, HMONITOR, MONITORINFO,
    };

    unsafe extern "system" fn monitor_enum_proc(
        hmonitor: HMONITOR,
        _hdc: HDC,
        _rect: *mut RECT,
        lparam: isize,
    ) -> i32 {
        unsafe {
            let list = &mut *(lparam as *mut Vec<SystemMonitorInfo>);
            let mut info: MONITORINFO = std::mem::zeroed();
            info.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
            if GetMonitorInfoW(hmonitor, &mut info) != 0 {
                let is_primary = (info.dwFlags & 1) != 0;
                let bpp = evaluator::dynamic_rules::get_display_bpp();
                list.push(SystemMonitorInfo {
                    left: info.rcMonitor.left,
                    top: info.rcMonitor.top,
                    right: info.rcMonitor.right,
                    bottom: info.rcMonitor.bottom,
                    work_left: info.rcWork.left,
                    work_top: info.rcWork.top,
                    work_right: info.rcWork.right,
                    work_bottom: info.rcWork.bottom,
                    scale_factor: 1.0,
                    bpp,
                    is_primary,
                });
            }
        }
        1
    }

    let mut list = Vec::new();
    unsafe {
        EnumDisplayMonitors(
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            Some(monitor_enum_proc),
            &mut list as *mut _ as isize,
        );
    }
    list
}

#[tauri::command]
pub async fn get_system_property(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    query: String,
) -> Result<String, String> {
    let active_count = state.active_ghosts.lock().len();
    let current_ghost_name = state.current_ghost_name.lock().clone();
    let window_mode = state.window_mode.lock().clone();

    #[cfg(target_os = "windows")]
    let monitors = query_win32_monitors();

    #[cfg(not(target_os = "windows"))]
    let monitors: Vec<SystemMonitorInfo> = if let Ok(mon_list) = app.available_monitors() {
        let primary_name = app
            .primary_monitor()
            .ok()
            .flatten()
            .and_then(|m| m.name().map(|s| s.to_string()));
        let bpp = evaluator::dynamic_rules::get_display_bpp();
        mon_list
            .into_iter()
            .map(|m| {
                let pos = m.position();
                let size = m.size();
                let is_primary = m.name().map(|s| s.to_string()) == primary_name;
                SystemMonitorInfo {
                    left: pos.x,
                    top: pos.y,
                    right: pos.x + size.width as i32,
                    bottom: pos.y + size.height as i32,
                    work_left: pos.x,
                    work_top: pos.y,
                    work_right: pos.x + size.width as i32,
                    work_bottom: pos.y + size.height as i32 - 40,
                    scale_factor: m.scale_factor(),
                    bpp,
                    is_primary,
                }
            })
            .collect()
    } else {
        Vec::new()
    };

    let balloons: Vec<PropertyBalloonInfo> =
        if query.trim().to_lowercase().starts_with("balloonlist") {
            let ghost_dir = current_ghost_name
                .as_deref()
                .filter(|n| !n.trim().is_empty())
                .and_then(|n| crate::common::paths::resolve_ghost_directory(n, &app).ok());
            crate::commands::shell::balloon::scan_balloons_for_ghost_dir(ghost_dir.as_deref(), &app)
                .into_iter()
                .map(|b| PropertyBalloonInfo {
                    dir_name: b.dir_name().to_string(),
                    name: b.name().to_string(),
                    path: b.path().to_string(),
                    uuid: b.descript().get("uuid").cloned(),
                    craftman: b.descript().get("craftman").cloned(),
                    craftman_url: b.descript().get("craftmanurl").cloned(),
                    is_private: b.is_private(),
                })
                .collect()
        } else {
            Vec::new()
        };

    Ok(evaluate_property_query_with_balloons(
        &query,
        None,
        Some(active_count),
        &monitors,
        Some(window_mode.as_str()),
        &balloons,
    ))
}
