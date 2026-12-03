//! 拡張さくらスクリプトタグ (\_w, \__q, \_u, \_m, \_s, \_q, \_n, \_?, \_!, \_a) パース処理

use super::helpers::{parse_bracket_arg, split_bracket_args};
use crate::sakura_script::types::SakuraToken;
use std::iter::Peekable;

#[allow(non_camel_case_types)]
pub struct Parse_extended_tagParams<'a, 'b, I: Iterator<Item = char>> {
    pub(crate) chars: &'a mut Peekable<I>,
    pub(crate) text_buf: &'b mut String,
    pub(crate) tokens: &'b mut Vec<SakuraToken>,
    pub(crate) raw_mode_delimiter: &'b mut Option<String>,
}

impl<'a, 'b, I: Iterator<Item = char>> Parse_extended_tagParams<'a, 'b, I> {
    pub fn new(
        chars: &'a mut Peekable<I>,
        text_buf: &'b mut String,
        tokens: &'b mut Vec<SakuraToken>,
        raw_mode_delimiter: &'b mut Option<String>,
    ) -> Self {
        Self {
            chars,
            text_buf,
            tokens,
            raw_mode_delimiter,
        }
    }

    pub fn into_parts(
        self,
    ) -> (
        &'a mut Peekable<I>,
        &'b mut String,
        &'b mut Vec<SakuraToken>,
        &'b mut Option<String>,
    ) {
        (
            self.chars,
            self.text_buf,
            self.tokens,
            self.raw_mode_delimiter,
        )
    }
}

pub fn parse_extended_tag<I: Iterator<Item = char>>(params: Parse_extended_tagParams<'_, '_, I>) {
    let (chars, text_buf, tokens, raw_mode_delimiter) = params.into_parts();
    if let Some(&tag_ch) = chars.peek() {
        match tag_ch {
            'w' => {
                chars.next();
                if let Some(arg) = parse_bracket_arg(chars)
                    && let Ok(ms) = arg.parse::<u32>()
                {
                    if !text_buf.is_empty() {
                        tokens.push(SakuraToken::Text(std::mem::take(text_buf)));
                    }
                    tokens.push(SakuraToken::Wait(ms));
                }
            }
            '_' => {
                chars.next();
                if chars.peek() == Some(&'q') {
                    chars.next();
                    if !text_buf.is_empty() {
                        tokens.push(SakuraToken::Text(std::mem::take(text_buf)));
                    }
                    if let Some(arg) = parse_bracket_arg(chars) {
                        let args: Vec<String> =
                            arg.split(',').map(|s| s.trim().to_string()).collect();
                        let id = args.first().cloned().unwrap_or_default();
                        tokens.push(SakuraToken::ChoiceScopeBegin { id, args });
                    } else {
                        tokens.push(SakuraToken::ChoiceScopeEnd);
                    }
                } else if chars.peek() == Some(&'v') {
                    chars.next();
                    if !text_buf.is_empty() {
                        tokens.push(SakuraToken::Text(std::mem::take(text_buf)));
                    }
                    let path = parse_bracket_arg(chars).unwrap_or_default();
                    tokens.push(SakuraToken::Voice { path });
                } else {
                    text_buf.push('\\');
                    text_buf.push('_');
                    text_buf.push('_');
                }
            }
            'u' | 'm' => {
                chars.next();
                if let Some(arg) = parse_bracket_arg(chars) {
                    let raw = arg.trim();
                    let code = if raw.starts_with("0x") || raw.starts_with("0X") {
                        u32::from_str_radix(&raw[2..], 16)
                    } else {
                        raw.parse::<u32>()
                    };
                    if let Ok(c) = code {
                        let is_m = tag_ch == 'm';
                        if (!is_m || c <= 0xff)
                            && let Some(ch) = char::from_u32(c)
                        {
                            text_buf.push(ch);
                        }
                    }
                }
            }
            's' => {
                chars.next();
                let _ = parse_bracket_arg(chars);
                tokens.push(SakuraToken::Sync(true));
            }
            'q' => {
                chars.next();
                tokens.push(SakuraToken::Quick(true));
            }
            'n' => {
                chars.next();
                tokens.push(SakuraToken::NoAutoWrap);
            }
            '?' | '!' => {
                chars.next();
                let delim = format!("_{}", tag_ch);
                tokens.push(SakuraToken::RawToggle {
                    active: true,
                    delimiter: delim.clone(),
                });
                *raw_mode_delimiter = Some(delim);
            }
            'a' => {
                chars.next();
                if let Some(arg) = parse_bracket_arg(chars) {
                    let mut anchor_text = String::new();
                    while let Some(&a_ch) = chars.peek() {
                        if a_ch == '\\' || a_ch == '/' {
                            chars.next();
                            if chars.peek() == Some(&'_') {
                                chars.next();
                                if chars.peek() == Some(&'a') {
                                    chars.next();
                                    break;
                                }
                                anchor_text.push('\\');
                                anchor_text.push('_');
                            } else {
                                anchor_text.push('\\');
                            }
                        } else {
                            anchor_text.push(chars.next().unwrap());
                        }
                    }
                    tokens.push(SakuraToken::Anchor {
                        id: arg,
                        text: anchor_text,
                    });
                }
            }
            'b' | 'B' => {
                chars.next();
                if let Some(arg) = parse_bracket_arg(chars) {
                    if !text_buf.is_empty() {
                        tokens.push(SakuraToken::Text(std::mem::take(text_buf)));
                    }
                    let parts = split_bracket_args(&arg);
                    let path = parts.first().cloned().unwrap_or_default();
                    if !path.is_empty() {
                        let second = parts.get(1).map(|s| s.trim()).unwrap_or("");
                        let is_inline = second.eq_ignore_ascii_case("inline");
                        let (x, y, opt_start) = if is_inline {
                            (0, 0, 2)
                        } else if let Ok(px) = second.parse::<i32>() {
                            if let Some(Ok(py)) = parts.get(2).map(|s| s.trim().parse::<i32>()) {
                                (px, py, 3)
                            } else {
                                (px, 0, 2)
                            }
                        } else {
                            (0, 0, 1)
                        };
                        let options = parts
                            .into_iter()
                            .skip(opt_start)
                            .filter(|s| !s.is_empty())
                            .collect();
                        tokens.push(SakuraToken::BalloonImage {
                            path,
                            x,
                            y,
                            inline: is_inline,
                            options,
                        });
                    }
                }
            }
            _ => {
                // 未知の拡張タグはタグ文字と後続 [...] 引数を消費し、テキストとして露出させない
                chars.next();
                let _ = parse_bracket_arg(chars);
            }
        }
    }
}
