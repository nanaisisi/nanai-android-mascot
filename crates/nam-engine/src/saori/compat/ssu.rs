//! `ssu` (Satori Standard Utility) compatibility SAORI module.
//!
//! Implements the core functions heavily used by Satori ghosts:
//! `calc`, `calc_float`, `if`, `unless`, `switch`, `nswitch`, `length`, `substr`,
//! `split`, `join`, `replace`, `replace_first`, `erase`, `erase_first`, `count`,
//! `index`, `rindex`, `zen2han`, `han2zen`, `hira2kata`, `kata2hira`, `trim`,
//! `compare`, `equals`, `is_digit`, `is_alpha`, `is_empty`, `sprintf`.

use super::super::codec::SaoriResponse;
use super::super::env::{SaoriError, SaoriResult};
use super::string::{to_hankaku, to_zenkaku};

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
    match cmd.to_ascii_lowercase().as_str() {
        "calc" => {
            let expr = arg(args, 0)?;
            let val = eval_expr(expr)?;
            Ok(SaoriResult::new((val.round() as i64).to_string()))
        }
        "calc_float" => {
            let expr = arg(args, 0)?;
            let val = eval_expr(expr)?;
            if val.fract() == 0.0 {
                Ok(SaoriResult::new(format!("{:.0}", val)))
            } else {
                Ok(SaoriResult::new(val.to_string()))
            }
        }
        "if" => {
            let cond = eval_bool_expr(arg(args, 0)?)?;
            let t = args.get(1).map(String::as_str).unwrap_or("");
            let f = args.get(2).map(String::as_str).unwrap_or("");
            Ok(SaoriResult::new(if cond { t } else { f }))
        }
        "unless" => {
            let cond = eval_bool_expr(arg(args, 0)?)?;
            let t = args.get(1).map(String::as_str).unwrap_or("");
            let f = args.get(2).map(String::as_str).unwrap_or("");
            Ok(SaoriResult::new(if !cond { t } else { f }))
        }
        "nswitch" => {
            let idx = arg(args, 0)?
                .trim()
                .parse::<isize>()
                .map_err(|_| SaoriError::bad("invalid parameter"))?;
            let chosen = if idx >= 0 {
                args.get(1 + idx as usize).map(String::as_str).unwrap_or("")
            } else {
                ""
            };
            Ok(SaoriResult::new(chosen))
        }
        "switch" => {
            let target = arg(args, 0)?;
            let mut i = 1;
            while i + 1 < args.len() {
                if args[i] == target {
                    return Ok(SaoriResult::new(args[i + 1].as_str()));
                }
                i += 2;
            }
            let fallback = if i < args.len() { args[i].as_str() } else { "" };
            Ok(SaoriResult::new(fallback))
        }
        "length" => Ok(SaoriResult::new(arg(args, 0)?.chars().count().to_string())),
        "substr" => {
            let s = arg(args, 0)?;
            let start = arg(args, 1)?
                .trim()
                .parse::<isize>()
                .map_err(|_| SaoriError::bad("invalid parameter"))?;
            let len = args
                .get(2)
                .and_then(|v| v.trim().parse::<usize>().ok())
                .unwrap_or(usize::MAX);
            let chars: Vec<char> = s.chars().collect();
            let begin = if start < 0 {
                chars.len().saturating_sub(start.unsigned_abs())
            } else {
                (start as usize).min(chars.len())
            };
            let end = begin.saturating_add(len).min(chars.len());
            let sub: String = chars[begin..end].iter().collect();
            Ok(SaoriResult::new(sub))
        }
        "split" => {
            let s = arg(args, 0)?;
            let delim = args.get(1).map(String::as_str).unwrap_or(",");
            let parts: Vec<String> = if delim.is_empty() {
                s.chars().map(|c| c.to_string()).collect()
            } else {
                s.split(delim).map(str::to_string).collect()
            };
            Ok(SaoriResult::with_values(parts.len().to_string(), parts))
        }
        "join" => {
            let delim = arg(args, 0)?;
            let joined = args[1..].join(delim);
            Ok(SaoriResult::new(joined))
        }
        "replace" => {
            let s = arg(args, 0)?;
            let from = arg(args, 1)?;
            let to = args.get(2).map(String::as_str).unwrap_or("");
            Ok(SaoriResult::new(s.replace(from, to)))
        }
        "replace_first" => {
            let s = arg(args, 0)?;
            let from = arg(args, 1)?;
            let to = args.get(2).map(String::as_str).unwrap_or("");
            Ok(SaoriResult::new(s.replacen(from, to, 1)))
        }
        "erase" => Ok(SaoriResult::new(arg(args, 0)?.replace(arg(args, 1)?, ""))),
        "erase_first" => Ok(SaoriResult::new(arg(args, 0)?.replacen(
            arg(args, 1)?,
            "",
            1,
        ))),
        "count" => {
            let s = arg(args, 0)?;
            let needle = arg(args, 1)?;
            let c = if needle.is_empty() {
                0
            } else {
                s.matches(needle).count()
            };
            Ok(SaoriResult::new(c.to_string()))
        }
        "index" => {
            let s = arg(args, 0)?;
            let needle = arg(args, 1)?;
            let pos = s
                .find(needle)
                .map(|byte_idx| s[..byte_idx].chars().count() as isize)
                .unwrap_or(-1);
            Ok(SaoriResult::new(pos.to_string()))
        }
        "rindex" => {
            let s = arg(args, 0)?;
            let needle = arg(args, 1)?;
            let pos = s
                .rfind(needle)
                .map(|byte_idx| s[..byte_idx].chars().count() as isize)
                .unwrap_or(-1);
            Ok(SaoriResult::new(pos.to_string()))
        }
        "zen2han" => Ok(SaoriResult::new(to_hankaku(arg(args, 0)?))),
        "han2zen" => Ok(SaoriResult::new(to_zenkaku(arg(args, 0)?))),
        "hira2kata" => Ok(SaoriResult::new(shift_kana(arg(args, 0)?, true))),
        "kata2hira" => Ok(SaoriResult::new(shift_kana(arg(args, 0)?, false))),
        "trim" => Ok(SaoriResult::new(arg(args, 0)?.trim())),
        "compare" => {
            let a = arg(args, 0)?;
            let b = arg(args, 1)?;
            let ord = match a.cmp(b) {
                std::cmp::Ordering::Less => -1,
                std::cmp::Ordering::Equal => 0,
                std::cmp::Ordering::Greater => 1,
            };
            Ok(SaoriResult::new(ord.to_string()))
        }
        "equals" => Ok(SaoriResult::bool(arg(args, 0)? == arg(args, 1)?)),
        "is_digit" => {
            let s = arg(args, 0)?;
            Ok(SaoriResult::bool(
                !s.is_empty() && s.chars().all(|c| c.is_ascii_digit()),
            ))
        }
        "is_alpha" => {
            let s = arg(args, 0)?;
            Ok(SaoriResult::bool(
                !s.is_empty() && s.chars().all(|c| c.is_ascii_alphabetic()),
            ))
        }
        "is_empty" => Ok(SaoriResult::bool(arg(args, 0)?.is_empty())),
        "sprintf" => {
            let fmt = arg(args, 0)?;
            Ok(SaoriResult::new(simple_sprintf(fmt, &args[1..])))
        }
        _ => Err(SaoriError::bad("unknown function")),
    }
}

