//! Android 向け iconv 互換シム (`encoding_rs` ベース)
//!
//! `cpp/yaya-shiori/ccct.cpp` が使用する `iconv_open` / `iconv` / `iconv_close` を
//! `encoding_rs` で実装し、Android Bionic libc 環境での文字コード変換を提供する。

use encoding_rs::{
    BIG5, Decoder, EUC_JP, EUC_KR, Encoder, Encoding, GBK, ISO_2022_JP, SHIFT_JIS, UTF_8,
};
use std::ffi::{CStr, c_char, c_int, c_void};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Charset {
    Utf8,
    ShiftJis,
    EucJp,
    Iso2022Jp,
    Big5,
    Gbk,
    EucKr,
}

impl Charset {
    fn from_name(name: &str) -> Option<Self> {
        let normalized: String = name
            .trim()
            .to_ascii_uppercase()
            .chars()
            .filter(|c| !matches!(c, '-' | '_' | '.' | ' '))
            .collect();
        match normalized.as_str() {
            "UTF8" | "UTF8N" | "CP65001" | "CSUTF8" => Some(Self::Utf8),
            "CP932" | "WINDOWS31J" | "SHIFTJIS" | "SJIS" | "MSKANJI" | "CSSHIFTJIS" => {
                Some(Self::ShiftJis)
            }
            "EUCJP" | "EUCJPMS" | "CSEUCJP" => Some(Self::EucJp),
            "ISO2022JP" | "CSISO2022JP" | "JIS" => Some(Self::Iso2022Jp),
            "CP950" | "BIG5" | "BIG5HKSCS" => Some(Self::Big5),
            "CP936" | "GBK" | "GB2312" | "GB18030" => Some(Self::Gbk),
            "CP949" | "UHC" | "EUCKR" => Some(Self::EucKr),
            _ => None,
        }
    }

    fn encoding(self) -> &'static Encoding {
        match self {
            Self::Utf8 => UTF_8,
            Self::ShiftJis => SHIFT_JIS,
            Self::EucJp => EUC_JP,
            Self::Iso2022Jp => ISO_2022_JP,
            Self::Big5 => BIG5,
            Self::Gbk => GBK,
            Self::EucKr => EUC_KR,
        }
    }
}

enum Direction {
    Utf8ToMbcs(Encoder),
    MbcsToUtf8(Decoder),
    Passthrough,
}

struct IconvDescriptor {
    from: Charset,
    to: Charset,
    direction: Direction,
}

impl IconvDescriptor {
    fn new(from: Charset, to: Charset) -> Self {
        let direction = match (from, to) {
            (a, b) if a == b => Direction::Passthrough,
            (Charset::Utf8, target) => Direction::Utf8ToMbcs(target.encoding().new_encoder()),
            (source, Charset::Utf8) => Direction::MbcsToUtf8(source.encoding().new_decoder()),
            // `ccct.cpp` は必ず UTF-8 を仲介するためここには来ないが、安全側で UTF-8 デコーダを置く
            (source, _) => Direction::MbcsToUtf8(source.encoding().new_decoder()),
        };
        Self {
            from,
            to,
            direction,
        }
    }

    fn reset(&mut self) {
        self.direction = match (self.from, self.to) {
            (a, b) if a == b => Direction::Passthrough,
            (Charset::Utf8, target) => Direction::Utf8ToMbcs(target.encoding().new_encoder()),
            (source, Charset::Utf8) => Direction::MbcsToUtf8(source.encoding().new_decoder()),
            (source, _) => Direction::MbcsToUtf8(source.encoding().new_decoder()),
        };
    }

