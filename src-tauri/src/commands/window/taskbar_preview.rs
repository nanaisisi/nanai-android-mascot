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

/// キャラクター間の過剰な空白を詰めて（最大 `max_gap` px、最小 `4` px）、サムネイル内でキャラが大きく見えるように再配置する。
/// 未配置（`!visible && x == 0 && y == 0`）のスコープは基準スコープ（`scope_id - 1` 等）の左隣へ仮置きしたうえで重複なく整列する。
pub(crate) fn compact_rects_for_thumbnail(
    rects: &[ScopePreviewRect],
    max_gap: i32,
) -> Vec<ScopePreviewRect> {
    let valid: Vec<ScopePreviewRect> = rects
        .iter()
        .copied()
        .filter(|r| r.width > 0 && r.height > 0)
        .collect();
    if valid.is_empty() {
        return Vec::new();
    }

    let mut placed: Vec<ScopePreviewRect> = valid
        .iter()
        .copied()
        .filter(|r| r.visible || r.x != 0 || r.y != 0)
        .collect();
    let unplaced: Vec<ScopePreviewRect> = valid
        .iter()
        .copied()
        .filter(|r| !r.visible && r.x == 0 && r.y == 0)
        .collect();

    if placed.is_empty() {
        let mut cursor_x = 0_i32;
        for mut r in unplaced {
            r.width = r.width.clamp(100, 200);
            r.height = r.height.max(120);
            r.x = cursor_x;
            r.y = 0;
            cursor_x += r.width + max_gap;
            placed.push(r);
        }
        return placed;
    }

    let ref_w = placed
        .iter()
        .map(|r| r.width)
        .max()
        .unwrap_or(140)
        .clamp(100, 200);
    let ref_h = placed
        .iter()
        .map(|r| r.height)
        .max()
        .unwrap_or(240)
        .max(120);

    for mut r in unplaced {
        let anchor = placed
            .iter()
            .find(|p| p.scope_id == r.scope_id - 1)
            .or_else(|| placed.iter().min_by_key(|p| p.x))
            .copied()
            .unwrap_or(placed[0]);
        r.width = ref_w;
        r.height = ref_h;
        r.x = anchor.x - r.width - max_gap;
        r.y = anchor.y;
        placed.push(r);
    }

    placed.sort_by_key(|r| (r.x, r.scope_id));

    let base_y = placed.iter().map(|r| r.y).min().unwrap_or(0);
    let mut cursor_x = placed[0].x;
    for (idx, r) in placed.iter_mut().enumerate() {
        if idx == 0 {
            cursor_x = r.x + r.width;
        } else {
            let gap = r.x - cursor_x;
            if gap > max_gap {
                r.x = cursor_x + max_gap;
            } else if gap < 4 {
                r.x = cursor_x + 4;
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
    type WinBool = i32;
    use windows_sys::Win32::Graphics::Gdi::{
        BI_RGB, BITMAPINFO, BITMAPINFOHEADER, CreateCompatibleDC, CreateDIBSection, DIB_RGB_COLORS,
        DeleteDC, DeleteObject, GetDC, HBITMAP, HDC, ReleaseDC, SelectObject,
    };
    use windows_sys::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
    use windows_sys::Win32::System::Registry::{
        HKEY, HKEY_CURRENT_USER, KEY_READ, REG_DWORD, RegCloseKey, RegOpenKeyExW, RegQueryValueExW,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CallWindowProcW, GWLP_WNDPROC, SetWindowLongPtrW, WNDPROC,
    };

    const DWMWA_FORCE_ICONIC_REPRESENTATION: u32 = 7;
    const DWMWA_HAS_ICONIC_BITMAP: u32 = 10;
    const WM_NCDESTROY: u32 = 0x0082;
    const WM_DWMSENDICONICTHUMBNAIL: u32 = 0x0323;
    const WM_DWMSENDICONICLIVEPREVIEWBITMAP: u32 = 0x0326;
    const PW_RENDERFULLCONTENT: u32 = 0x00000002;

    type FnDwmSetWindowAttribute = unsafe extern "system" fn(HWND, u32, *const c_void, u32) -> i32;
    type FnDwmSetIconicThumbnail = unsafe extern "system" fn(HWND, HBITMAP, u32) -> i32;
    type FnDwmSetIconicLivePreviewBitmap =
        unsafe extern "system" fn(HWND, HBITMAP, *const POINT, u32) -> i32;
    type FnDwmInvalidateIconicBitmaps = unsafe extern "system" fn(HWND) -> i32;

    #[link(name = "user32")]
    unsafe extern "system" {
        fn PrintWindow(hwnd: HWND, hdc_blt: HDC, n_flags: u32) -> WinBool;
    }

    /// Windows タスクバーのテーマ（ライト / ダーク）を判定し、背景と反対になる区切り線色 (Premultiplied ARGB) を返す。
    fn separator_line_premultiplied_argb() -> u32 {
        let mut is_light = false;
        let subkey: Vec<u16> =
            "Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize\0"
                .encode_utf16()
                .collect();
        let val_name: Vec<u16> = "SystemUsesLightTheme\0".encode_utf16().collect();
        let mut hkey: HKEY = std::ptr::null_mut();
        if unsafe { RegOpenKeyExW(HKEY_CURRENT_USER, subkey.as_ptr(), 0, KEY_READ, &mut hkey) } == 0
        {
            let mut val: u32 = 0;
            let mut val_type: u32 = 0;
            let mut val_size: u32 = std::mem::size_of::<u32>() as u32;
            let status = unsafe {
                RegQueryValueExW(
                    hkey,
                    val_name.as_ptr(),
                    std::ptr::null(),
                    &mut val_type,
                    (&raw mut val).cast(),
                    &mut val_size,
                )
            };
            unsafe { RegCloseKey(hkey) };
            if status == 0 && val_type == REG_DWORD {
                is_light = val != 0;
            }
        }
        if is_light {
            // ライト背景に対して半透明の黒系
            0x6E00_0000
        } else {
            // ダーク背景に対して半透明の白系 (alpha=0x6E, R=G=B=0x6E)
            0x6E6E_6E6E
        }
    }

    /// WebView2 の `PrintWindow` が透明領域を不透明な黒 (`RGB ≈ 0`) で埋めた場合、
    /// 外周から連結する黒背景ピクセルのみを透明 (`0`) へ戻す（キャラ内部の黒線画は保護）。
    fn strip_outer_black_background(pixels: &mut [u32], w: i32, h: i32) {
        let is_bg_black = |px: u32| -> bool {
            let a = (px >> 24) & 0xFF;
            if a == 0 {
                return true;
            }
            let r = (px >> 16) & 0xFF;
            let g = (px >> 8) & 0xFF;
            let b = px & 0xFF;
            r <= 12 && g <= 12 && b <= 12
        };

        let w_us = w as usize;
        let h_us = h as usize;
        if w_us == 0 || h_us == 0 {
            return;
        }
        let mut visited = vec![false; w_us * h_us];
        let mut stack = Vec::with_capacity(w_us * 2 + h_us * 2);

        for x in 0..w_us {
            for y in [0, h_us - 1] {
                let idx = y * w_us + x;
                if !visited[idx] && is_bg_black(pixels[idx]) {
                    visited[idx] = true;
                    stack.push((x, y));
                }
            }
        }
        for y in 0..h_us {
            for x in [0, w_us - 1] {
                let idx = y * w_us + x;
                if !visited[idx] && is_bg_black(pixels[idx]) {
                    visited[idx] = true;
                    stack.push((x, y));
                }
            }
        }

        while let Some((cx, cy)) = stack.pop() {
            pixels[cy * w_us + cx] = 0;
            if cx > 0 {
                let ni = cy * w_us + (cx - 1);
                if !visited[ni] && is_bg_black(pixels[ni]) {
                    visited[ni] = true;
                    stack.push((cx - 1, cy));
                }
            }
            if cx + 1 < w_us {
                let ni = cy * w_us + (cx + 1);
                if !visited[ni] && is_bg_black(pixels[ni]) {
                    visited[ni] = true;
                    stack.push((cx + 1, cy));
                }
            }
            if cy > 0 {
                let ni = (cy - 1) * w_us + cx;
                if !visited[ni] && is_bg_black(pixels[ni]) {
                    visited[ni] = true;
                    stack.push((cx, cy - 1));
                }
            }
            if cy + 1 < h_us {
                let ni = (cy + 1) * w_us + cx;
                if !visited[ni] && is_bg_black(pixels[ni]) {
                    visited[ni] = true;
                    stack.push((cx, cy + 1));
                }
            }
        }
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
                type FarProc = unsafe extern "system" fn() -> isize;
                Some(DwmApi {
                    set_window_attribute: std::mem::transmute::<FarProc, FnDwmSetWindowAttribute>(
                        p_attr,
                    ),
                    set_iconic_thumbnail: std::mem::transmute::<FarProc, FnDwmSetIconicThumbnail>(
                        p_thumb,
                    ),
                    set_iconic_live_preview_bitmap: std::mem::transmute::<
                        FarProc,
                        FnDwmSetIconicLivePreviewBitmap,
                    >(p_live),
                    invalidate_iconic_bitmaps: std::mem::transmute::<
                        FarProc,
                        FnDwmInvalidateIconicBitmaps,
                    >(p_inv),
                })
            })
            .as_ref()
    }

    use super::CachedPreviewImage;

    static PREVIEW_IMAGE_CACHE: OnceLock<Mutex<HashMap<i32, CachedPreviewImage>>> = OnceLock::new();
    static LAST_KNOWN_RECTS: OnceLock<Mutex<HashMap<i32, ScopePreviewRect>>> = OnceLock::new();

    fn preview_image_cache() -> &'static Mutex<HashMap<i32, CachedPreviewImage>> {
        PREVIEW_IMAGE_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
    }

    fn last_known_rects() -> &'static Mutex<HashMap<i32, ScopePreviewRect>> {
        LAST_KNOWN_RECTS.get_or_init(|| Mutex::new(HashMap::new()))
    }

    pub fn update_preview_image_cache(scope_id: i32, src: &str) {
        if src.is_empty() {
            preview_image_cache().lock().remove(&scope_id);
            return;
        }
        let Some(image) = super::decode_preview_data_url(src) else {
            return;
        };
        preview_image_cache().lock().insert(scope_id, image);
    }

    pub fn clear_extra_preview_images() {
        preview_image_cache()
            .lock()
            .retain(|&scope_id, _| scope_id < 2);
        last_known_rects()
            .lock()
            .retain(|&scope_id, _| scope_id < 2);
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
                // まだ一度も表示（生成）されていないスコープでも、定義済み枠としてスペースを確保する
                list.push((
                    ScopePreviewRect {
                        scope_id,
                        x: 0,
                        y: 0,
                        width: 100,
                        height: 240,
                        visible: false,
                    },
                    None,
                ));
                continue;
            };
            let is_minimized = win.is_minimized().unwrap_or(false);
            if is_minimized {
                if let Some(mut known) = last_known_rects().lock().get(&scope_id).copied() {
                    known.visible = preview_image_cache().lock().contains_key(&scope_id);
                    list.push((known, None));
                    continue;
                }
                list.push((
                    ScopePreviewRect {
                        scope_id,
                        x: 0,
                        y: 0,
                        width: 100,
                        height: 240,
                        visible: false,
                    },
                    None,
                ));
                continue;
            }
            let Ok(pos) = win.outer_position() else {
                continue;
            };
            let Ok(size) = win.outer_size() else {
                continue;
            };
            let visible = win.is_visible().unwrap_or(false);
            let hwnd = win.hwnd().ok().map(|h| h.0 as HWND);
            let rect = if visible {
                let r = ScopePreviewRect {
                    scope_id,
                    x: pos.x,
                    y: pos.y,
                    width: size.width as i32,
                    height: size.height as i32,
                    visible: true,
                };
                if pos.x > -30_000 && pos.y > -30_000 && r.width > 0 && r.height > 0 {
                    last_known_rects().lock().insert(scope_id, r);
                }
                r
            } else if let Some(mut known) = last_known_rects().lock().get(&scope_id).copied() {
                // 一度表示された後に非表示になったスコープは、最後の正常座標とサイズを維持する
                known.visible = false;
                known
            } else {
                // まだ一度も表示されていないプリロード済みウィンドウは OS 仮座標を破棄して未配置扱いにする
                ScopePreviewRect {
                    scope_id,
                    x: 0,
                    y: 0,
                    width: size.width as i32,
                    height: size.height as i32,
                    visible: false,
                }
            };
            list.push((rect, hwnd));
        }
        list
    }

    struct CapturedScope {
        rect: ScopePreviewRect,
        src_dc: HDC,
        src_bmp: HBITMAP,
        old_bmp: *mut c_void,
        bits: *mut u32,
        src_w: i32,
        crop_x: i32,
        crop_y: i32,
        crop_w: i32,
        crop_h: i32,
    }

    unsafe fn capture_scope_from_cache(
        screen_dc: HDC,
        rect: ScopePreviewRect,
    ) -> Option<CapturedScope> {
        let cached_opt = {
            let guard = preview_image_cache().lock();
            guard.get(&rect.scope_id).map(|c| {
                (
                    c.width,
                    c.height,
                    c.crop_x,
                    c.crop_y,
                    c.crop_w,
                    c.crop_h,
                    c.bgra_premultiplied.clone(),
                )
            })
        };
        let (w, h, crop_x, crop_y, crop_w, crop_h, src_pixels) = cached_opt?;
        if w <= 0 || h <= 0 || src_pixels.len() != (w as usize) * (h as usize) {
            return None;
        }

        let src_dc = unsafe { CreateCompatibleDC(screen_dc) };
        if src_dc.is_null() {
            return None;
        }
        let bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w,
                biHeight: -h,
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
        let src_bmp = unsafe {
            CreateDIBSection(
                src_dc,
                &bmi,
                DIB_RGB_COLORS,
                &mut bits,
                std::ptr::null_mut(),
                0,
            )
        };
        if src_bmp.is_null() || bits.is_null() {
            if !src_bmp.is_null() {
                unsafe { DeleteObject(src_bmp) };
            }
            unsafe { DeleteDC(src_dc) };
            return None;
        }
        let old_bmp = unsafe { SelectObject(src_dc, src_bmp) };
        let dst_slice =
            unsafe { std::slice::from_raw_parts_mut(bits.cast::<u32>(), src_pixels.len()) };
        dst_slice.copy_from_slice(&src_pixels);

        let scale_x = (rect.width.max(1) as f64) / (w as f64);
        let scale_y = (rect.height.max(1) as f64) / (h as f64);
        let mut cropped_rect = rect;
        cropped_rect.x = rect.x + ((crop_x as f64) * scale_x).round() as i32;
        cropped_rect.y = rect.y + ((crop_y as f64) * scale_y).round() as i32;
        cropped_rect.width = ((crop_w as f64) * scale_x).round().max(1.0) as i32;
        cropped_rect.height = ((crop_h as f64) * scale_y).round().max(1.0) as i32;

        Some(CapturedScope {
            rect: cropped_rect,
            src_dc,
            src_bmp,
            old_bmp,
            bits: bits.cast::<u32>(),
            src_w: w,
            crop_x,
            crop_y,
            crop_w,
            crop_h,
        })
    }

    unsafe fn capture_scope_cropped(
        screen_dc: HDC,
        rect: ScopePreviewRect,
        hwnd: HWND,
    ) -> Option<CapturedScope> {
        let w = rect.width.max(1);
        let h = rect.height.max(1);
        let src_dc = unsafe { CreateCompatibleDC(screen_dc) };
        if src_dc.is_null() {
            return None;
        }
        let bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w,
                biHeight: -h,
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
        let src_bmp = unsafe {
            CreateDIBSection(
                src_dc,
                &bmi,
                DIB_RGB_COLORS,
                &mut bits,
                std::ptr::null_mut(),
                0,
            )
        };
        if src_bmp.is_null() || bits.is_null() {
            if !src_bmp.is_null() {
                unsafe { DeleteObject(src_bmp) };
            }
            unsafe { DeleteDC(src_dc) };
            return None;
        }
        let old_bmp = unsafe { SelectObject(src_dc, src_bmp) };
        let ok = unsafe { PrintWindow(hwnd, src_dc, PW_RENDERFULLCONTENT) };
        if ok == 0 {
            unsafe {
                SelectObject(src_dc, old_bmp);
                DeleteObject(src_bmp);
                DeleteDC(src_dc);
            }
            return None;
        }

        // WebView2 の透明領域が黒で埋まった場合の外周黒背景を除去してからバウンディングボックスを検出
        let pixel_count = (w as usize) * (h as usize);
        let pixels = unsafe { std::slice::from_raw_parts_mut(bits.cast::<u32>(), pixel_count) };
        strip_outer_black_background(pixels, w, h);
        let mut min_x = w;
        let mut min_y = h;
        let mut max_x = -1_i32;
        let mut max_y = -1_i32;
        for y in 0..h {
            let row = (y as usize) * (w as usize);
            for x in 0..w {
                if pixels[row + (x as usize)] != 0 {
                    min_x = min_x.min(x);
                    min_y = min_y.min(y);
                    max_x = max_x.max(x);
                    max_y = max_y.max(y);
                }
            }
        }

        let (crop_x, crop_y, crop_w, crop_h) = if max_x >= min_x && max_y >= min_y {
            (
                min_x,
                min_y,
                (max_x - min_x + 1).max(1),
                (max_y - min_y + 1).max(1),
            )
        } else {
            (0, 0, w, h)
        };

        let mut cropped_rect = rect;
        cropped_rect.x = rect.x + crop_x;
        cropped_rect.y = rect.y + crop_y;
        cropped_rect.width = crop_w;
        cropped_rect.height = crop_h;

        Some(CapturedScope {
            rect: cropped_rect,
            src_dc,
            src_bmp,
            old_bmp,
            bits: bits.cast::<u32>(),
            src_w: w,
            crop_x,
            crop_y,
            crop_w,
            crop_h,
        })
    }

    unsafe fn render_combined_bitmap(
        app_handle: &tauri::AppHandle,
        max_w: i32,
        max_h: i32,
    ) -> Option<HBITMAP> {
        let items = collect_scope_rects(app_handle);
        let screen_dc = unsafe { GetDC(std::ptr::null_mut()) };
        if screen_dc.is_null() {
            return None;
        }

        let mut captured: HashMap<i32, CapturedScope> = HashMap::new();
        let mut raw_rects: Vec<ScopePreviewRect> = Vec::with_capacity(items.len());
        for (rect, maybe_hwnd) in items {
            let cap_opt = unsafe { capture_scope_from_cache(screen_dc, rect) }.or_else(|| {
                if rect.visible {
                    maybe_hwnd.and_then(|h| unsafe { capture_scope_cropped(screen_dc, rect, h) })
                } else {
                    None
                }
            });
            if let Some(cap) = cap_opt {
                raw_rects.push(cap.rect);
                captured.insert(rect.scope_id, cap);
            } else {
                raw_rects.push(rect);
            }
        }

        let compacted = compact_rects_for_thumbnail(&raw_rects, 16);
        let Some(bounds) = compute_combined_preview_bounds(&compacted) else {
            for (_, cap) in captured {
                unsafe {
                    SelectObject(cap.src_dc, cap.old_bmp);
                    DeleteObject(cap.src_bmp);
                    DeleteDC(cap.src_dc);
                }
            }
            unsafe { ReleaseDC(std::ptr::null_mut(), screen_dc) };
            return None;
        };
        let (out_w, out_h, scale) = fit_bounds_to_thumbnail(bounds, max_w, max_h);
        let canvas_w = max_w.max(out_w).max(1);
        let canvas_h = max_h.max(out_h).max(1);
        let offset_x = (canvas_w - out_w) / 2;

        let dst_dc = unsafe { CreateCompatibleDC(screen_dc) };
        if dst_dc.is_null() {
            for (_, cap) in captured {
                unsafe {
                    SelectObject(cap.src_dc, cap.old_bmp);
                    DeleteObject(cap.src_bmp);
                    DeleteDC(cap.src_dc);
                }
            }
            unsafe { ReleaseDC(std::ptr::null_mut(), screen_dc) };
            return None;
        }

        let bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: canvas_w,
                biHeight: -canvas_h,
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
        if hbitmap.is_null() || bits.is_null() {
            if !hbitmap.is_null() {
                unsafe { DeleteObject(hbitmap) };
            }
            for (_, cap) in captured {
                unsafe {
                    SelectObject(cap.src_dc, cap.old_bmp);
                    DeleteObject(cap.src_bmp);
                    DeleteDC(cap.src_dc);
                }
            }
            unsafe {
                DeleteDC(dst_dc);
                ReleaseDC(std::ptr::null_mut(), screen_dc);
            }
            return None;
        }

        let dst_count = (canvas_w as usize) * (canvas_h as usize);
        let dst_pixels = unsafe { std::slice::from_raw_parts_mut(bits.cast::<u32>(), dst_count) };
        // 透明 (0) のまま DWM へ渡すことで OS 標準のタスクバーカード背景（ライト/ダーク）が透過適用される
        dst_pixels.fill(0);

        for rect in &compacted {
            if let Some(cap) = captured.get(&rect.scope_id) {
                let dx = offset_x + ((rect.x - bounds.x) as f64 * scale).round() as i32;
                let dw = ((rect.width as f64) * scale).round().max(1.0) as i32;
                let dh = ((rect.height as f64) * scale).round().max(1.0) as i32;
                // キャラクターは常にサムネイル下側に固定
                let dy = canvas_h - dh;

                let src_slice = unsafe {
                    std::slice::from_raw_parts(
                        cap.bits,
                        (cap.src_w as usize) * ((cap.crop_y + cap.crop_h) as usize),
                    )
                };

                for py in 0..dh {
                    let out_y = dy + py;
                    if out_y < 0 || out_y >= canvas_h {
                        continue;
                    }
                    let fy = cap.crop_y as f64
                        + ((py as f64 + 0.5) * cap.crop_h as f64 / dh as f64)
                        - 0.5;
                    let y0 = (fy.floor() as i32).clamp(cap.crop_y, cap.crop_y + cap.crop_h - 1);
                    let y1 = (y0 + 1).min(cap.crop_y + cap.crop_h - 1);
                    let wy1 = (fy - y0 as f64).clamp(0.0, 1.0);
                    let wy0 = 1.0 - wy1;

                    for px in 0..dw {
                        let out_x = dx + px;
                        if out_x < 0 || out_x >= canvas_w {
                            continue;
                        }
                        let fx = cap.crop_x as f64
                            + ((px as f64 + 0.5) * cap.crop_w as f64 / dw as f64)
                            - 0.5;
                        let x0 = (fx.floor() as i32).clamp(cap.crop_x, cap.crop_x + cap.crop_w - 1);
                        let x1 = (x0 + 1).min(cap.crop_x + cap.crop_w - 1);
                        let wx1 = (fx - x0 as f64).clamp(0.0, 1.0);
                        let wx0 = 1.0 - wx1;

                        let p00 = src_slice[(y0 * cap.src_w + x0) as usize];
                        let p10 = src_slice[(y0 * cap.src_w + x1) as usize];
                        let p01 = src_slice[(y1 * cap.src_w + x0) as usize];
                        let p11 = src_slice[(y1 * cap.src_w + x1) as usize];

                        let w00 = wx0 * wy0;
                        let w10 = wx1 * wy0;
                        let w01 = wx0 * wy1;
                        let w11 = wx1 * wy1;

                        let ch = |shift: u32| -> u32 {
                            let v = ((p00 >> shift) & 0xFF) as f64 * w00
                                + ((p10 >> shift) & 0xFF) as f64 * w10
                                + ((p01 >> shift) & 0xFF) as f64 * w01
                                + ((p11 >> shift) & 0xFF) as f64 * w11;
                            (v.round() as u32).min(255)
                        };

                        let a = ch(24);
                        let r = ch(16);
                        let g = ch(8);
                        let b = ch(0);
                        if a == 0 && r == 0 && g == 0 && b == 0 {
                            continue;
                        }
                        let eff_a = if a == 0 { 255 } else { a };
                        let dst_idx = (out_y * canvas_w + out_x) as usize;
                        dst_pixels[dst_idx] = (eff_a << 24)
                            | (r.min(eff_a) << 16)
                            | (g.min(eff_a) << 8)
                            | b.min(eff_a);
                    }
                }
            }
        }

        // キャラクター間のセパレート線（OS 背景の反対色）を描画
        if compacted.len() >= 2 && canvas_h > 8 {
            let sep_color = separator_line_premultiplied_argb();
            let pad_y = (canvas_h / 12).clamp(4, 12);
            for pair in compacted.windows(2) {
                let left_end = offset_x
                    + ((pair[0].x + pair[0].width - bounds.x) as f64 * scale).round() as i32;
                let right_start = offset_x + ((pair[1].x - bounds.x) as f64 * scale).round() as i32;
                if right_start <= left_end + 1 {
                    continue;
                }
                let sep_x = (left_end + right_start) / 2;
                if sep_x > 0 && sep_x < canvas_w {
                    for py in pad_y..(canvas_h - pad_y) {
                        let idx = (py * canvas_w + sep_x) as usize;
                        if dst_pixels[idx] == 0 {
                            dst_pixels[idx] = sep_color;
                        }
                    }
                }
            }
        }

        for (_, cap) in captured {
            unsafe {
                SelectObject(cap.src_dc, cap.old_bmp);
                DeleteObject(cap.src_bmp);
                DeleteDC(cap.src_dc);
            }
        }

        unsafe {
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
            // Microsoft Docs: HIWORD(lParam) = maxWidth, LOWORD(lParam) = maxHeight
            let max_w = (((lparam as usize) >> 16) & 0xFFFF) as i32;
            let max_h = ((lparam as usize) & 0xFFFF) as i32;
            if let Some(hbmp) = unsafe { render_combined_bitmap(app, max_w, max_h) } {
                let hr = unsafe { (api.set_iconic_thumbnail)(hwnd, hbmp, 0) };
                if hr != 0 {
                    eprintln!("⚠️ DwmSetIconicThumbnail failed: 0x{hr:08x} ({max_w}x{max_h})");
                }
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

        let enable: WinBool = 1;
        unsafe {
            (api.set_window_attribute)(
                hwnd,
                DWMWA_FORCE_ICONIC_REPRESENTATION,
                (&raw const enable).cast(),
                std::mem::size_of::<WinBool>() as u32,
            );
            (api.set_window_attribute)(
                hwnd,
                DWMWA_HAS_ICONIC_BITMAP,
                (&raw const enable).cast(),
                std::mem::size_of::<WinBool>() as u32,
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

#[cfg(any(target_os = "windows", test))]
pub(crate) struct CachedPreviewImage {
    pub(crate) width: i32,
    pub(crate) height: i32,
    pub(crate) crop_x: i32,
    pub(crate) crop_y: i32,
    pub(crate) crop_w: i32,
    pub(crate) crop_h: i32,
    pub(crate) bgra_premultiplied: Vec<u32>,
}

#[cfg(any(target_os = "windows", test))]
pub(crate) fn decode_preview_data_url(src: &str) -> Option<CachedPreviewImage> {
    use base64::Engine;
    let (_, b64) = src.split_once(";base64,")?;
    let bytes = base64::engine::general_purpose::STANDARD.decode(b64).ok()?;
    let rgba = image::load_from_memory(&bytes).ok()?.to_rgba8();
    let w = i32::try_from(rgba.width()).ok()?;
    let h = i32::try_from(rgba.height()).ok()?;
    if w <= 0 || h <= 0 {
        return None;
    }

    let mut pixels = Vec::with_capacity((w as usize) * (h as usize));
    let mut min_x = w;
    let mut min_y = h;
    let mut max_x = -1_i32;
    let mut max_y = -1_i32;

    for y in 0..h {
        for x in 0..w {
            let p = rgba.get_pixel(x as u32, y as u32);
            let [r, g, b, a] = p.0;
            if a == 0 {
                pixels.push(0);
                continue;
            }
            min_x = min_x.min(x);
            min_y = min_y.min(y);
            max_x = max_x.max(x);
            max_y = max_y.max(y);
            let a_u32 = u32::from(a);
            let pr = (u32::from(r) * a_u32 + 127) / 255;
            let pg = (u32::from(g) * a_u32 + 127) / 255;
            let pb = (u32::from(b) * a_u32 + 127) / 255;
            pixels.push((a_u32 << 24) | (pr << 16) | (pg << 8) | pb);
        }
    }

    let (crop_x, crop_y, crop_w, crop_h) = if max_x >= min_x && max_y >= min_y {
        (
            min_x,
            min_y,
            (max_x - min_x + 1).max(1),
            (max_y - min_y + 1).max(1),
        )
    } else {
        (0, 0, w, h)
    };
    Some(CachedPreviewImage {
        width: w,
        height: h,
        crop_x,
        crop_y,
        crop_w,
        crop_h,
        bgra_premultiplied: pixels,
    })
}

#[cfg(target_os = "windows")]
pub use win32::{clear_extra_preview_images, invalidate_taskbar_preview, register_taskbar_preview};

#[cfg(not(target_os = "windows"))]
pub fn clear_extra_preview_images() {}

#[cfg(not(target_os = "windows"))]
pub fn register_taskbar_preview(_win: &tauri::WebviewWindow) {}

#[cfg(not(target_os = "windows"))]
pub fn invalidate_taskbar_preview(_app_handle: &tauri::AppHandle) {}

/// 開発パレットの当たり判定オーバーレイ等を含まない純粋なキャラクター画像をタスクバープレビュー用キャッシュへ登録する。
#[tauri::command(rename_all = "snake_case")]
#[allow(non_snake_case)]
pub(crate) async fn set_taskbar_preview_image(
    app_handle: tauri::AppHandle,
    scope_id: Option<i32>,
    scopeId: Option<i32>,
    src: String,
) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let resolved_scope = scope_id.or(scopeId).unwrap_or(0);
        win32::update_preview_image_cache(resolved_scope, &src);
        invalidate_taskbar_preview(&app_handle);
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (&app_handle, &scope_id, &scopeId, &src);
    }
    Ok(())
}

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
        assert_eq!(bounds.x, 900 - 200 - 16);
        assert_eq!(bounds.width, 200 + 16 + 180 + 16 + 200);
    }

    #[test]
    fn test_compact_rects_does_not_overlap_when_visible_scopes_are_close() {
        let rects = [
            ScopePreviewRect {
                scope_id: 0,
                x: 1500,
                y: 600,
                width: 160,
                height: 360,
                visible: true,
            },
            ScopePreviewRect {
                scope_id: 1,
                x: 1320,
                y: 620,
                width: 150,
                height: 320,
                visible: true,
            },
            // 未配置 (0,0) の非表示 3 人目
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
        assert_eq!(compacted.len(), 3);
        // 左から scope 2, scope 1, scope 0 の順に重複なく並び、y 座標も崩れない
        assert_eq!(compacted[0].scope_id, 2);
        assert_eq!(compacted[1].scope_id, 1);
        assert_eq!(compacted[2].scope_id, 0);
        assert!(compacted[0].x + compacted[0].width + 16 <= compacted[1].x);
        assert_eq!(compacted[0].y, 620);
        let bounds = compute_combined_preview_bounds(&compacted).unwrap();
        assert_eq!(bounds.height, 360);
    }
}