fn arg(args: &[String], index: usize) -> Result<&str, SaoriError> {
    args.get(index)
        .map(String::as_str)
        .ok_or_else(|| SaoriError::bad("missing parameter"))
}

fn shift_kana(s: &str, to_kata: bool) -> String {
    s.chars()
        .map(|c| {
            let code = c as u32;
            if to_kata && (0x3041..=0x3096).contains(&code) {
                char::from_u32(code + 0x60).unwrap_or(c)
            } else if !to_kata && (0x30A1..=0x30F6).contains(&code) {
                char::from_u32(code - 0x60).unwrap_or(c)
            } else {
                c
            }
        })
        .collect()
}

fn simple_sprintf(fmt: &str, args: &[String]) -> String {
    let mut out = String::new();
    let mut chars = fmt.chars().peekable();
    let mut arg_idx = 0usize;
    while let Some(c) = chars.next() {
        if c == '%' {
            if chars.peek() == Some(&'%') {
                chars.next();
                out.push('%');
                continue;
            }
            while let Some(&nc) = chars.peek() {
                chars.next();
                if nc.is_ascii_alphabetic() {
                    if let Some(val) = args.get(arg_idx) {
                        out.push_str(val);
                    }
                    arg_idx += 1;
                    break;
                }
            }
        } else {
            out.push(c);
        }
    }
    out
}

/// Evaluates an arithmetic / comparison expression for `ssu.calc` / `ssu.if`.
pub fn eval_expr(expr: &str) -> Result<f64, SaoriError> {
    let mut parser = ExprParser::new(expr);
    let val = parser.parse_or()?;
    parser.skip_ws();
    if !parser.is_eof() {
        return Err(SaoriError::bad("invalid expression"));
    }
    Ok(val)
}

fn eval_bool_expr(expr: &str) -> Result<bool, SaoriError> {
    let trimmed = expr.trim();
    if trimmed.is_empty() {
        return Ok(false);
    }
    if let Ok(v) = eval_expr(trimmed) {
        return Ok(v != 0.0);
    }
    Ok(!matches!(
        trimmed.to_ascii_lowercase().as_str(),
        "0" | "false" | "null"
    ))
}

struct ExprParser<'a> {
    src: &'a [u8],
    pos: usize,
}

