//! Windows タスクバー連結プレビュー（DWM カスタムサムネイル）モジュール
//!
//! [windows-taskbar-and-preview-spec.md](../../../../docs/doc/developer/window-and-shell/windows-taskbar-and-preview-spec.md)
//! に基づき、代表ウィンドウ `subchar_window_0` のタスクバーサムネイルに対して
//! 定義済みスコープ（`0..preview_scope_count`）の連結プレビューを生成・供給する。

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct ScopePreviewRect {
    pub scope_id: i32,
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
    pub visible: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct PreviewBounds {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

/// 定義済みスコープ群の配置矩形から、非表示キャラクター分のスペースを含めた連結バウンディングボックスを算出する。
pub(crate) fn compute_combined_preview_bounds(rects: &[ScopePreviewRect]) -> Option<PreviewBounds> {
    let mut min_x = i32::MAX;
    let mut min_y = i32::MAX;
    let mut max_x = i32::MIN;
    let mut max_y = i32::MIN;
    let mut any = false;

    for r in rects {
        if r.width <= 0 || r.height <= 0 {
            continue;
        }
        any = true;
        min_x = min_x.min(r.x);
        min_y = min_y.min(r.y);
        max_x = max_x.max(r.x.saturating_add(r.width));
        max_y = max_y.max(r.y.saturating_add(r.height));
    }

    if !any {
        return None;
    }

    Some(PreviewBounds {
        x: min_x,
        y: min_y,
        width: (max_x - min_x).max(1),
        height: (max_y - min_y).max(1),
    })
}

/// キャラクター間の過剰な空白を詰めて（最大 `max_gap` px）、サムネイル内でキャラが大きく見えるように再配置する。
/// 未配置（非表示かつ `x == 0 && y == 0`）のスコープは左隣へ並べて余白膨張を防ぐ。
pub(crate) fn compact_rects_for_thumbnail(
    rects: &[ScopePreviewRect],
    max_gap: i32,
) -> Vec<ScopePreviewRect> {
    if rects.is_empty() {
        return Vec::new();
    }

    let mut placed: Vec<ScopePreviewRect> = Vec::with_capacity(rects.len());
    let mut fallback_anchor = rects
        .iter()
        .find(|r| r.visible || r.x != 0 || r.y != 0)
        .copied()
        .unwrap_or(rects[0]);

    for &r in rects {
        if r.width <= 0 || r.height <= 0 {
            continue;
        }
        if !r.visible && r.x == 0 && r.y == 0 {
            let mut adjusted = r;
            adjusted.x = fallback_anchor.x - r.width - max_gap;
            adjusted.y = fallback_anchor.y;
            fallback_anchor = adjusted;
            placed.push(adjusted);
        } else {
            placed.push(r);
        }
    }

    placed.sort_by_key(|r| (r.x, r.scope_id));

    let mut cursor_x = placed.first().map(|r| r.x).unwrap_or(0);
    let base_y = placed.iter().map(|r| r.y).min().unwrap_or(0);
    for (idx, r) in placed.iter_mut().enumerate() {
        if idx == 0 {
            cursor_x = r.x + r.width;
        } else {
            let gap = r.x - cursor_x;
            if gap > max_gap {
                r.x = cursor_x + max_gap;
            }
            cursor_x = cursor_x.max(r.x + r.width);
        }
        // 縦方向の過剰なズレも抑えてサムネイルを最大化
        if (r.y - base_y) > 80 {
            r.y = base_y + 80;
        }
    }
    placed
}

/// 連結バウンディングボックスを DWM が要求する最大サムネイル枠 (`max_w x max_h`) へアスペクト比維持で収める。
pub(crate) fn fit_bounds_to_thumbnail(
    bounds: PreviewBounds,
    max_w: i32,
    max_h: i32,
) -> (i32, i32, f64) {
    let bw = bounds.width.max(1) as f64;
    let bh = bounds.height.max(1) as f64;
    let mw = max_w.max(1) as f64;
    let mh = max_h.max(1) as f64;
    let scale = (mw / bw).min(mh / bh);
    let out_w = (bw * scale).round().max(1.0) as i32;
    let out_h = (bh * scale).round().max(1.0) as i32;
    (out_w.min(max_w.max(1)), out_h.min(max_h.max(1)), scale)
}

#[cfg(target_os = "windows")]
mod win32 {
    use super::{
        ScopePreviewRect, compact_rects_for_thumbnail, compute_combined_preview_bounds,
        fit_bounds_to_thumbnail,
    };
    use parking_lot::Mutex;
    use std::collections::HashMap;
    use std::ffi::c_void;
    use std::sync::OnceLock;
    use tauri::Manager;
    use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, WPARAM};
    type BOOL = i32;
    use windows_sys::Win32::Graphics::Gdi::{
        BI_RGB, BITMAPINFO, BITMAPINFOHEADER, CreateCompatibleBitmap, CreateCompatibleDC,
        CreateDIBSection, DIB_RGB_COLORS, DeleteDC, DeleteObject, GetDC, HBITMAP, HDC, ReleaseDC,
        SRCCOPY, SelectObject, SetStretchBltMode, StretchBlt,
    };
    use windows_sys::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CallWindowProcW, GWLP_WNDPROC, SetWindowLongPtrW, WNDPROC,
    };

    const DWMWA_FORCE_ICONIC_REPRESENTATION: u32 = 7;
    const DWMWA_HAS_ICONIC_BITMAP: u32 = 10;
    const WM_NCDESTROY: u32 = 0x0082;
    const WM_DWMSENDICONICTHUMBNAIL: u32 = 0x0323;
    const WM_DWMSENDICONICLIVEPREVIEWBITMAP: u32 = 0x0326;
    const PW_RENDERFULLCONTENT: u32 = 0x00000002;
    const HALFTONE: i32 = 4;

    type FnDwmSetWindowAttribute = unsafe extern "system" fn(HWND, u32, *const c_void, u32) -> i32;
    type FnDwmSetIconicThumbnail = unsafe extern "system" fn(HWND, HBITMAP, u32) -> i32;
    type FnDwmSetIconicLivePreviewBitmap =
        unsafe extern "system" fn(HWND, HBITMAP, *const POINT, u32) -> i32;
    type FnDwmInvalidateIconicBitmaps = unsafe extern "system" fn(HWND) -> i32;

    #[link(name = "user32")]
    unsafe extern "system" {
        fn PrintWindow(hwnd: HWND, hdc_blt: HDC, n_flags: u32) -> BOOL;
    }

    struct DwmApi {
        set_window_attribute: FnDwmSetWindowAttribute,
        set_iconic_thumbnail: FnDwmSetIconicThumbnail,
        set_iconic_live_preview_bitmap: FnDwmSetIconicLivePreviewBitmap,
        invalidate_iconic_bitmaps: FnDwmInvalidateIconicBitmaps,
    }

    struct PreviewContext {
        orig_wndproc: isize,
        app_handle: tauri::AppHandle,
    }

    static DWM_API: OnceLock<Option<DwmApi>> = OnceLock::new();
    static PREVIEW_HOOKS: OnceLock<Mutex<HashMap<isize, PreviewContext>>> = OnceLock::new();

    fn dwm_api() -> Option<&'static DwmApi> {
        DWM_API
            .get_or_init(|| unsafe {
                let lib_name: Vec<u16> = "dwmapi.dll\0".encode_utf16().collect();
                let module = LoadLibraryW(lib_name.as_ptr());
                if module.is_null() {
                    return None;
                }
                let p_attr = GetProcAddress(module, c"DwmSetWindowAttribute".as_ptr().cast())?;
                let p_thumb = GetProcAddress(module, c"DwmSetIconicThumbnail".as_ptr().cast())?;
                let p_live =
                    GetProcAddress(module, c"DwmSetIconicLivePreviewBitmap".as_ptr().cast())?;
                let p_inv = GetProcAddress(module, c"DwmInvalidateIconicBitmaps".as_ptr().cast())?;
                Some(DwmApi {
                    set_window_attribute: std::mem::transmute(p_attr),
                    set_iconic_thumbnail: std::mem::transmute(p_thumb),
                    set_iconic_live_preview_bitmap: std::mem::transmute(p_live),
                    invalidate_iconic_bitmaps: std::mem::transmute(p_inv),
                })
            })
            .as_ref()
    }

    fn preview_hooks() -> &'static Mutex<HashMap<isize, PreviewContext>> {
        PREVIEW_HOOKS.get_or_init(|| Mutex::new(HashMap::new()))
    }

    fn collect_scope_rects(app_handle: &tauri::AppHandle) -> Vec<(ScopePreviewRect, Option<HWND>)> {
        let scope_count = app_handle
            .try_state::<crate::common::state::AppState>()
            .map(|s| (*s.num_characters.lock()).max(1))
            .unwrap_or(1);

        let mut list = Vec::with_capacity(scope_count as usize);
        for scope_id in 0..scope_count {
            let label = format!("subchar_window_{}", scope_id);
            let Some(win) = app_handle.get_webview_window(&label) else {
                continue;
            };
            let Ok(pos) = win.outer_position() else {
                continue;
            };
            let Ok(size) = win.outer_size() else {
                continue;
            };
            let visible = win.is_visible().unwrap_or(false);
            let hwnd = win.hwnd().ok().map(|h| h.0 as HWND);
            list.push((
                ScopePreviewRect {
                    scope_id,
                    x: pos.x,
                    y: pos.y,
                    width: size.width as i32,
                    height: size.height as i32,
                    visible,
                },
                hwnd,
            ));
        }
        list
    }

    unsafe fn render_combined_bitmap(
        app_handle: &tauri::AppHandle,
        max_w: i32,
        max_h: i32,
    ) -> Option<HBITMAP> {
        let items = collect_scope_rects(app_handle);
        let raw_rects: Vec<ScopePreviewRect> = items.iter().map(|(r, _)| *r).collect();
        let compacted = compact_rects_for_thumbnail(&raw_rects, 16);
        let bounds = compute_combined_preview_bounds(&compacted)?;
        let (out_w, out_h, scale) = fit_bounds_to_thumbnail(bounds, max_w, max_h);

        let screen_dc = unsafe { GetDC(std::ptr::null_mut()) };
        if screen_dc.is_null() {
            return None;
        }
        let dst_dc = unsafe { CreateCompatibleDC(screen_dc) };
        if dst_dc.is_null() {
            unsafe { ReleaseDC(std::ptr::null_mut(), screen_dc) };
            return None;
        }

        let bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: out_w,
                biHeight: -out_h,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB,
                biSizeImage: 0,
                biXPelsPerMeter: 0,
                biYPelsPerMeter: 0,
                biClrUsed: 0,
                biClrImportant: 0,
            },
            bmiColors: [Default::default(); 1],
        };

        let mut bits: *mut c_void = std::ptr::null_mut();
        let hbitmap = unsafe {
            CreateDIBSection(
                dst_dc,
                &bmi,
                DIB_RGB_COLORS,
                &mut bits,
                std::ptr::null_mut(),
                0,
            )
        };
        if hbitmap.is_null() {
            unsafe {
                DeleteDC(dst_dc);
                ReleaseDC(std::ptr::null_mut(), screen_dc);
            }
            return None;
        }

        let old_dst_bmp = unsafe { SelectObject(dst_dc, hbitmap) };
        unsafe { SetStretchBltMode(dst_dc, HALFTONE) };

        for rect in compacted {
            if !rect.visible {
                continue;
            }
            let Some(child_hwnd) = items
                .iter()
                .find(|(orig, _)| orig.scope_id == rect.scope_id)
                .and_then(|(_, hwnd)| *hwnd)
            else {
                continue;
            };
            let src_dc = unsafe { CreateCompatibleDC(screen_dc) };
            let src_bmp =
                unsafe { CreateCompatibleBitmap(screen_dc, rect.width.max(1), rect.height.max(1)) };
            if !src_dc.is_null() && !src_bmp.is_null() {
                let old_src_bmp = unsafe { SelectObject(src_dc, src_bmp) };
                let ok = unsafe { PrintWindow(child_hwnd, src_dc, PW_RENDERFULLCONTENT) };
                if ok != 0 {
                    let dx = ((rect.x - bounds.x) as f64 * scale).round() as i32;
                    let dy = ((rect.y - bounds.y) as f64 * scale).round() as i32;
                    let dw = ((rect.width as f64) * scale).round().max(1.0) as i32;
                    let dh = ((rect.height as f64) * scale).round().max(1.0) as i32;
                    unsafe {
                        StretchBlt(
                            dst_dc,
                            dx,
                            dy,
                            dw,
                            dh,
                            src_dc,
                            0,
                            0,
                            rect.width.max(1),
                            rect.height.max(1),
                            SRCCOPY,
                        );
                    }
                }
                unsafe { SelectObject(src_dc, old_src_bmp) };
            }
            if !src_bmp.is_null() {
                unsafe { DeleteObject(src_bmp) };
            }
            if !src_dc.is_null() {
                unsafe { DeleteDC(src_dc) };
            }
        }

        unsafe {
            SelectObject(dst_dc, old_dst_bmp);
            DeleteDC(dst_dc);
            ReleaseDC(std::ptr::null_mut(), screen_dc);
        }
        Some(hbitmap)
    }

    unsafe extern "system" fn preview_wndproc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        let key = hwnd as isize;
        let (orig_wndproc, app_handle) = {
            let guard = preview_hooks().lock();
            match guard.get(&key) {
                Some(ctx) => (ctx.orig_wndproc, Some(ctx.app_handle.clone())),
                None => (0, None),
            }
        };

        if msg == WM_DWMSENDICONICTHUMBNAIL
            && let Some(app) = app_handle.as_ref()
            && let Some(api) = dwm_api()
        {
            let max_w = ((lparam as usize) & 0xFFFF) as i32;
            let max_h = (((lparam as usize) >> 16) & 0xFFFF) as i32;
            if let Some(hbmp) = unsafe { render_combined_bitmap(app, max_w, max_h) } {
                unsafe { (api.set_iconic_thumbnail)(hwnd, hbmp, 0) };
                unsafe { DeleteObject(hbmp) };
                return 0;
            }
        } else if msg == WM_DWMSENDICONICLIVEPREVIEWBITMAP
            && let Some(app) = app_handle.as_ref()
            && let Some(api) = dwm_api()
            && let Some(hbmp) = unsafe { render_combined_bitmap(app, 1280, 720) }
        {
            unsafe { (api.set_iconic_live_preview_bitmap)(hwnd, hbmp, std::ptr::null(), 0) };
            unsafe { DeleteObject(hbmp) };
            return 0;
        } else if msg == WM_NCDESTROY {
            preview_hooks().lock().remove(&key);
        }

        if orig_wndproc != 0 {
            let proc_fn: WNDPROC = unsafe { std::mem::transmute(orig_wndproc) };
            unsafe { CallWindowProcW(proc_fn, hwnd, msg, wparam, lparam) }
        } else {
            0
        }
    }

    pub fn register_taskbar_preview(win: &tauri::WebviewWindow) {
        let Ok(raw_hwnd) = win.hwnd() else {
            return;
        };
        let hwnd = raw_hwnd.0 as HWND;
        let key = hwnd as isize;
        if preview_hooks().lock().contains_key(&key) {
            return;
        }
        let Some(api) = dwm_api() else {
            return;
        };

        let enable: BOOL = 1;
        unsafe {
            (api.set_window_attribute)(
                hwnd,
                DWMWA_FORCE_ICONIC_REPRESENTATION,
                (&raw const enable).cast(),
                std::mem::size_of::<BOOL>() as u32,
            );
            (api.set_window_attribute)(
                hwnd,
                DWMWA_HAS_ICONIC_BITMAP,
                (&raw const enable).cast(),
                std::mem::size_of::<BOOL>() as u32,
            );
        }

        let new_proc = preview_wndproc as *const () as isize;
        let orig = unsafe { SetWindowLongPtrW(hwnd, GWLP_WNDPROC, new_proc) };
        if orig != 0 {
            preview_hooks().lock().insert(
                key,
                PreviewContext {
                    orig_wndproc: orig,
                    app_handle: win.app_handle().clone(),
                },
            );
        }
    }

    pub fn invalidate_taskbar_preview(app_handle: &tauri::AppHandle) {
        let Some(api) = dwm_api() else {
            return;
        };
        let Some(win0) = app_handle.get_webview_window("subchar_window_0") else {
            return;
        };
        if let Ok(raw_hwnd) = win0.hwnd() {
            let hwnd = raw_hwnd.0 as HWND;
            unsafe {
                (api.invalidate_iconic_bitmaps)(hwnd);
            }
        }
    }
}

