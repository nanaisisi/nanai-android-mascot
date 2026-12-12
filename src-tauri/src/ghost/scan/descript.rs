//! descript.txt および metainfo.json の読み込み・パース

pub use crate::common::paths::read_descript_file;
use std::path::Path;

#[derive(Debug, Clone, Default)]
pub(crate) struct MetainfoOverlay {
    pub(crate) name: Option<String>,
    pub(crate) author: Option<String>,
    pub(crate) version: Option<String>,
    pub(crate) license: Option<String>,
    pub(crate) homeurl: Option<String>,
}

fn json_non_empty_str(val: Option<&serde_json::Value>) -> Option<String> {
    val.and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

/// `ukatech/metainfo-standard` (`metainfo.json`) を読み取り、非空フィールドのみ抽出する。
/// 構文不正・読込失敗時は警告ログのみ出力して `None` を返し、`descript.txt` フォールバックを保証する。
pub(crate) fn read_metainfo_overlay(path: &Path) -> Option<MetainfoOverlay> {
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
