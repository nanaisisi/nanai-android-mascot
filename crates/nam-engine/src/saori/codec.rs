//! SAORI/1.0 protocol request and response codec.
//!
//! Mirrors UKADOC SAORI/1.0 and pono-droid `SaoriRequest` / `SaoriResponse` semantics,
//! supporting `EXECUTE SAORI/1.0` and `GET Version SAORI/1.0` with UTF-8 / Shift_JIS charsets.

use encoding_rs::{SHIFT_JIS, UTF_8};
use std::collections::HashMap;

/// SAORI/1.0 request method.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SaoriMethod {
    Execute,
    GetVersion,
}

/// Parsed SAORI/1.0 request.
#[derive(Debug, Clone)]
pub struct SaoriRequest {
    pub method: SaoriMethod,
    pub headers: Vec<(String, String)>,
    pub charset: String,
    pub arguments: Vec<String>,
}

impl SaoriRequest {
    /// Constructs an `EXECUTE SAORI/1.0` request from a list of arguments.
    pub fn execute(args: Vec<String>) -> Self {
        let headers = args
            .iter()
            .enumerate()
            .map(|(i, v)| (format!("Argument{i}"), v.clone()))
            .collect();
        Self {
            method: SaoriMethod::Execute,
            headers,
            charset: "UTF-8".to_string(),
            arguments: args,
        }
    }

    /// Constructs a `GET Version SAORI/1.0` request.
    pub fn get_version() -> Self {
        Self {
            method: SaoriMethod::GetVersion,
            headers: Vec::new(),
            charset: "UTF-8".to_string(),
            arguments: Vec::new(),
        }
    }

    /// Returns the last header value matching `name` (case-insensitive).
    pub fn header(&self, name: &str) -> Option<&str> {
        self.headers
            .iter()
            .rev()
            .find(|(k, _)| k.eq_ignore_ascii_case(name))
            .map(|(_, v)| v.as_str())
    }

    /// Parses raw SAORI/1.0 bytes, resolving `Charset` (defaulting to Shift_JIS per spec).
    pub fn parse_bytes(bytes: &[u8]) -> Option<Self> {
        let latin1: String = bytes.iter().map(|&b| b as char).collect();
        let charset_name = latin1
            .lines()
            .find_map(|line| {
                let (k, v) = line.split_once(':')?;
                k.trim()
                    .eq_ignore_ascii_case("charset")
                    .then(|| v.trim().to_string())
            })
            .unwrap_or_else(|| "Shift_JIS".to_string());

        let text = decode_with_charset(bytes, &charset_name);
        let text = text.split('\0').next().unwrap_or(&text);
        Self::parse_str_with_charset(text, &charset_name)
    }

    /// Parses a UTF-8 SAORI/1.0 request string.
    pub fn parse_str(text: &str) -> Option<Self> {
        let charset = text
            .lines()
            .find_map(|line| {
                let (k, v) = line.split_once(':')?;
                k.trim()
                    .eq_ignore_ascii_case("charset")
                    .then(|| v.trim().to_string())
            })
            .unwrap_or_else(|| "UTF-8".to_string());
        Self::parse_str_with_charset(text, &charset)
    }

    fn parse_str_with_charset(text: &str, charset: &str) -> Option<Self> {
        let mut lines = text.split("\r\n").flat_map(|l| l.split('\n'));
        let first = lines.next()?.trim();
        let method = if first.eq_ignore_ascii_case("EXECUTE SAORI/1.0") {
            SaoriMethod::Execute
        } else if first.eq_ignore_ascii_case("GET Version SAORI/1.0") {
            SaoriMethod::GetVersion
        } else {
            return None;
        };

        let mut headers = Vec::new();
        let mut by_index: HashMap<usize, String> = HashMap::new();
        for line in lines {
            let line = line.trim_end_matches('\r');
            if line.is_empty() {
                break;
            }
            let Some((k, v)) = line.split_once(':') else {
                continue;
            };
            let key = k.trim().to_string();
            let val = v.strip_prefix(' ').unwrap_or(v).to_string();
            if let Some(rest) = key
                .get(..8)
                .filter(|p| p.eq_ignore_ascii_case("Argument"))
                .and_then(|_| key.get(8..))
                && let Ok(idx) = rest.parse::<usize>()
            {
                by_index.insert(idx, val.clone());
            }
            headers.push((key, val));
        }

        let mut arguments = Vec::new();
        let mut idx = 0;
        while let Some(v) = by_index.get(&idx) {
            arguments.push(v.clone());
            idx += 1;
        }

        Some(Self {
            method,
            headers,
            charset: charset.to_string(),
            arguments,
        })
    }
}