impl<'a> ExprParser<'a> {
    fn new(s: &'a str) -> Self {
        Self {
            src: s.as_bytes(),
            pos: 0,
        }
    }

    fn is_eof(&self) -> bool {
        self.pos >= self.src.len()
    }

    fn skip_ws(&mut self) {
        while self.pos < self.src.len() && self.src[self.pos].is_ascii_whitespace() {
            self.pos += 1;
        }
    }

    fn starts_with(&mut self, pat: &[u8]) -> bool {
        self.skip_ws();
        if self.src[self.pos..].starts_with(pat) {
            self.pos += pat.len();
            true
        } else {
            false
        }
    }

    fn parse_or(&mut self) -> Result<f64, SaoriError> {
        let mut lhs = self.parse_and()?;
        while self.starts_with(b"||") {
            let rhs = self.parse_and()?;
            lhs = if lhs != 0.0 || rhs != 0.0 { 1.0 } else { 0.0 };
        }
        Ok(lhs)
    }

    fn parse_and(&mut self) -> Result<f64, SaoriError> {
        let mut lhs = self.parse_cmp()?;
        while self.starts_with(b"&&") {
            let rhs = self.parse_cmp()?;
            lhs = if lhs != 0.0 && rhs != 0.0 { 1.0 } else { 0.0 };
        }
        Ok(lhs)
    }

    fn parse_cmp(&mut self) -> Result<f64, SaoriError> {
        let mut lhs = self.parse_add()?;
        loop {
            if self.starts_with(b"==") {
                let rhs = self.parse_add()?;
                lhs = if (lhs - rhs).abs() < f64::EPSILON {
                    1.0
                } else {
                    0.0
                };
            } else if self.starts_with(b"!=") {
                let rhs = self.parse_add()?;
                lhs = if (lhs - rhs).abs() >= f64::EPSILON {
                    1.0
                } else {
                    0.0
                };
            } else if self.starts_with(b"<=") {
                let rhs = self.parse_add()?;
                lhs = if lhs <= rhs { 1.0 } else { 0.0 };
            } else if self.starts_with(b">=") {
                let rhs = self.parse_add()?;
                lhs = if lhs >= rhs { 1.0 } else { 0.0 };
            } else if self.starts_with(b"<") {
                let rhs = self.parse_add()?;
                lhs = if lhs < rhs { 1.0 } else { 0.0 };
            } else if self.starts_with(b">") {
                let rhs = self.parse_add()?;
                lhs = if lhs > rhs { 1.0 } else { 0.0 };
            } else {
                break;
            }
        }
        Ok(lhs)
    }

    fn parse_add(&mut self) -> Result<f64, SaoriError> {
        let mut lhs = self.parse_mul()?;
        loop {
            if self.starts_with(b"+") {
                lhs += self.parse_mul()?;
            } else if self.starts_with(b"-") {
                lhs -= self.parse_mul()?;
            } else {
                break;
            }
        }
        Ok(lhs)
    }

    fn parse_mul(&mut self) -> Result<f64, SaoriError> {
        let mut lhs = self.parse_unary()?;
        loop {
            if self.starts_with(b"*") {
                lhs *= self.parse_unary()?;
            } else if self.starts_with(b"/") {
                let rhs = self.parse_unary()?;
                if rhs == 0.0 {
                    return Err(SaoriError::bad("division by zero"));
                }
                lhs /= rhs;
            } else if self.starts_with(b"%") {
                let rhs = self.parse_unary()?;
                if rhs == 0.0 {
                    return Err(SaoriError::bad("division by zero"));
                }
                lhs %= rhs;
            } else {
                break;
            }
        }
        Ok(lhs)
    }

    fn parse_unary(&mut self) -> Result<f64, SaoriError> {
        if self.starts_with(b"!") {
            let v = self.parse_unary()?;
            return Ok(if v == 0.0 { 1.0 } else { 0.0 });
        }
        if self.starts_with(b"-") {
            return Ok(-self.parse_unary()?);
        }
        if self.starts_with(b"+") {
            return self.parse_unary();
        }
        self.parse_primary()
    }

    fn parse_primary(&mut self) -> Result<f64, SaoriError> {
        if self.starts_with(b"(") {
            let v = self.parse_or()?;
            if !self.starts_with(b")") {
                return Err(SaoriError::bad("unclosed parenthesis"));
            }
            return Ok(v);
        }
        self.skip_ws();
        let start = self.pos;
        while self.pos < self.src.len()
            && (self.src[self.pos].is_ascii_digit() || self.src[self.pos] == b'.')
        {
            self.pos += 1;
        }
        if self.pos == start {
            return Err(SaoriError::bad("invalid expression"));
        }
        let s = std::str::from_utf8(&self.src[start..self.pos])
            .map_err(|_| SaoriError::bad("invalid expression"))?;
        s.parse::<f64>()
            .map_err(|_| SaoriError::bad("invalid expression"))
    }
}