    fn convert(&mut self, in_slice: &[u8], out_slice: &mut [u8]) -> (usize, usize, Option<c_int>) {
        match &mut self.direction {
            Direction::Passthrough => {
                let copy_len = in_slice.len().min(out_slice.len());
                out_slice[..copy_len].copy_from_slice(&in_slice[..copy_len]);
                let err = (copy_len < in_slice.len()).then_some(libc::E2BIG);
                (copy_len, copy_len, err)
            }
            Direction::Utf8ToMbcs(encoder) => {
                // `in_slice` が UTF-8 として先頭から妥当な範囲を切り出す
                let valid_str = match std::str::from_utf8(in_slice) {
                    Ok(s) => s,
                    Err(e) => {
                        if e.valid_up_to() == 0 {
                            return (0, 0, Some(libc::EILSEQ));
                        }
                        unsafe { std::str::from_utf8_unchecked(&in_slice[..e.valid_up_to()]) }
                    }
                };

                let (result, read, written) =
                    encoder.encode_from_utf8_without_replacement(valid_str, out_slice, true);

                match result {
                    encoding_rs::EncoderResult::InputEmpty => {
                        let err = (valid_str.len() < in_slice.len()).then_some(libc::EILSEQ);
                        (read, written, err)
                    }
                    encoding_rs::EncoderResult::OutputFull => (read, written, Some(libc::E2BIG)),
                    encoding_rs::EncoderResult::Unmappable(ch) => {
                        // `encode_from_utf8_without_replacement` は Unmappable 時に `ch` 分も read に含めるが、
                        // `ccct.cpp` は `EILSEQ` 時に自分で 1 文字スキップする設計のため、1 文字分巻き戻す
                        let rewind = ch.len_utf8().min(read);
                        (read - rewind, written, Some(libc::EILSEQ))
                    }
                }
            }
            Direction::MbcsToUtf8(decoder) => {
                let (result, read, written) =
                    decoder.decode_to_utf8_without_replacement(in_slice, out_slice, true);

                match result {
                    encoding_rs::DecoderResult::InputEmpty => (read, written, None),
                    encoding_rs::DecoderResult::OutputFull => (read, written, Some(libc::E2BIG)),
                    encoding_rs::DecoderResult::Malformed(bad_len, _) => {
                        // `decode_to_utf8_without_replacement` は Malformed バイトを消費済みにするため、
                        // `ccct.cpp` 側の 1 バイトスキップと合わせるため `bad_len` 分巻き戻す
                        let rewind = usize::from(bad_len).min(read);
                        (read - rewind, written, Some(libc::EILSEQ))
                    }
                }
            }
        }
    }
}

#[inline]
fn set_errno(err: c_int) {
    #[cfg(target_os = "android")]
    unsafe {
        *libc::__errno() = err;
    }
    #[cfg(all(unix, not(target_os = "android")))]
    {
        let _ = err;
    }
    #[cfg(windows)]
    {
        let _ = err;
    }
}

#[inline]
fn invalid_iconv_t() -> *mut c_void {
    usize::MAX as *mut c_void
}

/// `iconv_open(tocode, fromcode)` のシム実装
///
/// # Safety
/// `tocode` と `fromcode` は NUL 終端された有効な C 文字列でなければならない。
#[unsafe(no_mangle)]
pub unsafe extern "C" fn nanai_iconv_open(
    tocode: *const c_char,
    fromcode: *const c_char,
) -> *mut c_void {
    if tocode.is_null() || fromcode.is_null() {
        set_errno(libc::EINVAL);
        return invalid_iconv_t();
    }
    let to_str = unsafe { CStr::from_ptr(tocode) }.to_string_lossy();
    let from_str = unsafe { CStr::from_ptr(fromcode) }.to_string_lossy();

    let (Some(to_cs), Some(from_cs)) = (Charset::from_name(&to_str), Charset::from_name(&from_str))
    else {
        set_errno(libc::EINVAL);
        return invalid_iconv_t();
    };

    let desc = Box::new(IconvDescriptor::new(from_cs, to_cs));
    Box::into_raw(desc).cast::<c_void>()
}

/// `iconv(cd, inbuf, inbytesleft, outbuf, outbytesleft)` のシム実装
///
/// # Safety
/// `cd` は `nanai_iconv_open` が返した有効な記述子、`inbuf`/`inbytesleft`/`outbuf`/`outbytesleft`
/// はそれぞれ有効なポインタでなければならない。
#[unsafe(no_mangle)]
pub unsafe extern "C" fn nanai_iconv(
    cd: *mut c_void,
    inbuf: *mut *mut c_char,
    inbytesleft: *mut usize,
    outbuf: *mut *mut c_char,
    outbytesleft: *mut usize,
) -> usize {
    if cd.is_null() || cd == invalid_iconv_t() {
        set_errno(libc::EBADF);
        return usize::MAX;
    }
    let desc = unsafe { &mut *cd.cast::<IconvDescriptor>() };

    // 状態リセット / シフト状態終了シーケンス
    if inbuf.is_null() || unsafe { (*inbuf).is_null() } {
        desc.reset();
        return 0;
    }

    if inbytesleft.is_null() || outbuf.is_null() || outbytesleft.is_null() {
        set_errno(libc::EINVAL);
        return usize::MAX;
    }

    let in_left = unsafe { *inbytesleft };
    let out_left = unsafe { *outbytesleft };
    let in_ptr = unsafe { *inbuf }.cast::<u8>();
    let out_ptr = unsafe { *outbuf }.cast::<u8>();

    if in_left == 0 {
        return 0;
    }
    if in_ptr.is_null() || out_ptr.is_null() {
        set_errno(libc::EINVAL);
        return usize::MAX;
    }

    let in_slice = unsafe { std::slice::from_raw_parts(in_ptr, in_left) };
    let out_slice = unsafe { std::slice::from_raw_parts_mut(out_ptr, out_left) };

    let (read, written, err) = desc.convert(in_slice, out_slice);
    unsafe {
        *inbuf = (*inbuf).add(read);
        *inbytesleft -= read;
        *outbuf = (*outbuf).add(written);
        *outbytesleft -= written;
    }

    if let Some(code) = err {
        set_errno(code);
        usize::MAX
    } else {
        0
    }
}

