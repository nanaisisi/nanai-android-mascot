//! SAORI/1.0 & SAORI-Ex runtime engine (inspired by pono-droid).
//!
//! Provides:
//! - [`SaoriRequest`] / [`SaoriResponse`] SAORI/1.0 protocol codec (UTF-8 & Shift_JIS)
//! - [`SaoriEnv`] platform abstraction
//! - Built-in `internal_*` modules (`internal_crypto`, `internal_random`, `internal_time`,
//!   `internal_data`, `internal_text`, `internal_jwt`, `internal_system`, `internal_file`)
//! - Compatibility modules (`ssu`, `calc`, `string`, `textcopy`, `clipcopy`, `saori_ip`,
//!   `saori_cpuid`, `cpuusage`, `httpc`, `mciaudio`, `houchi`, `hanayu`)

pub mod codec;
pub mod compat;
pub mod env;
pub mod internal;

pub use codec::{SaoriMethod, SaoriRequest, SaoriResponse};
pub use env::{
    DefaultSaoriEnv, INTERNAL_VERSION_RESULT, SaoriDeviceInfo, SaoriEnv, SaoriError, SaoriResult,
};

/// Routes SAORI requests to built-in (`internal_*`) or compatibility modules.
pub struct SaoriRouter;

impl SaoriRouter {
    /// Extracts a normalized built-in or compatibility module name from a DLL path or module spec.
    ///
    /// Examples:
    /// - `"saori/ssu.dll"` -> `Some(("ssu", None))`
    /// - `"internal_random.Number"` -> `Some(("internal_random", Some("Number")))`
    /// - `"internal_crypto"` -> `Some(("internal_crypto", None))`
    pub fn resolve_module(path_or_module: &str) -> Option<(String, Option<String>)> {
        let normalized = path_or_module.trim().replace('\\', "/");
        let last = normalized.rsplit('/').next().unwrap_or(&normalized);
        let without_dll = if last.len() > 4 && last[last.len() - 4..].eq_ignore_ascii_case(".dll") {
            &last[..last.len() - 4]
        } else {
            last
        };

        let (module_raw, inline_fn) = match without_dll.split_once('.') {
            Some((m, f)) if !f.is_empty() => (m, Some(f.to_string())),
            _ => (without_dll, None),
        };

        let module_lower = module_raw.to_ascii_lowercase();
        let valid_chars = !module_lower.is_empty()
            && module_lower
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '_');
        if !valid_chars {
            return None;
        }

        if module_lower.starts_with("internal_") || compat::is_compat_module(&module_lower) {
            Some((module_lower, inline_fn))
        } else {
            None
        }
    }

    /// Dispatches a parsed [`SaoriRequest`] against a resolved module name.
    pub fn dispatch(
        path_or_module: &str,
        req: &SaoriRequest,
        env: &dyn SaoriEnv,
    ) -> Option<SaoriResponse> {
        let (module, inline_fn) = Self::resolve_module(path_or_module)?;
        if module.starts_with("internal_") {
            Some(internal::execute(&module, inline_fn.as_deref(), req, env))
        } else {
            Some(compat::execute(&module, req, env))
        }
    }

    /// Parses raw SAORI/1.0 bytes, dispatches if known, and encodes the response in the request's charset.
    pub fn dispatch_raw_bytes(
        path_or_module: &str,
        raw_req: &[u8],
        env: &dyn SaoriEnv,
    ) -> Option<Vec<u8>> {
        let req = SaoriRequest::parse_bytes(raw_req)?;
        let resp = Self::dispatch(path_or_module, &req, env)?;
        Some(resp.encode_bytes(&req.charset))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_internal_crypto_hash_and_hmac() {
        let env = DefaultSaoriEnv::default();
        let req = SaoriRequest::execute(vec![
            "Digest".to_string(),
            "sha256".to_string(),
            "abc".to_string(),
        ]);
        let resp = SaoriRouter::dispatch("internal_crypto", &req, &env).unwrap();
        assert_eq!(resp.code, 200);
        assert_eq!(
            resp.result.as_deref(),
            Some("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
        );
    }

    #[test]
    fn test_internal_random_inline_number() {
        let env = DefaultSaoriEnv::default();
        let req = SaoriRequest::execute(vec!["10".to_string()]);
        let resp = SaoriRouter::dispatch("internal_random.Number", &req, &env).unwrap();
        assert_eq!(resp.code, 200);
        let n: i64 = resp.result.unwrap().parse().unwrap();
        assert!((1..=10).contains(&n));
    }

    #[test]
    fn test_compat_ssu_calc_and_kana() {
        let env = DefaultSaoriEnv::default();
        let calc_req = SaoriRequest::execute(vec!["calc".to_string(), "(2 + 3) * 4".to_string()]);
        let calc_resp = SaoriRouter::dispatch("saori/ssu.dll", &calc_req, &env).unwrap();
        assert_eq!(calc_resp.code, 200);
        assert_eq!(calc_resp.result.as_deref(), Some("20"));

        let kana_req = SaoriRequest::execute(vec!["hira2kata".to_string(), "あいう".to_string()]);
        let kana_resp = SaoriRouter::dispatch("ssu.dll", &kana_req, &env).unwrap();
        assert_eq!(kana_resp.result.as_deref(), Some("アイウ"));
    }

    #[test]
    fn test_saori_raw_codec_roundtrip() {
        let env = DefaultSaoriEnv::default();
        let raw = b"EXECUTE SAORI/1.0\r\nCharset: UTF-8\r\nArgument0: Encode\r\nArgument1: base64\r\nArgument2: hello\r\n\r\n";
        let out = SaoriRouter::dispatch_raw_bytes("internal_data", raw, &env).unwrap();
        let text = String::from_utf8(out).unwrap();
        assert!(text.starts_with("SAORI/1.0 200 OK\r\n"));
        assert!(text.contains("Result: aGVsbG8=\r\n"));
    }
}
