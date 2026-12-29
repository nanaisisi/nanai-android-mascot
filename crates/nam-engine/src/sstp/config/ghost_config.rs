//! ゴースト側 descript.txt 由来の SSTP 制御設定 (`SstpGhostConfig`)

use super::super::message::{SstpRequest, SstpResponse};
use super::super::types::SstpMethod;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// ゴースト側 descript.txt 由来の SSTP 制御設定 (UKADOC descript.txt 規格準拠)
/// [sstp.allowcommunicate], [sstp.allowunspecifiedsend], [sstp.alwaystranslate]
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SstpGhostConfig {
    /// sstp.allowcommunicate: 0 で COMMUNICATE を受けない。デフォルトは 1
    #[serde(default = "default_allow_communicate")]
    pub(crate) allow_communicate: bool,
    /// sstp.allowunspecifiedsend: 0 でゴーストを指名しない SSTP を受けない。デフォルトは 1
    #[serde(default = "default_allow_unspecified_send")]
    pub(crate) allow_unspecified_send: bool,
    /// sstp.alwaystranslate: 1 で SSTP オプションにかかわらず常時 OnTranslate を実行。デフォルトは 0
    #[serde(default = "default_always_translate")]
    pub(crate) always_translate: bool,
}

#[allow(dead_code)]
impl SstpGhostConfig {
    pub fn allow_communicate(&self) -> bool {
        self.allow_communicate
    }
    pub fn allow_unspecified_send(&self) -> bool {
        self.allow_unspecified_send
    }
    pub fn always_translate(&self) -> bool {
        self.always_translate
    }
}

fn default_allow_communicate() -> bool {
    true
}

fn default_allow_unspecified_send() -> bool {
    true
}

fn default_always_translate() -> bool {
    false
}

impl Default for SstpGhostConfig {
    fn default() -> Self {
        Self {
            allow_communicate: default_allow_communicate(),
            allow_unspecified_send: default_allow_unspecified_send(),
            always_translate: default_always_translate(),
        }
    }
}

impl SstpGhostConfig {
    /// descript.txt のキーマップから SSTP 設定をパース
    pub fn from_descript_map(map: &HashMap<String, String>) -> Self {
        let allow_communicate = map
            .get("sstp.allowcommunicate")
            .map(|v| v.trim() != "0")
            .unwrap_or(true);

        let allow_unspecified_send = map
            .get("sstp.allowunspecifiedsend")
            .map(|v| v.trim() != "0")
            .unwrap_or(true);

        let always_translate = map
            .get("sstp.alwaystranslate")
            .map(|v| v.trim() == "1")
            .unwrap_or(false);

        Self {
            allow_communicate,
            allow_unspecified_send,
            always_translate,
        }
    }

    /// リクエストの受入判定（拒否理由があれば Refuse / BadRequest 等の SstpResponse を返す）
    #[allow(clippy::result_large_err)]
    pub fn validate_request(&self, req: &SstpRequest) -> Result<(), SstpResponse> {
        // [sstp.allowcommunicate]: COMMUNICATE メソッドの拒否判定
        if req.method() == SstpMethod::Communicate && !self.allow_communicate {
            return Err(
                SstpResponse::refuse().with_error_description("COMMUNICATE disabled by ghost")
            );
        }

        // [sstp.allowunspecifiedsend]: ゴーストを指名しない SEND メソッドの拒否判定
        if req.method() == SstpMethod::Send
            && !self.allow_unspecified_send
            && !req.is_ghost_specified()
        {
            return Err(
                SstpResponse::refuse().with_error_description("Unspecified SEND disabled by ghost")
            );
        }

        Ok(())
    }

    /// [sstp.alwaystranslate]: notranslate オプション指定を上書きして翻訳を強制するか判定
    pub fn should_translate(&self, req: &SstpRequest) -> bool {
        if self.always_translate {
            true
        } else {
            !req.is_notranslate()
        }
    }
}

/// UKADOC / SSP 2.9.54 で有効な `\f[属性,...]` 属性名一覧
const KNOWN_FONT_TAG_ATTRIBUTES: &[&str] = &[
    "name",
    "height",
    "color",
    "shadowcolor",
    "bold",
    "italic",
    "strike",
    "underline",
    "sub",
    "sup",
    "default",
    "disable",
    "align",
    "valign",
    "outline",
    "shadowstyle",
    "cursorstyle",
    "cursorcolor",
    "cursorfontcolor",
    "cursorbrushcolor",
    "cursorpencolor",
    "cursornotselectcolor",
    "cursornotselectfontcolor",
    "cursornotselectbrushcolor",
    "cursornotselectpencolor",
    "anchorstyle",
    "anchorcolor",
    "anchorfontcolor",
    "anchorbrushcolor",
    "anchorpencolor",
    "anchornotselectcolor",
    "anchornotselectfontcolor",
    "anchornotselectbrushcolor",
    "anchornotselectpencolor",
    "anchorvisitedcolor",
    "anchorvisitedfontcolor",
    "anchorvisitedbrushcolor",
    "anchorvisitedpencolor",
];

