//! `string` compatibility SAORI module (`string.dll`) and shared zen/han converters.

use super::super::codec::SaoriResponse;
use super::super::env::{SaoriError, SaoriResult};

pub fn execute(args: &[String]) -> SaoriResponse {
    let Some((cmd, rest)) = args.split_first() else {
        return SaoriError::bad("missing function").into_response();
    };
    match dispatch(cmd.trim(), rest) {
        Ok(res) => res.into_response(),
        Err(e) => e.into_response(),
    }
}

fn dispatch(cmd: &str, args: &[String]) -> Result<SaoriResult, SaoriError> {
    let input = args
        .first()
        .map(String::as_str)
        .ok_or_else(|| SaoriError::bad("missing parameter"))?;
    match cmd.to_ascii_lowercase().as_str() {
        "zen2han" | "tohankaku" => Ok(SaoriResult::new(to_hankaku(input))),
        "han2zen" | "tozenkaku" => Ok(SaoriResult::new(to_zenkaku(input))),
        "length" => Ok(SaoriResult::new(input.chars().count().to_string())),
        "trim" => Ok(SaoriResult::new(input.trim())),
        "tolower" | "lower" => Ok(SaoriResult::new(input.to_lowercase())),
        "toupper" | "upper" => Ok(SaoriResult::new(input.to_uppercase())),
        "replace" => {
            let from = args
                .get(1)
                .map(String::as_str)
                .ok_or_else(|| SaoriError::bad("missing parameter"))?;
            let to = args.get(2).map(String::as_str).unwrap_or("");
            Ok(SaoriResult::new(input.replace(from, to)))
        }
        "split" => {
            let delim = args.get(1).map(String::as_str).unwrap_or(",");
            let parts: Vec<String> = input.split(delim).map(str::to_string).collect();
            Ok(SaoriResult::with_values(parts.len().to_string(), parts))
        }
        _ => Err(SaoriError::bad("unknown function")),
    }
}

/// Converts ASCII printable characters and spaces to full-width equivalents (matching pono-droid).
pub fn to_zenkaku(s: &str) -> String {
    s.chars()
        .map(|c| {
            if ('!'..='~').contains(&c) {
                char::from_u32(c as u32 + 0xFEE0).unwrap_or(c)
            } else if c == ' ' {
                '\u{3000}'
            } else {
                c
            }
        })
        .collect()
}

/// Converts full-width ASCII characters and spaces to half-width equivalents (matching pono-droid).
pub fn to_hankaku(s: &str) -> String {
    s.chars()
        .map(|c| {
            if ('\u{FF01}'..='\u{FF5E}').contains(&c) {
                char::from_u32(c as u32 - 0xFEE0).unwrap_or(c)
            } else if c == '\u{3000}' {
                ' '
            } else {
                c
            }
        })
        .collect()
}
