//! ゴーストマニフェスト解析処理

use super::super::super::descript::read_descript_file;
use super::types::GhostManifest;
use std::collections::BTreeMap;
use std::path::Path;

pub fn parse_ghost_manifest(path: &Path, dir_name: &str) -> GhostManifest {
    let descript_candidates = [
        path.join("ghost").join("master").join("descript.txt"),
        path.join("descript.txt"),
        path.join("install.txt"),
    ];
    let mut meta_map = None;
    for cand in &descript_candidates {
        if let Some(map) = read_descript_file(cand) {
            meta_map = Some(map);
            break;
        }
    }

    let metainfo = read_metainfo_overlay(path);

    let display_name = metainfo
        .as_ref()
        .and_then(|mi| mi.name.clone())
        .or_else(|| {
            meta_map
                .as_ref()
                .and_then(|m| m.get("name").cloned().or_else(|| m.get("title").cloned()))
        })
        .unwrap_or_else(|| dir_name.to_string());

    let version = metainfo
        .as_ref()
        .and_then(|mi| mi.version.clone())
        .or_else(|| meta_map.as_ref().and_then(|m| m.get("version").cloned()));
    let sakura_name = meta_map.as_ref().and_then(|m| {
        m.get("sakura.name")
            .cloned()
            .or_else(|| m.get("sakura.name2").cloned())
    });
    let kero_name = meta_map.as_ref().and_then(|m| m.get("kero.name").cloned());

    let has_kero = meta_map
        .as_ref()
        .is_some_and(|m| m.contains_key("kero.name") || m.contains_key("char1.name"));
    let mut max_char_id = if has_kero { 1 } else { 0 };
    if let Some(ref m) = meta_map {
        for k in m.keys() {
            if let Some(rest) = k.strip_prefix("char")
                && let Some(idx_str) = rest.split('.').next()
                && let Ok(id) = idx_str.parse::<i32>()
                && id > max_char_id
            {
                max_char_id = id;
            }
        }
    }
    let num_characters = max_char_id + 1;

    let shiori = meta_map.as_ref().and_then(|m| m.get("shiori").cloned());
    let makoto = meta_map.as_ref().and_then(|m| m.get("makoto").cloned());
    let craftman = metainfo
        .as_ref()
        .and_then(|mi| mi.author.clone())
        .or_else(|| {
            meta_map.as_ref().and_then(|m| {
                m.get("craftman")
                    .cloned()
                    .or_else(|| m.get("craftmanw").cloned())
            })
        });
    let craftman_url = metainfo
        .as_ref()
        .and_then(|mi| mi.homeurl.clone())
        .or_else(|| {
            meta_map.as_ref().and_then(|m| {
                m.get("craftmanurl")
                    .cloned()
                    .or_else(|| m.get("homeurl").cloned())
            })
        });
    let license = metainfo.as_ref().and_then(|mi| mi.license.clone());

    let group = meta_map.as_ref().and_then(|m| m.get("group").cloned());

    let recommended_balloon = meta_map.as_ref().and_then(resolve_balloon_name);

    let recommended_balloon_path = meta_map
        .as_ref()
        .and_then(|m| m.get("recommended.balloon.path").cloned());

    let default_balloon_path = meta_map
        .as_ref()
        .and_then(|m| m.get("default.balloon.path").cloned());

    let balloon_defaultsurface = meta_map.as_ref().and_then(|m| {
        m.get("balloon.defaultsurface")
            .and_then(|v| v.trim().parse::<i32>().ok())
    });

    let sakura_balloon_defaultsurface = meta_map.as_ref().and_then(|m| {
        m.get("sakura.balloon.defaultsurface")
            .and_then(|v| v.trim().parse::<i32>().ok())
    });

    let kero_balloon_defaultsurface = meta_map.as_ref().and_then(|m| {
        m.get("kero.balloon.defaultsurface")
            .and_then(|v| v.trim().parse::<i32>().ok())
    });

    // [balloon.defaultsurface,数値], [sakura.balloon.defaultsurface,数値], [kero.balloon.defaultsurface,数値], [char*.balloon.defaultsurface,数値]:
    // [char*.defaultx,X座標], [char*.defaulty,Y座標], [char*.defaultleft,X座標], [char*.defaulttop,Y座標]:
    // [char*.seriko.alignmenttodesktop,位置情報], [char*.seriko.defaultsurface,数値], [char*.name,名前]:
    // char0.defaultx char0.defaulty char0.defaultleft char0.defaulttop char0.balloon.defaultsurface char0.seriko.alignmenttodesktop char0.seriko.defaultsurface char1.name
    let mut char_balloon_defaultsurfaces = BTreeMap::new();
    let mut char_seriko_defaultsurfaces = BTreeMap::new();
    if let Some(ref m) = meta_map {
        for (k, v) in m.iter() {
            if let Some(rest) = k.strip_prefix("char") {
                if let Some(num_str) = rest.strip_suffix(".balloon.defaultsurface")
                    && let Ok(char_id) = num_str.trim().parse::<i32>()
                    && let Ok(surface_id) = v.trim().parse::<i32>()
                {
                    char_balloon_defaultsurfaces.insert(char_id, surface_id);
                } else if let Some(num_str) = rest.strip_suffix(".seriko.defaultsurface")
                    && let Ok(char_id) = num_str.trim().parse::<i32>()
                    && let Ok(surface_id) = v.trim().parse::<i32>()
                {
                    char_seriko_defaultsurfaces.insert(char_id, surface_id);
                }
            } else if k == "sakura.seriko.defaultsurface"
                && let Ok(surface_id) = v.trim().parse::<i32>()
            {
                char_seriko_defaultsurfaces.insert(0, surface_id);
            } else if k == "kero.seriko.defaultsurface"
                && let Ok(surface_id) = v.trim().parse::<i32>()
            {
                char_seriko_defaultsurfaces.insert(1, surface_id);
            }
        }
    }

    let shiori_version = meta_map
        .as_ref()
        .and_then(|m| m.get("shiori.version").cloned());
    let shiori_cache = meta_map
        .as_ref()
        .and_then(|m| m.get("shiori.cache").cloned());
    let shiori_encoding = meta_map
        .as_ref()
        .and_then(|m| m.get("shiori.encoding").cloned());
    let shiori_forceencoding = meta_map
        .as_ref()
        .and_then(|m| m.get("shiori.forceencoding").cloned());
    let shiori_escape_unknown = meta_map
        .as_ref()
        .and_then(|m| m.get("shiori.escape_unknown").cloned());
    let shiori_logo_file = meta_map
        .as_ref()
        .and_then(|m| m.get("shiori.logo.file").cloned());
    let shiori_logo_align = meta_map
        .as_ref()
        .and_then(|m| m.get("shiori.logo.align").cloned());
    let shiori_logo_x = meta_map.as_ref().and_then(|m| {
        m.get("shiori.logo.x")
            .and_then(|v| v.trim().parse::<i32>().ok())
    });
    let shiori_logo_y = meta_map.as_ref().and_then(|m| {
        m.get("shiori.logo.y")
            .and_then(|v| v.trim().parse::<i32>().ok())
    });
    let sstp_allow_communicate = meta_map
        .as_ref()
        .and_then(|m| m.get("sstp.allowcommunicate"))
        .map(|v| v.trim() != "0")
        .unwrap_or(true);

    let sstp_allow_unspecified_send = meta_map
        .as_ref()
        .and_then(|m| m.get("sstp.allowunspecifiedsend"))
        .map(|v| v.trim() != "0")
        .unwrap_or(true);

    let sstp_always_translate = meta_map
        .as_ref()
        .and_then(|m| m.get("sstp.alwaystranslate"))
        .map(|v| v.trim() == "1")
        .unwrap_or(false);

    let install_accept = meta_map.as_ref().and_then(|m| {
        m.get("install.accept")
            .cloned()
            .or_else(|| m.get("accept").cloned())
    });

    let dont_need_onmousemove = meta_map
        .as_ref()
        .and_then(|m| m.get("don't need onmousemove"))
        .map(|v| v.trim() == "1")
        .unwrap_or(false);

    let dont_need_bind = meta_map
        .as_ref()
        .and_then(|m| m.get("don't need bind"))
        .map(|v| v.trim() == "1")
        .unwrap_or(false);

    let dont_need_seriko_talk = meta_map
        .as_ref()
        .and_then(|m| m.get("don't need seriko talk"))
        .map(|v| v.trim() == "1")
        .unwrap_or(false);

    let name_allowoverride = meta_map
        .as_ref()
        .and_then(|m| m.get("name.allowoverride"))
        .map(|v| v.trim() != "0")
        .unwrap_or(true);

    GhostManifest {
        display_name,
        version,
        sakura_name,
        kero_name,
        num_characters,
        shiori,
        makoto,
        craftman,
        craftman_url,
        license,
        group,
        recommended_balloon,
        recommended_balloon_path,
        default_balloon_path,
        balloon_defaultsurface,
        sakura_balloon_defaultsurface,
        kero_balloon_defaultsurface,
        char_balloon_defaultsurfaces,
        char_seriko_defaultsurfaces,
        shiori_version,
        shiori_cache,
        shiori_encoding,
        shiori_forceencoding,
        shiori_escape_unknown,
        shiori_logo_file,
        shiori_logo_align,
        shiori_logo_x,
        shiori_logo_y,
        sstp_allow_communicate,
        sstp_allow_unspecified_send,
        sstp_always_translate,
        install_accept,
        dont_need_onmousemove,
        dont_need_bind,
        dont_need_seriko_talk,
        name_allowoverride,
    }
}

