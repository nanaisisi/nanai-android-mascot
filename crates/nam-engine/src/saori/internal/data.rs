//! `internal_data` SAORI-Ex module: Base64, Base64Url, Hex, and URL encoding/decoding.

use super::super::env::{MAX_SAORI_BYTES, SaoriCall, SaoriError, SaoriResult};
use base64::Engine as _;
use base64::engine::general_purpose::{STANDARD, URL_SAFE, URL_SAFE_NO_PAD};

pub fn dispatch(function: &str, call: &SaoriCall<'_>) -> Result<SaoriResult, SaoriError> {
    match function.to_ascii_lowercase().as_str() {
        "encode" => {
            let method = call.arg(0)?.trim().to_ascii_lowercase();
            let input = call.arg(1)?;
            if input.len() > MAX_SAORI_BYTES {
                return Err(SaoriError::bad("too large"));
            }
            let encoded = encode_bytes(input.as_bytes(), &method)?;
            Ok(SaoriResult::new(encoded))
        }
        "decode" => {
            let method = call.arg(0)?.trim().to_ascii_lowercase();
            let input = call.arg(1)?;
            let bytes = decode_bytes(input, &method)?;
            let text = String::from_utf8(bytes).map_err(|_| SaoriError::bad("invalid encoding"))?;
            Ok(SaoriResult::new(text))
        }
        _ => Err(SaoriError::bad("unknown function")),
    }
}

pub fn encode_bytes(data: &[u8], format: &str) -> Result<String, SaoriError> {
    match format.trim().to_ascii_lowercase().as_str() {
        "hex" => {
            let mut out = String::with_capacity(data.len() * 2);
            for &b in data {
                out.push_str(&format!("{b:02x}"));
            }
            Ok(out)
        }
        "base64" => Ok(STANDARD.encode(data)),
        "base64url" | "base64_url" => Ok(URL_SAFE_NO_PAD.encode(data)),
        "url" => Ok(percent_encode(data)),
        "raw" | "utf8" | "utf-8" => {
            String::from_utf8(data.to_vec()).map_err(|_| SaoriError::bad("invalid encoding"))
        }
        _ => Err(SaoriError::bad("unsupported algorithm")),
    }
}

pub fn decode_bytes(input: &str, format: &str) -> Result<Vec<u8>, SaoriError> {
    let bytes = match format.trim().to_ascii_lowercase().as_str() {
        "hex" => decode_hex(input.trim())?,
        "base64" => STANDARD
            .decode(input.trim())
            .map_err(|_| SaoriError::bad("invalid encoding"))?,
        "base64url" | "base64_url" => URL_SAFE_NO_PAD
            .decode(input.trim())
            .or_else(|_| URL_SAFE.decode(input.trim()))
            .map_err(|_| SaoriError::bad("invalid encoding"))?,
        "url" => percent_decode(input)?,
        "raw" | "utf8" | "utf-8" => input.as_bytes().to_vec(),
        _ => return Err(SaoriError::bad("unsupported algorithm")),
    };
    if bytes.len() > MAX_SAORI_BYTES {
        return Err(SaoriError::bad("too large"));
    }
    Ok(bytes)
}

fn decode_hex(s: &str) -> Result<Vec<u8>, SaoriError> {
    if !s.len().is_multiple_of(2) {
        return Err(SaoriError::bad("invalid encoding"));
    }
    let mut out = Vec::with_capacity(s.len() / 2);
    for chunk in s.as_bytes().as_chunks::<2>().0 {
        let hi = hex_nibble(chunk[0]).ok_or_else(|| SaoriError::bad("invalid encoding"))?;
        let lo = hex_nibble(chunk[1]).ok_or_else(|| SaoriError::bad("invalid encoding"))?;
        out.push((hi << 4) | lo);
    }
    Ok(out)
}

fn hex_nibble(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

fn percent_encode(data: &[u8]) -> String {
    let mut out = String::with_capacity(data.len());
    for &b in data {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

fn percent_decode(input: &str) -> Result<Vec<u8>, SaoriError> {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            if i + 2 >= bytes.len() {
                return Err(SaoriError::bad("invalid encoding"));
            }
            let hi = hex_nibble(bytes[i + 1]).ok_or_else(|| SaoriError::bad("invalid encoding"))?;
            let lo = hex_nibble(bytes[i + 2]).ok_or_else(|| SaoriError::bad("invalid encoding"))?;
            out.push((hi << 4) | lo);
            i += 3;
        } else if bytes[i] == b'+' {
            out.push(b' ');
            i += 1;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    Ok(out)
}
