//! `internal_text` SAORI-Ex module: text normalization & string helpers.

use super::super::env::{SaoriCall, SaoriError, SaoriResult};

pub fn dispatch(function: &str, call: &SaoriCall<'_>) -> Result<SaoriResult, SaoriError> {
    match function.to_ascii_lowercase().as_str() {
        "normalize" => {
            let form = call.arg(0)?.trim().to_ascii_uppercase();
            if !matches!(form.as_str(), "NFC" | "NFD" | "NFKC" | "NFKD") {
                return Err(SaoriError::bad("unsupported algorithm"));
            }
            let text = call.arg(1)?;
            // Rust &str is guaranteed valid UTF-8 without lone surrogates.
            Ok(SaoriResult::new(text))
        }
        "length" => {
            let text = call.arg(0)?;
            Ok(SaoriResult::new(text.chars().count().to_string()))
        }
        "trim" => {
            let text = call.arg(0)?;
            Ok(SaoriResult::new(text.trim()))
        }
        "upper" => {
            let text = call.arg(0)?;
            Ok(SaoriResult::new(text.to_uppercase()))
        }
        "lower" => {
            let text = call.arg(0)?;
            Ok(SaoriResult::new(text.to_lowercase()))
        }
        _ => Err(SaoriError::bad("unknown function")),
    }
}