fn non_empty_value(v: Option<&String>) -> Option<String> {
    v.map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

#[derive(Debug, Clone, Default)]
struct MetainfoOverlay {
    name: Option<String>,
    author: Option<String>,
    version: Option<String>,
    license: Option<String>,
    homeurl: Option<String>,
}

fn json_non_empty_str(val: Option<&serde_json::Value>) -> Option<String> {
    val.and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

/// `ukatech/metainfo-standard` (`metainfo.json`) を読み取り、非空フィールドのみ抽出する。
/// 構文不正・読込失敗時は警告ログのみ出力して `None` を返し、`descript.txt` フォールバックを保証する。
fn read_metainfo_overlay(path: &Path) -> Option<MetainfoOverlay> {
    let candidates = [
        path.join("metainfo.json"),
        path.join("ghost").join("master").join("metainfo.json"),
    ];
    for cand in &candidates {
        if !cand.is_file() {
            continue;
        }
        let Ok(raw) = std::fs::read_to_string(cand) else {
            continue;
        };
        let parsed: serde_json::Value = match serde_json::from_str(&raw) {
            Ok(v) => v,
            Err(err) => {
                log::warn!(
                    "[metainfo-standard] malformed metainfo.json at {:?}: {} (falling back to descript.txt)",
                    cand,
                    err
                );
                return None;
            }
        };
        let obj = parsed.as_object()?;
        let name =
            json_non_empty_str(obj.get("name")).or_else(|| json_non_empty_str(obj.get("title")));
        let author = json_non_empty_str(obj.get("author"))
            .or_else(|| json_non_empty_str(obj.get("craftman")))
            .or_else(|| {
                obj.get("authors")
                    .and_then(|a| a.as_array())
                    .and_then(|arr| arr.first())
                    .and_then(|v| v.as_str())
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(str::to_string)
            });
        let version = json_non_empty_str(obj.get("version"));
        let license = json_non_empty_str(obj.get("license"));
        let homeurl = json_non_empty_str(obj.get("homeurl"))
            .or_else(|| json_non_empty_str(obj.get("homepage")))
            .or_else(|| json_non_empty_str(obj.get("url")));
        return Some(MetainfoOverlay {
            name,
            author,
            version,
            license,
            homeurl,
        });
    }
    None
}

fn path_leaf(v: Option<&String>) -> Option<String> {
    let raw = v?.trim().trim_end_matches(['/', '\\']);
    raw.rsplit(['/', '\\'])
        .next()
        .filter(|s| !s.is_empty() && *s != "." && *s != "..")
        .map(str::to_string)
}

/// 「推奨」バルーン: recommended.balloon > recommended.balloon.path
/// (パス指定は末尾ディレクトリ名をバルーン名として扱う。UUID も値としてそのまま返す)
pub fn resolve_recommended_balloon(
    m: &std::collections::HashMap<String, String>,
) -> Option<String> {
    non_empty_value(m.get("recommended.balloon"))
        .or_else(|| path_leaf(m.get("recommended.balloon.path")))
}

/// 「標準」バルーン: balloon > default.balloon.path
pub fn resolve_standard_balloon(m: &std::collections::HashMap<String, String>) -> Option<String> {
    non_empty_value(m.get("balloon")).or_else(|| path_leaf(m.get("default.balloon.path")))
}

/// バルーン名を優先順位で解決する (ゴースト単体)。
/// recommended.balloon > recommended.balloon.path > balloon > default.balloon.path
pub fn resolve_balloon_name(m: &std::collections::HashMap<String, String>) -> Option<String> {
    resolve_recommended_balloon(m).or_else(|| resolve_standard_balloon(m))
}

/// シェル切り替え時のバルーン決定: ゴーストの推奨 ＞ シェルの標準 ＞ ゴーストの標準
pub fn resolve_balloon_for_shell(
    ghost: &std::collections::HashMap<String, String>,
    shell: Option<&std::collections::HashMap<String, String>>,
) -> Option<String> {
    resolve_recommended_balloon(ghost)
        .or_else(|| shell.and_then(resolve_standard_balloon))
        .or_else(|| resolve_standard_balloon(ghost))
}
#[cfg(test)]
mod balloon_name_tests {
    use super::resolve_balloon_name;
    use std::collections::HashMap;

    fn map(pairs: &[(&str, &str)]) -> HashMap<String, String> {
        pairs
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect()
    }

    #[test]
    fn shell_standard_sits_between_recommended_and_ghost_standard() {
        use super::resolve_balloon_for_shell;
        let ghost = map(&[("balloon", "G")]);
        let shell = map(&[("balloon", "S")]);
        assert_eq!(
            resolve_balloon_for_shell(&ghost, Some(&shell)).as_deref(),
            Some("S")
        );
        let ghost = map(&[("recommended.balloon", "R"), ("balloon", "G")]);
        assert_eq!(
            resolve_balloon_for_shell(&ghost, Some(&shell)).as_deref(),
            Some("R")
        );
        assert_eq!(
            resolve_balloon_for_shell(&map(&[("balloon", "G")]), None).as_deref(),
            Some("G")
        );
    }

    #[test]
    fn priority_order() {
        let m = map(&[
            ("recommended.balloon", "A"),
            ("recommended.balloon.path", "x/B"),
            ("balloon", "C"),
            ("default.balloon.path", "y/D"),
        ]);
        assert_eq!(resolve_balloon_name(&m).as_deref(), Some("A"));
        let m = map(&[("recommended.balloon.path", "x/B/"), ("balloon", "C")]);
        assert_eq!(resolve_balloon_name(&m).as_deref(), Some("B"));
        let m = map(&[("balloon", "C"), ("default.balloon.path", "y\\D")]);
        assert_eq!(resolve_balloon_name(&m).as_deref(), Some("C"));
        let m = map(&[("default.balloon.path", "y\\D")]);
        assert_eq!(resolve_balloon_name(&m).as_deref(), Some("D"));
    }
}
