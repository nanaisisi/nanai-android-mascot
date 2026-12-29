//! UKADOC Property System 仕様に準拠したプロパティ評価エンジンモジュール

pub mod dynamic_rules;
pub mod rules;
pub mod static_rules;

use crate::common::models::GhostInfo;
use dynamic_rules::evaluate_dynamic_property;
use static_rules::evaluate_static_property;

#[derive(Debug, Clone, Default)]
pub struct SystemMonitorInfo {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
    pub work_left: i32,
    pub work_top: i32,
    pub work_right: i32,
    pub work_bottom: i32,
    pub scale_factor: f64,
    pub bpp: u32,
    pub is_primary: bool,
}

#[derive(Debug, Clone, Default)]
pub struct PropertyBalloonInfo {
    pub dir_name: String,
    pub name: String,
    pub path: String,
    pub uuid: Option<String>,
    pub craftman: Option<String>,
    pub craftman_url: Option<String>,
    pub is_private: bool,
}

fn evaluate_balloon_field(b: &PropertyBalloonInfo, prop: &str) -> String {
    match prop {
        "" | "name" => b.name.clone(),
        "path" => b.path.clone(),
        "dir" | "dirname" => b.dir_name.clone(),
        "uuid" => b.uuid.clone().unwrap_or_default(),
        "craftman" | "craftmanw" => b.craftman.clone().unwrap_or_default(),
        "craftmanurl" => b.craftman_url.clone().unwrap_or_default(),
        _ => String::new(),
    }
}

/// Evaluate `balloonlist.*` / `balloonlist(KEY).*` queries (SSP 2.9.54: private balloons of current ghost come first, then shared balloons).
fn evaluate_balloonlist_property(q: &str, balloons: &[PropertyBalloonInfo]) -> Option<String> {
    if q == "balloonlist.count" {
        return Some(balloons.len().to_string());
    }
    if let Some(rest) = q.strip_prefix("balloonlist.index(") {
        let (idx_str, prop) = if let Some((i, p)) = rest.split_once(").") {
            (i, p)
        } else if let Some(i) = rest.strip_suffix(')') {
            (i, "")
        } else {
            return Some(String::new());
        };
        let Ok(idx) = idx_str.trim().parse::<usize>() else {
            return Some(String::new());
        };
        return Some(
            balloons
                .get(idx)
                .map(|b| evaluate_balloon_field(b, prop))
                .unwrap_or_default(),
        );
    }
    if let Some(rest) = q.strip_prefix("balloonlist(") {
        let (key_raw, prop) = if let Some((k, p)) = rest.split_once(").") {
            (k, p)
        } else if let Some(k) = rest.strip_suffix(')') {
            (k, "")
        } else {
            return Some(String::new());
        };
        let key = key_raw.trim();
        let leaf = key
            .trim_end_matches(['/', '\\'])
            .rsplit(['/', '\\'])
            .next()
            .unwrap_or(key);
        // 優先順: ID・パス・フォルダ名・名前（先頭＝専用バルーン優先）、いずれにも一致しない場合 UUID 照合
        let found = balloons
            .iter()
            .find(|b| {
                b.path.trim().to_lowercase() == key
                    || b.dir_name.trim().to_lowercase() == key
                    || b.dir_name.trim().to_lowercase() == leaf
                    || b.name.trim().to_lowercase() == key
            })
            .or_else(|| {
                balloons.iter().find(|b| {
                    b.uuid
                        .as_deref()
                        .is_some_and(|u| u.trim().eq_ignore_ascii_case(key))
                })
            });
        return Some(
            found
                .map(|b| evaluate_balloon_field(b, prop))
                .unwrap_or_default(),
        );
    }
    None
}

/// Evaluate property system queries with optional active GhostInfo, app context, monitors, window_mode, and available balloons (private first, then shared)
pub fn evaluate_property_query_with_balloons(
    query: &str,
    ghost: Option<&GhostInfo>,
    active_ghost_count: Option<usize>,
    monitors: &[SystemMonitorInfo],
    window_mode: Option<&str>,
    balloons: &[PropertyBalloonInfo],
) -> String {
    let q = query.trim().to_lowercase();

    if !balloons.is_empty()
        && let Some(val) = evaluate_balloonlist_property(&q, balloons)
    {
        return val;
    }

    evaluate_property_query_full(query, ghost, active_ghost_count, monitors, window_mode)
}