fn parse_bracket_content(chars: &[char], open_idx: usize) -> Option<(String, usize)> {
    if chars.get(open_idx) != Some(&'[') {
        return None;
    }
    let mut i = open_idx + 1;
    let mut out = String::new();
    while i < chars.len() {
        let ch = chars[i];
        if ch == '\\' && i + 1 < chars.len() && (chars[i + 1] == ']' || chars[i + 1] == '\\') {
            out.push(chars[i + 1]);
            i += 2;
            continue;
        }
        if ch == ']' {
            return Some((out, i + 1));
        }
        out.push(ch);
        i += 1;
    }
    None
}

/// SSP 2.9.54 `Option: strict` 互換の SakuraScript 構文検査
///
/// 検査対象:
/// - `\f[...]` の未知の属性名
/// - スクリプト末尾まで閉じられていない `\_a[ID]` および `\__q[ID]`
#[must_use]
pub fn check_sakura_script_strict(script: &str) -> Vec<String> {
    let chars: Vec<char> = script.chars().collect();
    let len = chars.len();
    let mut i = 0;
    let mut issues = Vec::new();
    let mut open_anchor_count: usize = 0;
    let mut open_choice_scope_count: usize = 0;
    let mut raw_delim: Option<char> = None;

    while i < len {
        let ch = chars[i];
        if let Some(delim) = raw_delim {
            if (ch == '\\' || ch == '/')
                && i + 2 < len
                && chars[i + 1] == '_'
                && chars[i + 2] == delim
            {
                raw_delim = None;
                i += 3;
                continue;
            }
            i += 1;
            continue;
        }

        if ch != '\\' && ch != '/' {
            i += 1;
            continue;
        }
        if i + 1 >= len {
            break;
        }
        let next = chars[i + 1];
        if next == '\\' || next == '/' {
            i += 2;
            continue;
        }

        if next == 'f' {
            if let Some((arg, next_idx)) = parse_bracket_content(&chars, i + 2) {
                let attr = arg
                    .split(',')
                    .next()
                    .map(|s| s.trim().to_ascii_lowercase())
                    .unwrap_or_default();
                if attr.is_empty() || !KNOWN_FONT_TAG_ATTRIBUTES.contains(&attr.as_str()) {
                    issues.push(format!("Unknown \\f attribute: '{attr}'"));
                }
                i = next_idx;
                continue;
            }
            issues.push("Missing '[' or ']' for \\f tag".to_string());
            i += 2;
            continue;
        }

        if next == '_' && i + 2 < len {
            let sub = chars[i + 2];
            if sub == '?' || sub == '!' {
                raw_delim = Some(sub);
                i += 3;
                continue;
            }
            if sub == 'a' {
                if let Some((_arg, next_idx)) = parse_bracket_content(&chars, i + 3) {
                    open_anchor_count += 1;
                    i = next_idx;
                    continue;
                }
                open_anchor_count = open_anchor_count.saturating_sub(1);
                i += 3;
                continue;
            }
            if sub == '_' && i + 3 < len && chars[i + 3] == 'q' {
                if let Some((_arg, next_idx)) = parse_bracket_content(&chars, i + 4) {
                    open_choice_scope_count += 1;
                    i = next_idx;
                    continue;
                }
                open_choice_scope_count = open_choice_scope_count.saturating_sub(1);
                i += 4;
                continue;
            }
        }

        i += 2;
    }

    if open_anchor_count > 0 {
        issues.push(format!("Unclosed \\_a tag ({open_anchor_count} remaining)"));
    }
    if open_choice_scope_count > 0 {
        issues.push(format!(
            "Unclosed \\__q tag ({open_choice_scope_count} remaining)"
        ));
    }

    issues
}

#[cfg(test)]
mod strict_tests {
    use super::check_sakura_script_strict;

    #[test]
    fn test_strict_valid_script_passes() {
        let script = r"\0\f[bold,toggle]Hello\f[default]\_a[id1]Link\_a\__q[choice1]Yes\__q\e";
        assert!(check_sakura_script_strict(script).is_empty());
    }

    #[test]
    fn test_strict_detects_unknown_font_attribute() {
        let issues = check_sakura_script_strict(r"\0\f[unknownattr,1]Hello\e");
        assert_eq!(issues.len(), 1);
        assert!(issues[0].contains("unknownattr"));
    }

    #[test]
    fn test_strict_detects_unclosed_anchor_and_choice_scope() {
        let issues = check_sakura_script_strict(r"\0\_a[id1]Unclosed\__q[c1]Choice\e");
        assert_eq!(issues.len(), 2);
        assert!(issues.iter().any(|m| m.contains("\\_a")));
        assert!(issues.iter().any(|m| m.contains("\\__q")));
    }

    #[test]
    fn test_strict_ignores_raw_sections() {
        let issues = check_sakura_script_strict(r"\0\_?\f[notreal]\_a[raw]\_?\e");
        assert!(issues.is_empty());
    }
}