/// SAORI/1.0 response.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SaoriResponse {
    pub code: u16,
    pub result: Option<String>,
    pub values: Vec<String>,
    pub error: Option<String>,
}

impl SaoriResponse {
    /// Creates a `200 OK` response with `Result` and optional `Value0..N`.
    pub fn ok(result: impl Into<String>) -> Self {
        Self {
            code: 200,
            result: Some(result.into()),
            values: Vec::new(),
            error: None,
        }
    }

    /// Creates a `200 OK` response with `Result` and `Value0..N`.
    pub fn ok_values(result: impl Into<String>, values: Vec<String>) -> Self {
        Self {
            code: 200,
            result: Some(result.into()),
            values,
            error: None,
        }
    }

    /// Creates a `204 No Content` response.
    pub fn no_content() -> Self {
        Self {
            code: 204,
            result: None,
            values: Vec::new(),
            error: None,
        }
    }

    /// Creates an error response (`400 Bad Request` or `500 Internal Server Error`).
    pub fn error(code: u16, description: impl Into<String>) -> Self {
        Self {
            code,
            result: None,
            values: Vec::new(),
            error: Some(description.into()),
        }
    }

    /// Returns the HTTP-style status line fragment (`"200 OK"`, etc.).
    pub fn status_line(&self) -> String {
        let reason = match self.code {
            200 => "OK",
            204 => "No Content",
            400 => "Bad Request",
            500 => "Internal Server Error",
            _ => "",
        };
        if reason.is_empty() {
            self.code.to_string()
        } else {
            format!("{} {}", self.code, reason)
        }
    }

    /// Encodes the response as a UTF-8 SAORI/1.0 message string.
    pub fn encode_str(&self, charset: &str) -> String {
        let mut out = format!("SAORI/1.0 {}\r\n", self.status_line());
        let normalized_charset = if is_shift_jis(charset) {
            "Shift_JIS"
        } else {
            "UTF-8"
        };
        out.push_str(&format!("Charset: {normalized_charset}\r\n"));
        if let Some(res) = &self.result {
            out.push_str(&format!("Result: {}\r\n", clean_header_value(res)));
        }
        for (i, v) in self.values.iter().enumerate() {
            out.push_str(&format!("Value{i}: {}\r\n", clean_header_value(v)));
        }
        if let Some(err) = &self.error {
            out.push_str(&format!(
                "ErrorDescription: {}\r\n",
                clean_header_value(err)
            ));
        }
        out.push_str("\r\n");
        out
    }

    /// Encodes the response into raw bytes using the requested charset.
    pub fn encode_bytes(&self, charset: &str) -> Vec<u8> {
        let text = self.encode_str(charset);
        if is_shift_jis(charset) {
            let (cow, _, _) = SHIFT_JIS.encode(&text);
            cow.into_owned()
        } else {
            text.into_bytes()
        }
    }
}

fn clean_header_value(s: &str) -> String {
    s.replace("\r\n", " ").replace(['\r', '\n', '\0'], " ")
}

fn is_shift_jis(charset: &str) -> bool {
    let lower = charset.trim().to_ascii_lowercase();
    matches!(
        lower.as_str(),
        "shift_jis" | "shift-jis" | "sjis" | "cp932" | "ms932" | "windows-31j"
    )
}

fn decode_with_charset(bytes: &[u8], charset: &str) -> String {
    if is_shift_jis(charset) {
        let (cow, _, _) = SHIFT_JIS.decode(bytes);
        cow.into_owned()
    } else {
        let (cow, _, _) = UTF_8.decode(bytes);
        cow.into_owned()
    }
}
