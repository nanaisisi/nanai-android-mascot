//! SHIORI Dynamic Request Handling

use super::engine::ShioriDynamicEngine;
use std::sync::atomic::Ordering;

fn encode_shiori_request_bytes(request_str: &str, use_shift_jis: bool) -> Vec<u8> {
    if !use_shift_jis {
        return request_str.as_bytes().to_vec();
    }
    let normalized = request_str
        .replace("Charset: UTF-8", "Charset: Shift_JIS")
        .replace("Charset: utf-8", "Charset: Shift_JIS");
    let (encoded, _, _) = encoding_rs::SHIFT_JIS.encode(&normalized);
    encoded.into_owned()
}

fn decode_shiori_response_and_detect_charset(
    data: &[u8],
    use_shift_jis: &std::sync::atomic::AtomicBool,
) -> String {
    let ascii_head = String::from_utf8_lossy(data);
    let mut header_charset_sjis: Option<bool> = None;
    for line in ascii_head.lines() {
        if line.trim().is_empty() {
            break;
        }
        if let Some((k, v)) = line.split_once(':')
            && k.trim().eq_ignore_ascii_case("charset")
        {
            let val = v.trim().to_ascii_lowercase();
            if val.contains("shift_jis")
                || val.contains("shift-jis")
                || val == "sjis"
                || val == "cp932"
                || val == "ms932"
            {
                header_charset_sjis = Some(true);
            } else if val.contains("utf-8") || val == "utf8" {
                header_charset_sjis = Some(false);
            }
        }
    }
    if let Some(is_sjis) = header_charset_sjis {
        use_shift_jis.store(is_sjis, Ordering::Relaxed);
    }

    if header_charset_sjis == Some(true) {
        return encoding_rs::SHIFT_JIS.decode(data).0.into_owned();
    }
    let (cow, _, had_errors) = encoding_rs::UTF_8.decode(data);
    if had_errors {
        use_shift_jis.store(true, Ordering::Relaxed);
        encoding_rs::SHIFT_JIS.decode(data).0.into_owned()
    } else {
        cow.into_owned()
    }
}

#[cfg(not(windows))]
use super::host::Hglobal;
#[cfg(windows)]
use super::host::{GMEM_FIXED, GlobalAlloc, GlobalFree};

impl ShioriDynamicEngine {
    /// SHIORI::request(req) (SHIORI 2.x 自動フォールバック対応)
    pub fn request(&self, request_str: &str) -> Result<String, String> {
        let res = self.request_raw(request_str);
        if let Ok(ref text) = res
            && (text.contains("400 Bad Request")
                || text.contains("500 Internal")
                || text.is_empty())
            && request_str.starts_with("GET ")
            && request_str.contains("SHIORI/3.0")
        {
            let translated = request_str.replace("SHIORI/3.0", "SHIORI/2.x");
            if let Ok(fallback_res) = self.request_raw(&translated)
                && !fallback_res.contains("400 Bad Request")
            {
                let wrapped = format!(
                    "SHIORI/3.0 200 OK\r\nCharset: UTF-8\r\nValue: {}\r\n\r\n",
                    fallback_res.trim()
                );
                return Ok(wrapped);
            }
        }
        res
    }

    /// 内部低レベル SHIORI::request 呼び出し
    fn request_raw(&self, request_str: &str) -> Result<String, String> {
        if !self.is_loaded {
            return Err("SHIORI is not loaded".to_string());
        }

        #[cfg(not(windows))]
        {
            let _ = request_str;
            Err("Dynamic SHIORI DLL is only supported on Windows".to_string())
        }

        #[cfg(windows)]
        {
            let encoded_req = encode_shiori_request_bytes(
                request_str,
                self.use_shift_jis.load(Ordering::Relaxed),
            );
            let bytes = encoded_req.as_slice();
            let mut len = bytes.len() as std::ffi::c_long;

            if let Some(host) = &self.host {
                let (_, data) = host.lock().map_err(|e| e.to_string())?.call(2, bytes)?;
                if data.is_empty() {
                    return Ok("SHIORI/3.0 204 No Content\r\nCharset: UTF-8\r\n\r\n".to_string());
                }
                return Ok(decode_shiori_response_and_detect_charset(
                    &data,
                    &self.use_shift_jis,
                ));
            }
            let (_, _, fn_request) = self.fns.ok_or("not loaded")?;

            unsafe {
                let hmem = GlobalAlloc(GMEM_FIXED, bytes.len() + 1);
                if hmem.is_null() {
                    return Err("GlobalAlloc failed".to_string());
                }
                std::ptr::copy_nonoverlapping(bytes.as_ptr(), hmem as *mut u8, bytes.len());
                *(hmem as *mut u8).add(bytes.len()) = 0;

                let result_hmem = (fn_request)(hmem, &mut len);
                GlobalFree(hmem);

                if result_hmem.is_null() || len <= 0 {
                    return Ok("SHIORI/3.0 204 No Content\r\nCharset: UTF-8\r\n\r\n".to_string());
                }

                let slice = std::slice::from_raw_parts(result_hmem as *const u8, len as usize);
                let response =
                    decode_shiori_response_and_detect_charset(slice, &self.use_shift_jis);

                GlobalFree(result_hmem);
                Ok(response)
            }

            #[cfg(not(windows))]
            unsafe {
                let mut buf = bytes.to_vec();
                buf.push(0);
                let ptr = buf.as_mut_ptr() as Hglobal;
                let result_ptr = (fn_request)(ptr, &mut len);

                if result_ptr.is_null() || len <= 0 {
                    return Ok("SHIORI/3.0 204 No Content\r\nCharset: UTF-8\r\n\r\n".to_string());
                }

                let slice = std::slice::from_raw_parts(result_ptr as *const u8, len as usize);
                let (cow, _, had_errors) = encoding_rs::UTF_8.decode(slice);
                let response = if had_errors {
                    let (sjis_cow, _, _) = encoding_rs::SHIFT_JIS.decode(slice);
                    sjis_cow.into_owned()
                } else {
                    cow.into_owned()
                };

                libc::free(result_ptr);
                Ok(response)
            }
        }
    }
}
