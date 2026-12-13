//! `internal_random` SAORI-Ex module: `Bytes`, `Number`, `UUID`.

use super::super::env::{SaoriCall, SaoriError, SaoriResult};
use super::data::encode_bytes;

pub fn dispatch(function: &str, call: &SaoriCall<'_>) -> Result<SaoriResult, SaoriError> {
    match function.to_ascii_lowercase().as_str() {
        "bytes" => {
            let len = call.int_arg(0, 1, 1024)? as usize;
            let mut buf = vec![0u8; len];
            call.env.random_bytes(&mut buf);
            let out_fmt = call.opt("out").unwrap_or("hex");
            Ok(SaoriResult::new(encode_bytes(&buf, out_fmt)?))
        }
        "number" => {
            // Support both `Number(max)` (1 arg: 1..=max) and `Number(min, max)` (2 args: min..=max)
            let (min, max) = if call.positional.len() == 1 {
                let max = call.int_arg(0, 1, i64::MAX)?;
                (1i64, max)
            } else {
                let min = call.int_arg(0, i64::MIN, i64::MAX)?;
                let max = call.int_arg(1, min, i64::MAX)?;
                (min, max)
            };
            let val = uniform_range(call, min, max);
            Ok(SaoriResult::new(val.to_string()))
        }
        "uuid" => {
            let version = call.opt("version").unwrap_or("4").trim();
            match version {
                "4" => Ok(SaoriResult::new(uuid_v4(call))),
                "7" => Ok(SaoriResult::new(uuid_v7(call))),
                _ => Err(SaoriError::bad("invalid parameter")),
            }
        }
        _ => Err(SaoriError::bad("unknown function")),
    }
}

fn uniform_range(call: &SaoriCall<'_>, min: i64, max: i64) -> i64 {
    if min == max {
        return min;
    }
    let span = (max as i128 - min as i128 + 1) as u128;
    let mut buf = [0u8; 16];
    let limit = u128::MAX - (u128::MAX % span);
    loop {
        call.env.random_bytes(&mut buf);
        let r = u128::from_le_bytes(buf);
        if r < limit {
            return (min as i128 + (r % span) as i128) as i64;
        }
    }
}

fn uuid_v4(call: &SaoriCall<'_>) -> String {
    let mut b = [0u8; 16];
    call.env.random_bytes(&mut b);
    b[6] = (b[6] & 0x0F) | 0x40;
    b[8] = (b[8] & 0x3F) | 0x80;
    format_uuid(&b)
}

fn uuid_v7(call: &SaoriCall<'_>) -> String {
    let mut b = [0u8; 16];
    call.env.random_bytes(&mut b);
    let ms = call.env.now_ms().max(0) as u64;
    for (i, byte) in b.iter_mut().take(6).enumerate() {
        *byte = (ms >> (8 * (5 - i))) as u8;
    }
    b[6] = (b[6] & 0x0F) | 0x70;
    b[8] = (b[8] & 0x3F) | 0x80;
    format_uuid(&b)
}

fn format_uuid(b: &[u8; 16]) -> String {
    format!(
        "{:02x}{:02x}{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}{:02x}{:02x}{:02x}{:02x}",
        b[0],
        b[1],
        b[2],
        b[3],
        b[4],
        b[5],
        b[6],
        b[7],
        b[8],
        b[9],
        b[10],
        b[11],
        b[12],
        b[13],
        b[14],
        b[15]
    )
}
