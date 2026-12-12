pub mod mask;
pub mod win32;

use base64::Engine as _;
use parking_lot::Mutex;
use std::collections::HashMap;
use std::sync::{Arc, Condvar, Mutex as StdMutex, OnceLock};
use tauri::Manager;

use self::mask::{UpdateWindowHitMaskParams, WindowHitEntry};
#[cfg(desktop)]
use self::mask::{
    compute_want_click_through, is_cursor_near_window, resolve_transition, should_skip_evaluation,
};

static HIT_REGISTRY: OnceLock<Mutex<HashMap<String, WindowHitEntry>>> = OnceLock::new();
static MONITOR_WAKEUP: OnceLock<Arc<(StdMutex<u64>, Condvar)>> = OnceLock::new();
#[cfg(desktop)]
static MONITOR_STARTED: OnceLock<()> = OnceLock::new();

fn registry() -> &'static Mutex<HashMap<String, WindowHitEntry>> {
    HIT_REGISTRY.get_or_init(|| Mutex::new(HashMap::new()))
}

fn wakeup_pair() -> &'static Arc<(StdMutex<u64>, Condvar)> {
    MONITOR_WAKEUP.get_or_init(|| Arc::new((StdMutex::new(0), Condvar::new())))
}

fn notify_monitor() {
    let pair = wakeup_pair();
    if let Ok(mut seq) = pair.0.lock() {
        *seq = seq.wrapping_add(1);
        pair.1.notify_all();
    }
}

pub fn remove_window_hit_mask(label: &str) {
    registry().lock().remove(label);
    notify_monitor();
}

#[cfg(desktop)]
fn evaluate_all_windows(app_handle: &tauri::AppHandle, cursor: (i32, i32)) -> bool {
    let labels: Vec<String> = registry().lock().keys().cloned().collect();
    let mut any_near = false;

    for label in labels {
        let Some(win) = app_handle.get_webview_window(&label) else {
            registry().lock().remove(&label);
            continue;
        };
        if !win.is_visible().unwrap_or(false) {
            continue;
        }
        let Ok(pos) = win.outer_position() else {
            continue;
        };
        let Ok(size) = win.outer_size() else {
            continue;
        };
        let scale = win.scale_factor().unwrap_or(1.0);
        let win_pos = (pos.x, pos.y);
        let win_size = (size.width, size.height);
        let win_rect = (pos.x, pos.y, size.width, size.height);
        if is_cursor_near_window(cursor, win_pos, win_size, 96) {
            any_near = true;
        }

        let mut transition: Option<(bool, bool)> = None;
        {
            let mut map = registry().lock();
            if let Some(entry) = map.get_mut(&label) {
                if should_skip_evaluation(entry, cursor, win_rect) {
                    continue;
                }
                entry.last_cursor = Some(cursor);
                entry.last_win_rect = Some(win_rect);
                entry.last_eval_generation = entry.generation;
                let want = compute_want_click_through(entry, cursor, win_pos, win_size, scale);
                if let Some(next) =
                    resolve_transition(entry.current_click_through, want, entry.lock_opaque)
                {
                    entry.current_click_through = next;
                    transition = Some((next, entry.layered_initialized));
                    entry.layered_initialized = true;
                }
            }
        }

        if let Some((next_enable, mut layered_init)) = transition {
            win32::apply_window_click_through(&win, next_enable, &mut layered_init);
        }
    }

    any_near
}

#[cfg(desktop)]
pub fn start_hit_test_monitor(app_handle: tauri::AppHandle) {
    if MONITOR_STARTED.set(()).is_err() {
        return;
    }
    let wakeup = wakeup_pair().clone();
    std::thread::Builder::new()
        .name("hit-test-monitor".to_string())
        .spawn(move || {
            let mut last_seq = 0u64;
            loop {
                let near = if let Some(cursor) = win32::get_cursor_pos() {
                    evaluate_all_windows(&app_handle, cursor)
                } else {
                    false
                };
                let sleep_ms = if near { 12 } else { 60 };
                if let Ok(guard) = wakeup.0.lock() {
                    if *guard == last_seq {
                        let (guard_after, _) = wakeup
                            .1
                            .wait_timeout(guard, std::time::Duration::from_millis(sleep_ms))
                            .unwrap_or_else(|e| e.into_inner());
                        last_seq = *guard_after;
                    } else {
                        last_seq = *guard;
                    }
                } else {
                    std::thread::sleep(std::time::Duration::from_millis(sleep_ms));
                }
            }
        })
        .ok();
}

#[tauri::command]
pub async fn update_window_hit_mask(
    window: tauri::WebviewWindow,
    params: UpdateWindowHitMaskParams,
) -> Result<(), String> {
    let label = params
        .window_label
        .as_deref()
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| window.label())
        .to_string();

    let expected_bytes = ((params.mask_width as usize) * (params.mask_height as usize)).div_ceil(8);
    let mut map = registry().lock();
    let entry = map.entry(label).or_default();

    let reuse_existing = params.enabled
        && entry.mask_hash == params.mask_hash
        && entry.mask_width == params.mask_width
        && entry.mask_height == params.mask_height
        && entry.mask.len() == expected_bytes
        && !entry.mask.is_empty();

    if !reuse_existing {
        entry.mask = if params.enabled && !params.mask_base64.is_empty() {
            base64::engine::general_purpose::STANDARD
                .decode(params.mask_base64.as_bytes())
                .map_err(|e| format!("Invalid mask_base64: {e}"))?
        } else {
            Vec::new()
        };
        entry.mask_width = params.mask_width;
        entry.mask_height = params.mask_height;
        entry.mask_hash = params.mask_hash;
    }

    entry.contained_rect = params.contained_rect;
    entry.protected_rects = params.protected_rects;
    entry.enabled = params.enabled;
    entry.generation = entry.generation.wrapping_add(1);

    let force_opaque = !entry.enabled && entry.current_click_through;
    let mut layered_init = entry.layered_initialized;
    if force_opaque {
        entry.current_click_through = false;
        entry.layered_initialized = true;
    }
    drop(map);

    if force_opaque {
        #[cfg(desktop)]
        win32::apply_window_click_through(&window, false, &mut layered_init);
    }

    notify_monitor();
    Ok(())
}

#[tauri::command]
pub async fn set_window_hit_lock(window: tauri::WebviewWindow, locked: bool) -> Result<(), String> {
    let label = window.label().to_string();
    let mut immediate_disable = false;
    let mut layered_init = false;

    {
        let mut map = registry().lock();
        let entry = map.entry(label).or_default();
        entry.lock_opaque = locked;
        entry.generation = entry.generation.wrapping_add(1);
        if locked && entry.current_click_through {
            entry.current_click_through = false;
            immediate_disable = true;
            layered_init = entry.layered_initialized;
            entry.layered_initialized = true;
        }
    }

    if immediate_disable {
        #[cfg(desktop)]
        win32::apply_window_click_through(&window, false, &mut layered_init);
    }

    notify_monitor();
    Ok(())
}

#[tauri::command]
pub async fn clear_window_hit_mask(window: tauri::WebviewWindow) -> Result<(), String> {
    let label = window.label().to_string();
    let removed = registry().lock().remove(&label);
    if let Some(entry) = removed
        && entry.current_click_through
    {
        #[cfg(desktop)]
        {
            let mut layered_init = entry.layered_initialized;
            win32::apply_window_click_through(&window, false, &mut layered_init);
        }
    }
    notify_monitor();
    Ok(())
}