/// Evaluate property system queries with optional active GhostInfo, app context, monitors, and window_mode
pub fn evaluate_property_query_full(
    query: &str,
    ghost: Option<&GhostInfo>,
    active_ghost_count: Option<usize>,
    monitors: &[SystemMonitorInfo],
    window_mode: Option<&str>,
) -> String {
    let q = query.trim().to_lowercase();

    if let Some(g) = ghost {
        match q.as_str() {
            "currentghost.name" | "name" => return g.name().to_string(),
            "currentghost.path" => return g.path().to_string(),
            "currentghost.craftman" | "craftman" | "craftmanw" => {
                return g.craftman().unwrap_or("").to_string();
            }
            "currentghost.craftmanurl" | "craftmanurl" => {
                return g.craftman_url().unwrap_or("").to_string();
            }
            "sakuraname" | "sakura.name" => return g.sakura_name().unwrap_or("").to_string(),
            "keroname" | "kero.name" => return g.kero_name().unwrap_or("").to_string(),
            "version" => return g.version().unwrap_or("").to_string(),
            "update_result" => return g.update_result().unwrap_or("none").to_string(),
            "update_date" => return g.update_date().unwrap_or("").to_string(),
            "install_date" => return g.install_date().unwrap_or("").to_string(),
            "update_time"
            | "system.update.time"
            | "update.lasttime"
            | "history.update.lasttime" => {
                if let Some(ud) = g.update_date() {
                    let trimmed = ud.trim();
                    if !trimmed.is_empty() && !trimmed.starts_with("1970") {
                        return trimmed.to_string();
                    }
                }
                return "".to_string();
            }
            "recommended.balloon" | "recommended_balloon" => {
                return g.recommended_balloon().unwrap_or("").to_string();
            }
            "recommended.balloon.path" => {
                return g.recommended_balloon_path().unwrap_or("").to_string();
            }
            "default.balloon.path" => {
                return g.default_balloon_path().unwrap_or("").to_string();
            }
            "ghostlist.index(0).name" | "ghostlist.index(0)" | "ghostlist.current.name" => {
                return g.name().to_string();
            }
            "ghostlist.index(0).path" | "ghostlist.current.path" => return g.path().to_string(),
            "ghostlist.count" | "activeghostlist.count" => {
                return active_ghost_count.unwrap_or(1).max(1).to_string();
            }
            "currentghost.shelllist.count" => {
                return g.shells().len().max(1).to_string();
            }
            "currentghost.shelllist.current.name" | "currentghost.shelllist.current" => {
                return g
                    .shells()
                    .first()
                    .map(|s| s.name.as_str())
                    .unwrap_or("master")
                    .to_string();
            }
            "currentghost.scope.count" => {
                return g.num_characters().max(1).to_string();
            }
            _ => {}
        }

        // Evaluate ghostlist(KEY).property_name
        if let Some(ghost_prop) = q.strip_prefix("ghostlist(")
            && let Some(idx) = ghost_prop.find(").")
        {
            let key = &ghost_prop[..idx];
            let prop = &ghost_prop[idx + 2..];
            if key == g.name().to_lowercase()
                || key == g.path().to_lowercase()
                || key == g.sakura_name().unwrap_or("").to_lowercase()
            {
                return match prop {
                    "name" => g.name().to_string(),
                    "sakuraname" | "sakura.name" => g.sakura_name().unwrap_or("").to_string(),
                    "keroname" | "kero.name" => g.kero_name().unwrap_or("").to_string(),
                    "craftman" | "craftmanw" => g.craftman().unwrap_or("").to_string(),
                    "craftmanurl" => g.craftman_url().unwrap_or("").to_string(),
                    "path" => g.path().to_string(),
                    "version" => g.version().unwrap_or("").to_string(),
                    _ => String::new(),
                };
            }
        }

        // Evaluate currentghost.shelllist(KEY).property_name
        if let Some(shell_prop) = q.strip_prefix("currentghost.shelllist(")
            && let Some(idx) = shell_prop.find(").")
        {
            let key = &shell_prop[..idx];
            let prop = &shell_prop[idx + 2..];
            if let Some(s) = g
                .shells()
                .iter()
                .find(|s| s.name.to_lowercase() == key || s.path.to_lowercase() == key)
            {
                return match prop {
                    "name" => s.name.clone(),
                    "path" => s.path.clone(),
                    "display_name" => s.display_name.clone().unwrap_or_default(),
                    _ => String::new(),
                };
            }
        }
    } else {
        match q.as_str() {
            "currentghost.name"
            | "name"
            | "currentghost.path"
            | "ghostlist.index(0).name"
            | "ghostlist.index(0)"
            | "ghostlist.index(0).path"
            | "craftman"
            | "craftmanw"
            | "craftmanurl"
            | "sakuraname"
            | "keroname" => return String::new(),
            "ghostlist.count" => return "0".to_string(),
            _ => {}
        }
    }

    if let Some(val) = evaluate_static_property(&q) {
        val
    } else {
        evaluate_dynamic_property(&q, query, monitors, window_mode)
    }
}

pub fn evaluate_property_query_with_ghost_info(
    query: &str,
    ghost: Option<&GhostInfo>,
    active_ghost_count: Option<usize>,
) -> String {
    evaluate_property_query_full(query, ghost, active_ghost_count, &[], None)
}

pub fn evaluate_property_query_with_context(
    query: &str,
    current_ghost_name: Option<&str>,
    active_ghost_count: Option<usize>,
) -> String {
    if let Some(ghost_name) = current_ghost_name {
        let dummy_ghost = GhostInfo {
            name: ghost_name.to_string(),
            path: format!("ghost/{}", ghost_name),
            ..Default::default()
        };
        evaluate_property_query_with_ghost_info(query, Some(&dummy_ghost), active_ghost_count)
    } else {
        evaluate_property_query_with_ghost_info(query, None, active_ghost_count)
    }
}

/// Evaluate property system queries conforming to UKADOC propertysystem spec (default context)
pub fn evaluate_property_query(query: &str) -> String {
    evaluate_property_query_with_context(query, None, None)
}
