//! `internal_jwt` SAORI-Ex module: `Decode`, `Sign`, `Verify` (HS256).

use super::super::env::{SaoriCall, SaoriError, SaoriResult};
use super::crypto::{constant_time_eq, hmac_bytes};
use super::data::{decode_bytes, encode_bytes};

pub fn dispatch(function: &str, call: &SaoriCall<'_>) -> Result<SaoriResult, SaoriError> {
    match function.to_ascii_lowercase().as_str() {
        "decode" => {
            let token = call.arg(0)?.trim();
            let mut parts = token.split('.');
            let header_b64 = parts.next().ok_or_else(|| SaoriError::bad("invalid jwt"))?;
            let payload_b64 = parts.next().ok_or_else(|| SaoriError::bad("invalid jwt"))?;
            let _sig_b64 = parts.next().ok_or_else(|| SaoriError::bad("invalid jwt"))?;
            if parts.next().is_some() {
                return Err(SaoriError::bad("invalid jwt"));
            }
            let header = String::from_utf8(decode_bytes(header_b64, "base64url")?)
                .map_err(|_| SaoriError::bad("invalid jwt"))?;
            let payload = String::from_utf8(decode_bytes(payload_b64, "base64url")?)
                .map_err(|_| SaoriError::bad("invalid jwt"))?;
            Ok(SaoriResult::with_values(
                payload.clone(),
                vec![payload, header],
            ))
        }
        "sign" => {
            let payload = call.arg(0)?;
            let secret = call.arg(1)?;
            let header_b64 = encode_bytes(br#"{"alg":"HS256","typ":"JWT"}"#, "base64url")?;
            let payload_b64 = encode_bytes(payload.as_bytes(), "base64url")?;
            let signing_input = format!("{header_b64}.{payload_b64}");
            let sig = hmac_bytes("sha256", secret.as_bytes(), signing_input.as_bytes())?;
            let sig_b64 = encode_bytes(&sig, "base64url")?;
            Ok(SaoriResult::new(format!("{signing_input}.{sig_b64}")))
        }
        "verify" => {
            let token = call.arg(0)?.trim();
            let secret = call.arg(1)?;
            let mut parts = token.split('.');
            let header_b64 = parts.next().ok_or_else(|| SaoriError::bad("invalid jwt"))?;
            let payload_b64 = parts.next().ok_or_else(|| SaoriError::bad("invalid jwt"))?;
            let sig_b64 = parts.next().ok_or_else(|| SaoriError::bad("invalid jwt"))?;
            if parts.next().is_some() {
                return Err(SaoriError::bad("invalid jwt"));
            }
            let signing_input = format!("{header_b64}.{payload_b64}");
            let expected = hmac_bytes("sha256", secret.as_bytes(), signing_input.as_bytes())?;
            let actual = decode_bytes(sig_b64, "base64url")?;
            Ok(SaoriResult::bool(constant_time_eq(&expected, &actual)))
        }
        _ => Err(SaoriError::bad("unknown function")),
    }
}
