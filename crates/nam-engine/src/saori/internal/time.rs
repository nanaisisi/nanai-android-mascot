//! `internal_time` SAORI-Ex module: `Now`, `Format`, `Parse`, `Diff`, `Add`, `IsLeapYear`, `DaysInMonth`.

use super::super::env::{SaoriCall, SaoriError, SaoriResult};
use jiff::Timestamp;
use jiff::tz::TimeZone;

pub fn dispatch(function: &str, call: &SaoriCall<'_>) -> Result<SaoriResult, SaoriError> {
    match function.to_ascii_lowercase().as_str() {
        "now" => {
            let ms = call.env.now_ms();
            let unit = call.opt("unit").unwrap_or("s").trim().to_ascii_lowercase();
            let val = match unit.as_str() {
                "ms" | "millis" => ms.to_string(),
                "iso" | "iso8601" => format_ts(ms, "%Y-%m-%dT%H:%M:%SZ", "UTC")?,
                _ => (ms / 1000).to_string(),
            };
            Ok(SaoriResult::new(val))
        }
        "format" => {
            let epoch = parse_epoch_ms(call.arg(0)?)?;
            let fmt = call.arg(1)?;
            let tz = call.opt("tz").unwrap_or("UTC");
            Ok(SaoriResult::new(format_ts(epoch, fmt, tz)?))
        }
        "parse" => {
            let text = call.arg(0)?.trim();
            let ts: Timestamp = text
                .parse()
                .map_err(|_| SaoriError::bad("invalid parameter"))?;
            Ok(SaoriResult::new(ts.as_second().to_string()))
        }
        "diff" => {
            let a = parse_epoch_ms(call.arg(0)?)?;
            let b = parse_epoch_ms(call.arg(1)?)?;
            let unit = call.opt("unit").unwrap_or("s").trim().to_ascii_lowercase();
            let diff_ms = a - b;
            let out = match unit.as_str() {
                "ms" => diff_ms,
                "m" | "min" => diff_ms / 60_000,
                "h" | "hour" => diff_ms / 3_600_000,
                "d" | "day" => diff_ms / 86_400_000,
                _ => diff_ms / 1000,
            };
            Ok(SaoriResult::new(out.to_string()))
        }
        "add" => {
            let base = parse_epoch_ms(call.arg(0)?)?;
            let amount = call
                .arg(1)?
                .trim()
                .parse::<i64>()
                .map_err(|_| SaoriError::bad("invalid parameter"))?;
            let unit = call.opt("unit").unwrap_or("s").trim().to_ascii_lowercase();
            let delta_ms = match unit.as_str() {
                "ms" => amount,
                "m" | "min" => amount * 60_000,
                "h" | "hour" => amount * 3_600_000,
                "d" | "day" => amount * 86_400_000,
                _ => amount * 1000,
            };
            Ok(SaoriResult::new(((base + delta_ms) / 1000).to_string()))
        }
        "isleapyear" => {
            let year = call.int_arg(0, -9999, 9999)?;
            Ok(SaoriResult::bool(is_leap_year(year)))
        }
        "daysinmonth" => {
            let year = call.int_arg(0, -9999, 9999)?;
            let month = call.int_arg(1, 1, 12)?;
            let days = match month {
                1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
                4 | 6 | 9 | 11 => 30,
                2 if is_leap_year(year) => 29,
                2 => 28,
                _ => unreachable!(),
            };
            Ok(SaoriResult::new(days.to_string()))
        }
        _ => Err(SaoriError::bad("unknown function")),
    }
}

fn is_leap_year(year: i64) -> bool {
    (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0)
}

fn parse_epoch_ms(s: &str) -> Result<i64, SaoriError> {
    let trimmed = s.trim();
    if let Ok(secs) = trimmed.parse::<i64>() {
        return Ok(secs * 1000);
    }
    let ts: Timestamp = trimmed
        .parse()
        .map_err(|_| SaoriError::bad("invalid parameter"))?;
    Ok(ts.as_millisecond())
}

fn format_ts(epoch_ms: i64, fmt: &str, tz_name: &str) -> Result<String, SaoriError> {
    let ts =
        Timestamp::from_millisecond(epoch_ms).map_err(|_| SaoriError::bad("invalid parameter"))?;
    let tz = if tz_name.eq_ignore_ascii_case("local") {
        TimeZone::system()
    } else if tz_name.eq_ignore_ascii_case("utc") || tz_name.eq_ignore_ascii_case("gmt") {
        TimeZone::UTC
    } else {
        TimeZone::get(tz_name).map_err(|_| SaoriError::bad("invalid parameter"))?
    };
    let zdt = ts.to_zoned_datetime(tz);
    Ok(zdt.strftime(fmt).to_string())
}