#[cfg(target_os = "windows")]
pub use win32::{invalidate_taskbar_preview, register_taskbar_preview};

#[cfg(not(target_os = "windows"))]
pub fn register_taskbar_preview(_win: &tauri::WebviewWindow) {}

#[cfg(not(target_os = "windows"))]
pub fn invalidate_taskbar_preview(_app_handle: &tauri::AppHandle) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_compute_combined_preview_bounds_includes_hidden_scope_space() {
        let rects = [
            ScopePreviewRect {
                scope_id: 0,
                x: 800,
                y: 400,
                width: 200,
                height: 360,
                visible: true,
            },
            ScopePreviewRect {
                scope_id: 1,
                x: 550,
                y: 450,
                width: 180,
                height: 300,
                visible: true,
            },
            // 非表示状態の 3 キャラクター目 (scope 2) もスペースとして確保される
            ScopePreviewRect {
                scope_id: 2,
                x: 300,
                y: 420,
                width: 160,
                height: 320,
                visible: false,
            },
        ];

        let bounds = compute_combined_preview_bounds(&rects).unwrap();
        assert_eq!(
            bounds,
            PreviewBounds {
                x: 300,
                y: 400,
                width: 700,
                height: 360,
            }
        );

        let (tw, th, scale) = fit_bounds_to_thumbnail(bounds, 200, 120);
        assert!(tw <= 200);
        assert!(th <= 120);
        assert!(scale > 0.0 && scale <= 1.0);
    }

    #[test]
    fn test_compact_rects_handles_unplaced_origin_and_large_gaps() {
        let rects = [
            ScopePreviewRect {
                scope_id: 0,
                x: 1600,
                y: 600,
                width: 200,
                height: 360,
                visible: true,
            },
            // 離れた位置の 2 人目
            ScopePreviewRect {
                scope_id: 1,
                x: 900,
                y: 620,
                width: 180,
                height: 320,
                visible: true,
            },
            // 未配置 (0,0) で非表示の 3 人目
            ScopePreviewRect {
                scope_id: 2,
                x: 0,
                y: 0,
                width: 200,
                height: 360,
                visible: false,
            },
        ];

        let compacted = compact_rects_for_thumbnail(&rects, 16);
        let bounds = compute_combined_preview_bounds(&compacted).unwrap();
        // (0,0) まで広がらず、左隣のスペース＋最大16pxギャップに収まる
        assert!(bounds.x > 1000);
        assert!(bounds.width <= 200 + 16 + 180 + 16 + 200);
    }
}
