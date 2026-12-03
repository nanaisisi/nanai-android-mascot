//! シェル `descript.txt` の `seriko.*` 設定抽出

use std::collections::{BTreeMap, HashMap};

pub use nanai_android_mascot_ui::manifest::ShellSerikoConfig;

/// カンマ区切りのスコープ ID 列をパースする（重複排除・順序維持）
pub fn parse_scope_id_list(raw: &str) -> Vec<u32> {
    let mut ids = Vec::new();
    for part in raw.split(',') {
        let trimmed = part.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Ok(id) = trimmed.parse::<u32>()
            && !ids.contains(&id)
        {
            ids.push(id);
        }
    }
    ids
}

/// `descript.txt` のプロパティマップから `ShellSerikoConfig` を抽出する
pub fn extract_shell_seriko_config(props: &HashMap<String, String>) -> ShellSerikoConfig {
    let dpi = props
        .get("seriko.dpi")
        .and_then(|v| v.trim().parse::<u32>().ok())
        .filter(|&v| v > 0);

    let force_disable_crossfade = props
        .get("seriko.force_disable_crossfade")
        .map(|v| {
            let trimmed = v.trim();
            trimmed == "1" || trimmed.eq_ignore_ascii_case("true")
        })
        .unwrap_or(false);

    let zorder = props
        .get("seriko.zorder")
        .map(|v| parse_scope_id_list(v))
        .unwrap_or_default();

    let sticky_window = props
        .get("seriko.sticky-window")
        .map(|v| parse_scope_id_list(v))
        .unwrap_or_default();

    let base_alignment = props
        .get("seriko.alignmenttodesktop")
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty());

    let sakura_alignment_to_desktop = props
        .get("sakura.seriko.alignmenttodesktop")
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .or_else(|| base_alignment.clone());

    let kero_alignment_to_desktop = props
        .get("kero.seriko.alignmenttodesktop")
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .or(base_alignment);

    let mut default_surfaces = BTreeMap::new();
    for (k, v) in props {
        let lower = k.to_ascii_lowercase();
        if let Some(rest) = lower.strip_prefix("char")
            && let Some(num_str) = rest.strip_suffix(".seriko.defaultsurface")
            && let Ok(char_id) = num_str.trim().parse::<i32>()
            && let Ok(surface_id) = v.trim().parse::<i32>()
        {
            default_surfaces.insert(char_id, surface_id);
        } else if lower == "sakura.seriko.defaultsurface"
            && let Ok(surface_id) = v.trim().parse::<i32>()
        {
            default_surfaces.insert(0, surface_id);
        } else if lower == "kero.seriko.defaultsurface"
            && let Ok(surface_id) = v.trim().parse::<i32>()
        {
            default_surfaces.insert(1, surface_id);
        }
    }

    ShellSerikoConfig {
        dpi,
        force_disable_crossfade,
        zorder,
        sticky_window,
        sakura_alignment_to_desktop,
        kero_alignment_to_desktop,
        default_surfaces,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_all_seriko_keys() {
        let mut props = HashMap::new();
        props.insert("seriko.dpi".to_string(), "144".to_string());
        props.insert(
            "seriko.force_disable_crossfade".to_string(),
            "1".to_string(),
        );
        props.insert("seriko.zorder".to_string(), "1, 0, 2, 1".to_string());
        props.insert("seriko.sticky-window".to_string(), "0,1".to_string());
        props.insert(
            "kero.seriko.alignmenttodesktop".to_string(),
            "free".to_string(),
        );
        props.insert(
            "seriko.alignmenttodesktop".to_string(),
            "bottom".to_string(),
        );
        props.insert("sakura.seriko.defaultsurface".to_string(), "0".to_string());
        props.insert("kero.seriko.defaultsurface".to_string(), "10".to_string());
        props.insert("char2.seriko.defaultsurface".to_string(), "200".to_string());

        let cfg = extract_shell_seriko_config(&props);
        assert_eq!(cfg.dpi, Some(144));
        assert!(cfg.force_disable_crossfade);
        assert_eq!(cfg.zorder, vec![1, 0, 2]);
        assert_eq!(cfg.sticky_window, vec![0, 1]);
        assert_eq!(cfg.sakura_alignment_to_desktop.as_deref(), Some("bottom"));
        assert_eq!(cfg.kero_alignment_to_desktop.as_deref(), Some("free"));
        assert_eq!(cfg.default_surfaces.get(&0), Some(&0));
        assert_eq!(cfg.default_surfaces.get(&1), Some(&10));
        assert_eq!(cfg.default_surfaces.get(&2), Some(&200));
    }

    #[test]
    fn handles_invalid_and_empty_values() {
        let mut props = HashMap::new();
        props.insert("seriko.dpi".to_string(), "0".to_string());
        props.insert(
            "seriko.force_disable_crossfade".to_string(),
            "0".to_string(),
        );
        props.insert("seriko.zorder".to_string(), "abc, -1, 3".to_string());

        let cfg = extract_shell_seriko_config(&props);
        assert_eq!(cfg.dpi, None);
        assert!(!cfg.force_disable_crossfade);
        assert_eq!(cfg.zorder, vec![3]);
        assert!(cfg.sticky_window.is_empty());
        assert_eq!(cfg.sakura_alignment_to_desktop, None);
        assert_eq!(cfg.kero_alignment_to_desktop, None);
    }
}
