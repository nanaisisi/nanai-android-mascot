//! System/OS compatibility SAORI modules (`textcopy`, `clipcopy`, `saori_ip`,
//! `saori_cpuid`, `cpuusage`, `httpc`, `mciaudio`, `houchi`, `hanayu`, `calc`).

use super::super::codec::SaoriResponse;
use super::super::env::SaoriEnv;
use super::ssu::eval_expr;
use std::path::PathBuf;

pub fn textcopy(args: &[String], env: &dyn SaoriEnv) -> SaoriResponse {
    let Some(text) = args.first().filter(|s| !s.is_empty()) else {
        return SaoriResponse::error(400, "invalid parameter");
    };
    let copied = match args.get(2).filter(|s| !s.is_empty()) {
        Some(nl) => text.replace(nl.as_str(), "\r\n"),
        None => text.clone(),
    };
    if !env.copy_text(&copied) {
        return SaoriResponse::error(400, "clipboard error");
    }
    let echo_back = args
        .get(1)
        .and_then(|s| s.trim().parse::<i64>().ok())
        .is_some_and(|v| v != 0);
    if echo_back {
        SaoriResponse::ok(text.clone())
    } else {
        SaoriResponse::no_content()
    }
}

pub fn clipcopy(args: &[String], env: &dyn SaoriEnv) -> SaoriResponse {
    let Some(text) = args.first() else {
        return SaoriResponse::error(400, "invalid parameter");
    };
    let copied = text
        .replace("\\\\n", "\0")
        .replace("\\n", "\r\n")
        .replace('\0', "\\n");
    if !env.copy_text(&copied) {
        return SaoriResponse::error(400, "clipboard error");
    }
    SaoriResponse::no_content()
}

pub fn saori_ip(args: &[String], env: &dyn SaoriEnv) -> SaoriResponse {
    let cmd = args
        .first()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    if cmd.is_empty() {
        return SaoriResponse::error(400, "unknown function");
    }
    if "getlocalip".starts_with(&cmd) {
        match env.local_address() {
            Some(ip) => SaoriResponse::ok(ip),
            None => SaoriResponse::error(500, "no address"),
        }
    } else if "getlocalhostname".starts_with(&cmd) {
        match env.host_name() {
            Some(host) => SaoriResponse::ok(host),
            None => SaoriResponse::error(500, "no hostname"),
        }
    } else if "getinternetip".starts_with(&cmd) {
        SaoriResponse::error(500, "not supported")
    } else {
        SaoriResponse::error(400, "unknown function")
    }
}

pub fn saori_cpuid(args: &[String], env: &dyn SaoriEnv) -> SaoriResponse {
    if args.is_empty() {
        return SaoriResponse::no_content();
    }
    let d = env.device_info();
    let values: Vec<Option<String>> = args
        .iter()
        .map(|raw| {
            let key = raw.trim().trim_start_matches('!').to_ascii_lowercase();
            match key.as_str() {
                "os.name" => Some(d.os_name.clone()),
                "os.version" => Some(d.os_version.clone()),
                "cpu.vendor" => Some(d.cpu_vendor.clone()),
                "cpu.brand" | "cpu.name" => Some(d.cpu_brand.clone()),
                "cpu.num" | "cpu.cores" => Some(d.cpu_cores.to_string()),
                "cpu.clock" | "cpu.clockex" => Some(d.cpu_clock_mhz.to_string()),
                "cpu.features" | "cpu.feature" => Some(d.cpu_features.clone()),
                "mem.total" | "memory.total" => Some(d.mem_total_mb.to_string()),
                "mem.free" | "memory.free" => Some(d.mem_free_mb.to_string()),
                _ => None,
            }
        })
        .collect();

    if values.iter().all(Option::is_none) {
        return SaoriResponse::error(400, "param error");
    }
    let out: Vec<String> = values.into_iter().map(Option::unwrap_or_default).collect();
    let first = out.first().cloned().unwrap_or_default();
    SaoriResponse::ok_values(first, out)
}

pub fn cpuusage(env: &dyn SaoriEnv) -> SaoriResponse {
    match env.cpu_load() {
        Some(pct) => SaoriResponse::ok(pct.to_string()),
        None => SaoriResponse::error(500, "unavailable"),
    }
}

pub fn httpc(args: &[String], env: &dyn SaoriEnv) -> SaoriResponse {
    let Some(url) = args.first().map(|s| s.trim()).filter(|s| !s.is_empty()) else {
        return SaoriResponse::ok(if env.online() { "1" } else { "0" });
    };
    match env.http_get(url) {
        Some(bytes) => {
            let text = String::from_utf8_lossy(&bytes).into_owned();
            SaoriResponse::ok(text)
        }
        None => SaoriResponse::error(500, "http error"),
    }
}

pub fn mciaudio(args: &[String], env: &dyn SaoriEnv) -> SaoriResponse {
    let cmd = args
        .first()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let file = args.get(1).map(|p| {
        let rel = p.replace('\\', "/");
        match env.ghost_master() {
            Some(base) => base.join(rel),
            None => PathBuf::from(rel),
        }
    });
    if env.audio(&cmd, file.as_deref()) {
        SaoriResponse::no_content()
    } else {
        SaoriResponse::error(400, "audio error")
    }
}

pub fn calc(args: &[String]) -> SaoriResponse {
    let Some(expr) = args.first() else {
        return SaoriResponse::error(400, "missing parameter");
    };
    match eval_expr(expr) {
        Ok(v) if v.fract() == 0.0 => SaoriResponse::ok(format!("{:.0}", v)),
        Ok(v) => SaoriResponse::ok(v.to_string()),
        Err(e) => e.into_response(),
    }
}
