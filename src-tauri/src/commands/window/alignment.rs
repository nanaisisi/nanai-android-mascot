//! `alignmenttodesktop` (`osuwari`) 向けの対象ウィンドウ矩形取得・Zオーダー制御コマンド。

use serde::Serialize;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize)]
pub struct OsuwariTargetWindowRect {
    pub hwnd: isize,
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
    pub is_topmost: bool,
}

#[cfg(target_os = "windows")]
mod win32 {
    use super::OsuwariTargetWindowRect;
    use std::ffi::c_void;
    use windows_sys::Win32::Foundation::{HWND, LPARAM, RECT};
    use windows_sys::Win32::Graphics::Dwm::{
        DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS, DwmGetWindowAttribute,
    };
    use windows_sys::Win32::System::Threading::GetCurrentProcessId;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GW_OWNER, GWL_EXSTYLE, GetClassNameW, GetForegroundWindow, GetWindow,
        GetWindowLongPtrW, GetWindowRect, GetWindowTextLengthW, GetWindowTextW,
        GetWindowThreadProcessId, HWND_TOP, HWND_TOPMOST, IsIconic, IsWindow, IsWindowVisible,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SetWindowPos, WS_EX_TOOLWINDOW, WS_EX_TOPMOST,
    };

    const EXCLUDED_SHELL_CLASSES: &[&str] = &[
        "Progman",
        "WorkerW",
        "Shell_TrayWnd",
        "Shell_SecondaryTrayWnd",
        "Windows.UI.Core.CoreWindow",
        "XamlExplorerHostWindow",
        "MultitaskingViewFrame",
    ];

    fn get_window_class_name(hwnd: HWND) -> String {
        let mut buf = [0u16; 128];
        // SAFETY: `buf` is valid writable UTF-16 buffer of length 128.
        let len = unsafe { GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32) };
        if len <= 0 {
            return String::new();
        }
        String::from_utf16_lossy(&buf[..len as usize])
    }

    fn get_window_title(hwnd: HWND) -> String {
        // SAFETY: `hwnd` is checked before call; `GetWindowTextLengthW` returns UTF-16 length.
        let len = unsafe { GetWindowTextLengthW(hwnd) };
        if len <= 0 {
            return String::new();
        }
        let mut buf = vec![0u16; (len as usize) + 1];
        // SAFETY: `buf` has capacity `len + 1`.
        let copied = unsafe { GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32) };
        if copied <= 0 {
            return String::new();
        }
        String::from_utf16_lossy(&buf[..copied as usize])
    }

    fn is_window_cloaked(hwnd: HWND) -> bool {
        let mut cloaked: u32 = 0;
        // SAFETY: `cloaked` is a valid u32 out-pointer of size 4 bytes.
        let hr = unsafe {
            DwmGetWindowAttribute(
                hwnd,
                DWMWA_CLOAKED as u32,
                (&mut cloaked as *mut u32).cast::<c_void>(),
                std::mem::size_of::<u32>() as u32,
            )
        };
        hr == 0 && cloaked != 0
    }

    fn get_visual_rect(hwnd: HWND) -> Option<RECT> {
        let mut rect = RECT {
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
        };
        // SAFETY: `rect` is a valid RECT out-pointer.
        let hr = unsafe {
            DwmGetWindowAttribute(
                hwnd,
                DWMWA_EXTENDED_FRAME_BOUNDS as u32,
                (&mut rect as *mut RECT).cast::<c_void>(),
                std::mem::size_of::<RECT>() as u32,
            )
        };
        if hr == 0 {
            return Some(rect);
        }
        // SAFETY: fallback to GetWindowRect with valid RECT pointer.
        let ok = unsafe { GetWindowRect(hwnd, &mut rect) };
        if ok != 0 { Some(rect) } else { None }
    }

    fn is_basic_sittable(hwnd: HWND) -> bool {
        if hwnd.is_null() {
            return false;
        }
        // SAFETY: Win32 window state queries on `hwnd`.
        unsafe {
            if IsWindow(hwnd) == 0 || IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 {
                return false;
            }
            if !GetWindow(hwnd, GW_OWNER).is_null() {
                return false;
            }
        }
        !is_window_cloaked(hwnd)
    }

    fn is_active_sittable(hwnd: HWND) -> bool {
        if !is_basic_sittable(hwnd) {
            return false;
        }
        let mut pid: u32 = 0;
        // SAFETY: `pid` is valid out-pointer; `GetCurrentProcessId` takes no args.
        unsafe {
            GetWindowThreadProcessId(hwnd, &mut pid);
            if pid == GetCurrentProcessId() {
                return false;
            }
            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
            if (ex_style & WS_EX_TOOLWINDOW) != 0 {
                return false;
            }
        }
        let cls = get_window_class_name(hwnd);
        !EXCLUDED_SHELL_CLASSES.iter().any(|&c| c == cls)
    }

    fn build_rect(hwnd: HWND) -> Option<OsuwariTargetWindowRect> {
        let rect = get_visual_rect(hwnd)?;
        let width = rect.right - rect.left;
        let height = rect.bottom - rect.top;
        if width <= 0 || height <= 0 {
            return None;
        }
        // SAFETY: `GetWindowLongPtrW` reads window extended style.
        let ex_style = unsafe { GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32 };
        Some(OsuwariTargetWindowRect {
            hwnd: hwnd as isize,
            x: rect.left,
            y: rect.top,
            width,
            height,
            is_topmost: (ex_style & WS_EX_TOPMOST) != 0,
        })
    }

    pub fn resolve_target(
        target_kind: &str,
        target_query: Option<&str>,
        target_hwnd: Option<isize>,
        last_hwnd: Option<isize>,
    ) -> Option<OsuwariTargetWindowRect> {
        match target_kind {
            "fix" => None,
            "hwnd" => {
                let raw = target_hwnd?;
                let hwnd = raw as HWND;
                if is_basic_sittable(hwnd) {
                    build_rect(hwnd)
                } else {
                    None
                }
            }
            "title" => {
                let query = target_query?.trim().to_lowercase();
                if query.is_empty() {
                    return None;
                }
                struct SearchCtx {
                    query: String,
                    found: Option<HWND>,
                }
                unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> i32 {
                    // SAFETY: `lparam` points to `SearchCtx` on caller stack for the duration of EnumWindows.
                    let ctx = unsafe { &mut *(lparam as *mut SearchCtx) };
                    if !is_basic_sittable(hwnd) {
                        return 1;
                    }
                    let title = get_window_title(hwnd).to_lowercase();
                    if title.contains(&ctx.query) {
                        ctx.found = Some(hwnd);
                        return 0;
                    }
                    1
                }
                let mut ctx = SearchCtx { query, found: None };
                // SAFETY: `enum_proc` and `ctx` remain valid during synchronous `EnumWindows`.
                unsafe {
                    EnumWindows(Some(enum_proc), (&mut ctx as *mut SearchCtx) as LPARAM);
                }
                ctx.found.and_then(build_rect)
            }
            _ => {
                // SAFETY: `GetForegroundWindow` returns current foreground HWND or null.
                let fg = unsafe { GetForegroundWindow() };
                if is_active_sittable(fg) {
                    return build_rect(fg);
                }
                if let Some(prev_raw) = last_hwnd {
                    let prev = prev_raw as HWND;
                    if is_active_sittable(prev) {
                        return build_rect(prev);
                    }
                }
                None
            }
        }
    }

    pub fn apply_zorder(
        self_hwnd: HWND,
        target_hwnd: Option<isize>,
        zorder: &str,
        always_on_top: bool,
    ) {
        let Some(t_raw) = target_hwnd else {
            return;
        };
        let target = t_raw as HWND;
        // SAFETY: verify target window still exists and is visible.
        if unsafe { IsWindow(target) == 0 || IsWindowVisible(target) == 0 } {
            return;
        }
        // SAFETY: read extended styles for topmost check.
        let target_topmost =
            unsafe { (GetWindowLongPtrW(target, GWL_EXSTYLE) as u32 & WS_EX_TOPMOST) != 0 };

        if zorder == "back" {
            if always_on_top && !target_topmost {
                return;
            }
            // SAFETY: place `self_hwnd` directly below `target` without activating or moving.
            unsafe {
                SetWindowPos(
                    self_hwnd,
                    target,
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                );
            }
            return;
        }

        // front: 対象より下にいるとき、または対象が最前面のときに対象の上へ移動
        let insert_after = if target_topmost || always_on_top {
            HWND_TOPMOST
        } else {
            HWND_TOP
        };
        // SAFETY: bring `self_hwnd` above `target` without activating or moving.
        unsafe {
            SetWindowPos(
                self_hwnd,
                insert_after,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
    }
}

/// `osuwari` 対象ウィンドウの見た目枠（DWM 拡張枠基準）を取得する。
#[tauri::command]
pub async fn resolve_osuwari_target_window(
    target_kind: String,
    target_query: Option<String>,
    target_hwnd: Option<isize>,
    last_hwnd: Option<isize>,
) -> Result<Option<OsuwariTargetWindowRect>, String> {
    #[cfg(target_os = "windows")]
    {
        Ok(win32::resolve_target(
            &target_kind,
            target_query.as_deref(),
            target_hwnd,
            last_hwnd,
        ))
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (target_kind, target_query, target_hwnd, last_hwnd);
        Ok(None)
    }
}

/// `osuwari` 中の対象ウィンドウとの Z オーダー（front / back）を調整する。
#[tauri::command]
pub async fn apply_osuwari_window_zorder(
    app: AppHandle,
    window_label: String,
    target_hwnd: Option<isize>,
    zorder: String,
    always_on_top: bool,
) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        if let Some(win) = app.get_webview_window(&window_label)
            && let Ok(hwnd) = win.hwnd()
        {
            win32::apply_zorder(hwnd.0, target_hwnd, &zorder, always_on_top);
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, window_label, target_hwnd, zorder, always_on_top);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn osuwari_target_window_rect_serializes_expected_fields() {
        let rect = OsuwariTargetWindowRect {
            hwnd: 42,
            x: 100,
            y: 200,
            width: 800,
            height: 600,
            is_topmost: true,
        };
        let json = serde_json::to_value(&rect).expect("serialize OsuwariTargetWindowRect");
        assert_eq!(json["hwnd"], 42);
        assert_eq!(json["x"], 100);
        assert_eq!(json["y"], 200);
        assert_eq!(json["width"], 800);
        assert_eq!(json["height"], 600);
        assert_eq!(json["is_topmost"], true);
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn resolve_target_fix_returns_none() {
        assert!(win32::resolve_target("fix", None, None, None).is_none());
    }
}