/// `iconv_close(cd)` のシム実装
///
/// # Safety
/// `cd` は `nanai_iconv_open` が返した記述子でなければならない。
#[unsafe(no_mangle)]
pub unsafe extern "C" fn nanai_iconv_close(cd: *mut c_void) -> c_int {
    if cd.is_null() || cd == invalid_iconv_t() {
        set_errno(libc::EBADF);
        return -1;
    }
    unsafe {
        drop(Box::from_raw(cd.cast::<IconvDescriptor>()));
    }
    0
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::ffi::CString;

    fn run_iconv(from: &str, to: &str, input: &[u8], chunk_out: usize) -> (Vec<u8>, usize) {
        let from_c = CString::new(from).unwrap();
        let to_c = CString::new(to).unwrap();
        let cd = unsafe { nanai_iconv_open(to_c.as_ptr(), from_c.as_ptr()) };
        assert_ne!(cd, invalid_iconv_t());

        let mut in_vec = input.to_vec();
        let mut in_ptr = in_vec.as_mut_ptr().cast::<c_char>();
        let mut in_left = in_vec.len();
        let mut out_total = Vec::new();
        let mut out_buf = vec![0u8; chunk_out.max(8)];
        let mut last_ret = 0usize;

        for _ in 0..64 {
            let mut out_ptr = out_buf.as_mut_ptr().cast::<c_char>();
            let mut out_left = out_buf.len();
            let ret =
                unsafe { nanai_iconv(cd, &mut in_ptr, &mut in_left, &mut out_ptr, &mut out_left) };
            let written = out_buf.len() - out_left;
            out_total.extend_from_slice(&out_buf[..written]);
            last_ret = ret;
            if in_left == 0 || ret != usize::MAX {
                break;
            }
            if written == 0 {
                // `EILSEQ`: 1 バイト/文字スキップを模擬
                let skip = if from.eq_ignore_ascii_case("UTF-8") {
                    let b = unsafe { *in_ptr.cast::<u8>() };
                    if (b & 0xe0) == 0xc0 {
                        2
                    } else if (b & 0xf0) == 0xe0 {
                        3
                    } else if (b & 0xf8) == 0xf0 {
                        4
                    } else {
                        1
                    }
                    .min(in_left)
                } else {
                    1
                };
                in_ptr = unsafe { in_ptr.add(skip) };
                in_left -= skip;
                out_total.push(b'?');
            }
        }

        assert_eq!(unsafe { nanai_iconv_close(cd) }, 0);
        (out_total, last_ret)
    }

    #[test]
    fn test_cp932_roundtrip_and_chunking() {
        let utf8 = "こんにちは世界_YAYA".as_bytes();
        let (sjis, ret1) = run_iconv("UTF-8", "CP932", utf8, 8);
        assert_eq!(ret1, 0);
        let (back, ret2) = run_iconv("CP932", "UTF-8", &sjis, 8);
        assert_eq!(ret2, 0);
        assert_eq!(back, utf8);
    }

    #[test]
    fn test_euc_jp_roundtrip() {
        let utf8 = "伺かゴーストテスト".as_bytes();
        let (euc, ret1) = run_iconv("UTF-8", "EUC-JP", utf8, 64);
        assert_eq!(ret1, 0);
        let (back, ret2) = run_iconv("EUC-JP", "UTF-8", &euc, 64);
        assert_eq!(ret2, 0);
        assert_eq!(back, utf8);
    }

    #[test]
    fn test_unmappable_char_replaced_without_loop() {
        // 絵文字は CP932 で表現不可 -> EILSEQ でスキップして '?' 置換
        let utf8 = "A😀B".as_bytes();
        let (sjis, _) = run_iconv("UTF-8", "CP932", utf8, 32);
        assert_eq!(sjis, b"A?B");
    }
}
