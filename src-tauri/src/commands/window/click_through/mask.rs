use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogicalRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateWindowHitMaskParams {
    pub window_label: Option<String>,
    pub mask_width: u32,
    pub mask_height: u32,
    pub mask_base64: String,
    pub mask_hash: u64,
    pub contained_rect: LogicalRect,
    #[serde(default)]
    pub protected_rects: Vec<LogicalRect>,
    pub enabled: bool,
}

#[derive(Debug, Clone, Default)]
pub struct WindowHitEntry {
    pub generation: u64,
    pub mask: Vec<u8>,
    pub mask_width: u32,
    pub mask_height: u32,
    pub mask_hash: u64,
    pub contained_rect: LogicalRect,
    pub protected_rects: Vec<LogicalRect>,
    pub enabled: bool,
    pub lock_opaque: bool,
    pub last_cursor: Option<(i32, i32)>,
    pub last_win_rect: Option<(i32, i32, u32, u32)>,
    pub last_eval_generation: u64,
    pub current_click_through: bool,
    pub layered_initialized: bool,
}

pub fn is_point_in_rect(x: f64, y: f64, rect: &LogicalRect) -> bool {
    rect.width > 0.0
        && rect.height > 0.0
        && x >= rect.x
        && y >= rect.y
        && x < rect.x + rect.width
        && y < rect.y + rect.height
}

pub fn is_mask_bit_opaque(mask: &[u8], width: u32, height: u32, px: i64, py: i64) -> bool {
    if px < 0 || py < 0 || width == 0 || height == 0 {
        return false;
    }
    let ux = px as u32;
    let uy = py as u32;
    if ux >= width || uy >= height {
        return false;
    }
    let idx = (uy as usize) * (width as usize) + (ux as usize);
    let byte = mask.get(idx >> 3).copied().unwrap_or(0);
    (byte & (1 << (idx & 7))) != 0
}

pub fn evaluate_logical_hit(entry: &WindowHitEntry, local_x: f64, local_y: f64) -> bool {
    if !entry.enabled || entry.lock_opaque {
        return true;
    }
    if entry
        .protected_rects
        .iter()
        .any(|rect| is_point_in_rect(local_x, local_y, rect))
    {
        return true;
    }
    if entry.mask.is_empty() || entry.mask_width == 0 || entry.mask_height == 0 {
        return false;
    }
    if !is_point_in_rect(local_x, local_y, &entry.contained_rect) {
        return false;
    }

    let scale_x = (entry.mask_width as f64) / entry.contained_rect.width;
    let scale_y = (entry.mask_height as f64) / entry.contained_rect.height;
    let px = ((local_x - entry.contained_rect.x) * scale_x).floor() as i64;
    let py = ((local_y - entry.contained_rect.y) * scale_y).floor() as i64;
    is_mask_bit_opaque(&entry.mask, entry.mask_width, entry.mask_height, px, py)
}

pub fn compute_want_click_through(
    entry: &WindowHitEntry,
    cursor_phys: (i32, i32),
    win_pos_phys: (i32, i32),
    win_size_phys: (u32, u32),
    scale_factor: f64,
) -> bool {
    if !entry.enabled || entry.lock_opaque {
        return false;
    }
    let (cx, cy) = cursor_phys;
    let (wx, wy) = win_pos_phys;
    let (ww, wh) = (win_size_phys.0 as i32, win_size_phys.1 as i32);
    if ww <= 0 || wh <= 0 || cx < wx || cy < wy || cx >= wx + ww || cy >= wy + wh {
        return true;
    }

    let safe_scale = if scale_factor.is_finite() && scale_factor > 0.0 {
        scale_factor
    } else {
        1.0
    };
    let local_x = ((cx - wx) as f64) / safe_scale;
    let local_y = ((cy - wy) as f64) / safe_scale;
    !evaluate_logical_hit(entry, local_x, local_y)
}

pub fn resolve_transition(current: bool, want: bool, lock_opaque: bool) -> Option<bool> {
    let target = if lock_opaque { false } else { want };
    if target == current {
        None
    } else {
        Some(target)
    }
}

pub fn should_skip_evaluation(
    entry: &WindowHitEntry,
    cursor: (i32, i32),
    win_rect: (i32, i32, u32, u32),
) -> bool {
    entry.last_cursor == Some(cursor)
        && entry.last_eval_generation == entry.generation
        && entry.last_win_rect == Some(win_rect)
}

