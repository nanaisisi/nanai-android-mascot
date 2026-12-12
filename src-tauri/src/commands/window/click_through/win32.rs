#[cfg(target_os = "windows")]
mod imp {
    use windows_sys::Win32::Foundation::{HWND, POINT};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GWL_EXSTYLE, GetCursorPos, GetWindowLongPtrW, SetWindowLongPtrW, WS_EX_LAYERED,
        WS_EX_TRANSPARENT,
    };

    pub fn get_cursor_pos() -> Option<(i32, i32)> {
        let mut pt = POINT { x: 0, y: 0 };
        let ok = unsafe { GetCursorPos(&mut pt) };
        if ok != 0 { Some((pt.x, pt.y)) } else { None }
    }

    /// Composition 透過ウィンドウで WS_EX_TRANSPARENT による別プロセス素通しを効かせるため、
    /// UpdateLayeredWindow / SetLayeredWindowAttributes は呼ばずに WS_EX_LAYERED のみを旗として立てる。
    pub fn ensure_layered_companion(hwnd: HWND) {
        let ex_style = unsafe { GetWindowLongPtrW(hwnd, GWL_EXSTYLE) };
        let layered = WS_EX_LAYERED as isize;
        if (ex_style & layered) == 0 {
            unsafe {
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex_style | layered);
            }
        }
    }

    pub fn apply_click_through_hwnd(hwnd: HWND, enable: bool) {
        ensure_layered_companion(hwnd);
        let ex_style = unsafe { GetWindowLongPtrW(hwnd, GWL_EXSTYLE) };
        let transparent = WS_EX_TRANSPARENT as isize;
        let next_style = if enable {
            ex_style | transparent
        } else {
            ex_style & !transparent
        };
        if next_style != ex_style {
            unsafe {
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, next_style);
            }
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    pub fn get_cursor_pos() -> Option<(i32, i32)> {
        None
    }
}

pub fn get_cursor_pos() -> Option<(i32, i32)> {
    imp::get_cursor_pos()
}

#[cfg(desktop)]
pub fn apply_window_click_through(
    win: &tauri::WebviewWindow,
    enable: bool,
    layered_initialized: &mut bool,
) {
    #[cfg(target_os = "windows")]
    {
        if let Ok(hwnd) = win.hwnd() {
            if !*layered_initialized {
                imp::ensure_layered_companion(hwnd.0);
                *layered_initialized = true;
            }
            imp::apply_click_through_hwnd(hwnd.0, enable);
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = layered_initialized;
        let _ = win.set_ignore_cursor_events(enable);
    }
}