pub fn is_cursor_near_window(
    cursor_phys: (i32, i32),
    win_pos_phys: (i32, i32),
    win_size_phys: (u32, u32),
    margin_phys: i32,
) -> bool {
    let (cx, cy) = cursor_phys;
    let (wx, wy) = win_pos_phys;
    let ww = win_size_phys.0 as i32;
    let wh = win_size_phys.1 as i32;
    cx >= wx - margin_phys
        && cy >= wy - margin_phys
        && cx < wx + ww + margin_phys
        && cy < wy + wh + margin_phys
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_entry() -> WindowHitEntry {
        // 4x2 mask: opaque at (1,0) and (2,1)
        // bit indices: (1,0) => idx 1, (2,1) => idx 6
        let mut mask = vec![0u8; 1];
        mask[0] |= 1 << 1;
        mask[0] |= 1 << 6;
        WindowHitEntry {
            generation: 1,
            mask,
            mask_width: 4,
            mask_height: 2,
            mask_hash: 42,
            contained_rect: LogicalRect {
                x: 10.0,
                y: 20.0,
                width: 40.0,
                height: 20.0,
            },
            protected_rects: vec![LogicalRect {
                x: 0.0,
                y: 0.0,
                width: 8.0,
                height: 8.0,
            }],
            enabled: true,
            lock_opaque: false,
            last_cursor: None,
            last_win_rect: None,
            last_eval_generation: 0,
            current_click_through: false,
            layered_initialized: false,
        }
    }

    #[test]
    fn bit_lookup_handles_bounds_and_offsets() {
        let entry = sample_entry();
        assert!(!is_mask_bit_opaque(&entry.mask, 4, 2, 0, 0));
        assert!(is_mask_bit_opaque(&entry.mask, 4, 2, 1, 0));
        assert!(is_mask_bit_opaque(&entry.mask, 4, 2, 2, 1));
        assert!(!is_mask_bit_opaque(&entry.mask, 4, 2, -1, 0));
        assert!(!is_mask_bit_opaque(&entry.mask, 4, 2, 4, 0));
    }

    #[test]
    fn hidpi_and_protected_rects_are_evaluated_accurately() {
        let entry = sample_entry();
        // scale 2.0, window at (100, 100), size (200, 200)
        // local (15, 25) => physical (130, 150) => mask pixel (0, 0) => transparent
        assert!(compute_want_click_through(
            &entry,
            (130, 150),
            (100, 100),
            (200, 200),
            2.0
        ));
        // local (25, 25) => physical (150, 150) => mask pixel (1, 0) => opaque
        assert!(!compute_want_click_through(
            &entry,
            (150, 150),
            (100, 100),
            (200, 200),
            2.0
        ));
        // inside protected rect local (4, 4) => physical (108, 108) => opaque
        assert!(!compute_want_click_through(
            &entry,
            (108, 108),
            (100, 100),
            (200, 200),
            2.0
        ));
    }

    #[test]
    fn outside_window_is_standby_click_through_unless_locked() {
        let mut entry = sample_entry();
        assert!(compute_want_click_through(
            &entry,
            (50, 50),
            (100, 100),
            (200, 200),
            1.0
        ));
        entry.lock_opaque = true;
        assert!(!compute_want_click_through(
            &entry,
            (50, 50),
            (100, 100),
            (200, 200),
            1.0
        ));
    }

    #[test]
    fn resolve_transition_only_emits_on_change_and_respects_lock() {
        assert_eq!(resolve_transition(false, false, false), None);
        assert_eq!(resolve_transition(false, true, false), Some(true));
        assert_eq!(resolve_transition(true, true, false), None);
        assert_eq!(resolve_transition(true, true, true), Some(false));
        assert_eq!(resolve_transition(false, true, true), None);
    }

    #[test]
    fn disabled_or_empty_mask_and_invalid_scale_behave_safely() {
        let mut entry = sample_entry();
        entry.enabled = false;
        assert!(evaluate_logical_hit(&entry, 15.0, 25.0));
        assert!(!compute_want_click_through(
            &entry,
            (15, 25),
            (0, 0),
            (200, 200),
            1.0
        ));

        entry.enabled = true;
        entry.mask.clear();
        // Inside protected rect still hits; outside protected rect is transparent
        assert!(evaluate_logical_hit(&entry, 4.0, 4.0));
        assert!(!evaluate_logical_hit(&entry, 25.0, 25.0));

        // Invalid scale factors (0.0, NaN, negative) fall back to 1.0
        let valid_entry = sample_entry();
        assert!(!compute_want_click_through(
            &valid_entry,
            (125, 125),
            (100, 100),
            (200, 200),
            0.0
        ));
        assert!(!compute_want_click_through(
            &valid_entry,
            (125, 125),
            (100, 100),
            (200, 200),
            f64::NAN
        ));
        assert!(!compute_want_click_through(
            &valid_entry,
            (125, 125),
            (100, 100),
            (200, 200),
            -2.0
        ));
    }

    #[test]
    fn should_skip_evaluation_detects_cursor_generation_and_window_rect_changes() {
        let mut entry = sample_entry();
        let rect = (100, 100, 200, 300);
        assert!(!should_skip_evaluation(&entry, (150, 150), rect));

        entry.last_cursor = Some((150, 150));
        entry.last_eval_generation = entry.generation;
        entry.last_win_rect = Some(rect);
        assert!(should_skip_evaluation(&entry, (150, 150), rect));

        // Cursor moves
        assert!(!should_skip_evaluation(&entry, (151, 150), rect));
        // Window moves while cursor stays still (e.g., Ctrl+Shift+F12 or balloon sync)
        assert!(!should_skip_evaluation(
            &entry,
            (150, 150),
            (120, 100, 200, 300)
        ));
        // Generation advances (surface animation frame)
        entry.generation += 1;
        assert!(!should_skip_evaluation(&entry, (150, 150), rect));
    }

    #[test]
    fn is_cursor_near_window_respects_margin_boundaries() {
        let pos = (100, 200);
        let size = (50, 60);
        let margin = 96;
        assert!(is_cursor_near_window((4, 104), pos, size, margin));
        assert!(!is_cursor_near_window((3, 104), pos, size, margin));
        assert!(is_cursor_near_window((245, 355), pos, size, margin));
        assert!(!is_cursor_near_window((246, 355), pos, size, margin));
    }

    #[test]
    fn base64_lsb_first_mask_matches_frontend_bit_layout() {
        use base64::Engine as _;
        // Frontend packs pixel (1,0) => bit 1 (0x02) and (2,1) => bit 6 (0x40) => byte 0x42 => "Qg=="
        let decoded = base64::engine::general_purpose::STANDARD
            .decode("Qg==")
            .expect("valid base64");
        assert!(is_mask_bit_opaque(&decoded, 4, 2, 1, 0));
        assert!(is_mask_bit_opaque(&decoded, 4, 2, 2, 1));
        assert!(!is_mask_bit_opaque(&decoded, 4, 2, 0, 0));
        assert!(!is_mask_bit_opaque(&decoded, 4, 2, 3, 1));
    }
}
