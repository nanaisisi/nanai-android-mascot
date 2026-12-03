//! Command-line parser for `nam` startup options.

use std::net::{Ipv4Addr, Ipv6Addr};
use std::path::PathBuf;

use super::types::{
    BootOptionFlags, DumpBindEntry, DumpSurfaceOptions, HelpRequest, OfflineDumpOptions,
    OfflineToolKind, OfflineToolOptions, SstpListenTarget, StartupOptions, TimeShiftSpec,
    WindowModeOption,
};

/// Parse `std::env::args()` (skipping argv[0]).
pub fn parse_env_args() -> StartupOptions {
    parse_args(std::env::args().skip(1))
}

/// Parse an iterator of command-line arguments (excluding argv[0]).
pub fn parse_args<I, S>(args: I) -> StartupOptions
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    let tokens: Vec<String> = args.into_iter().map(|s| s.as_ref().to_string()).collect();
    let mut opts = StartupOptions {
        offline_dump: OfflineDumpOptions {
            output_prefix: "surface".to_string(),
            ..Default::default()
        },
        offline_tool: OfflineToolOptions::default(),
        ..Default::default()
    };

    let mut i = 0;
    while i < tokens.len() {
        let token = &tokens[i];
        if let Some(long_body) = token.strip_prefix("--") {
            i = parse_long_option(long_body, &tokens, i, &mut opts);
        } else if is_short_option(token) {
            i = parse_short_option(token, &tokens, i, &mut opts);
        } else {
            i += 1;
        }
    }

    opts
}

fn is_short_option(token: &str) -> bool {
    if token.len() < 2 {
        return false;
    }
    let bytes = token.as_bytes();
    (bytes[0] == b'/' || bytes[0] == b'-') && !token.starts_with("--")
}

fn is_option_token(token: &str) -> bool {
    token.starts_with("--") || is_short_option(token)
}

fn take_value<'a>(
    inline_val: Option<&'a str>,
    tokens: &'a [String],
    idx: usize,
) -> (Option<String>, usize) {
    if let Some(v) = inline_val {
        return (Some(v.to_string()), idx + 1);
    }
    if let Some(next) = tokens.get(idx + 1)
        && !is_option_token(next)
    {
        return (Some(next.clone()), idx + 2);
    }
    (None, idx + 1)
}

fn take_multi_values(tokens: &[String], idx: usize) -> (Vec<String>, usize) {
    let mut values = Vec::new();
    let mut j = idx + 1;
    while j < tokens.len() && !is_option_token(&tokens[j]) {
        values.push(tokens[j].clone());
        j += 1;
    }
    (values, j)
}

fn parse_long_option(
    body: &str,
    tokens: &[String],
    idx: usize,
    opts: &mut StartupOptions,
) -> usize {
    let (name, inline_val) = match body.split_once('=') {
        Some((n, v)) => (n, Some(v)),
        None => (body, None),
    };

    match name {
        "option" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                apply_option_flags(&v, &mut opts.options);
            }
            next
        }
        "fmo-name" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.fmo_name = Some(v);
            }
            next
        }
        "random" => {
            opts.random_ghost = true;
            idx + 1
        }
        "boot-background" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            let enabled = match val.as_deref().map(str::to_ascii_lowercase).as_deref() {
                Some("off") | Some("0") | Some("false") => false,
                _ => true,
            };
            opts.boot_background = Some(enabled);
            next
        }
        "ghost" => {
            if let Some(v) = inline_val {
                opts.ghosts.push(v.to_string());
                idx + 1
            } else {
                let (vals, next) = take_multi_values(tokens, idx);
                opts.ghosts.extend(vals);
                next
            }
        }
        "help" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            opts.help = Some(HelpRequest { file: val });
            next
        }
        "ukagaka-link" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.ukagaka_links.push(v);
            }
            next
        }
        "install" => {
            if let Some(v) = inline_val {
                opts.install_nars.push(v.to_string());
                idx + 1
            } else {
                let (vals, next) = take_multi_values(tokens, idx);
                opts.install_nars.extend(vals);
                next
            }
        }
        "ssf" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.ssf_files.push(v);
            }
            next
        }
        "windowmode" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            let mode = match val.as_deref().map(str::to_ascii_lowercase).as_deref() {
                Some("shared") => WindowModeOption::Shared,
                Some("perghost") => WindowModeOption::PerGhost,
                _ => WindowModeOption::Default,
            };
            opts.window_mode = Some(mode);
            next
        }
        "sstp-listen" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            let targets = val
                .as_deref()
                .map(parse_sstp_listen)
                .unwrap_or_else(|| vec![SstpListenTarget::None]);
            opts.sstp_listen = Some(targets);
            next
        }
        "guifont" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.gui_font = Some(v);
            }
            next
        }
        "time-shift" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.time_shift = Some(parse_time_shift(&v));
            }
            next
        }
        "allow-timemachine-control" => {
            opts.allow_timemachine_control = true;
            idx + 1
        }
        "offline-dump" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.offline_dump.ghost_dir = Some(PathBuf::from(v));
            }
            next
        }
        "dump-shell" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.offline_dump.shell = Some(v);
            }
            next
        }
        "dump-scope" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val
                && let Ok(scope) = v.trim().parse::<u32>()
            {
                opts.offline_dump.scope = scope;
            }
            next
        }
        "dump-surface-list" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.offline_dump.surface_list = Some(v);
            }
            next
        }
        "dump-output-dir" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.offline_dump.output_dir = Some(PathBuf::from(v));
            }
            next
        }
        "dump-output-prefix" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.offline_dump.output_prefix = v;
            }
            next
        }
        "dump-error-log" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.offline_dump.error_log = Some(PathBuf::from(v));
            }
            next
        }
        "dump-surface-option" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.offline_dump.surface_options = parse_dump_surface_options(&v);
            }
            next
        }
        "dump-bind" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.offline_dump.bind_entries = parse_dump_bind(&v);
            }
            next
        }
        "dump-animation" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.offline_dump.animation_id = Some(v);
            }
            next
        }
        "offline-tool" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.offline_tool.kind = Some(parse_offline_tool_kind(&v));
            }
            next
        }
        "target-dir" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.offline_tool.target_dir = Some(PathBuf::from(v));
            }
            next
        }
        "output" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.offline_tool.output = Some(PathBuf::from(v));
            }
            next
        }
        "password" => {
            let (val, next) = take_value(inline_val, tokens, idx);
            if let Some(v) = val {
                opts.offline_tool.password = Some(v);
            }
            next
        }
        _ => idx + 1,
    }
}

fn parse_short_option(
    token: &str,
    tokens: &[String],
    idx: usize,
    opts: &mut StartupOptions,
) -> usize {
    let key = token[1..].to_ascii_lowercase();
    match key.as_str() {
        "o" => {
            let (val, next) = take_value(None, tokens, idx);
            if let Some(v) = val {
                apply_option_flags(&v, &mut opts.options);
            }
            next
        }
        "f" => {
            let (val, next) = take_value(None, tokens, idx);
            if let Some(v) = val {
                opts.fmo_name = Some(v);
            }
            next
        }
        "r" => {
            opts.random_ghost = true;
            idx + 1
        }
        "g" => {
            let (vals, next) = take_multi_values(tokens, idx);
            opts.ghosts.extend(vals);
            next
        }
        "?" => {
            let (val, next) = take_value(None, tokens, idx);
            opts.help = Some(HelpRequest { file: val });
            next
        }
        "m" => {
            let (val, next) = take_value(None, tokens, idx);
            if let Some(v) = val {
                opts.ukagaka_links.push(v);
            }
            next
        }
        "i" => {
            let (vals, next) = take_multi_values(tokens, idx);
            opts.install_nars.extend(vals);
            next
        }
        "s" => {
            let (val, next) = take_value(None, tokens, idx);
            if let Some(v) = val {
                opts.ssf_files.push(v);
            }
            next
        }
        _ => idx + 1,
    }
}

fn apply_option_flags(raw: &str, flags: &mut BootOptionFlags) {
    for part in raw.split(',') {
        match part.trim().to_ascii_lowercase().as_str() {
            "nobootcheck" => flags.nobootcheck = true,
            "layered" => flags.layered = true,
            "region" => flags.region = true,
            "bootunlock" => flags.bootunlock = true,
            "standalone" => flags.standalone = true,
            "kiosk" => {
                flags.kiosk = true;
                flags.bootunlock = true;
                flags.standalone = true;
            }
            "readonly" => {
                flags.readonly = true;
                flags.bootunlock = true;
                flags.standalone = true;
            }
            "dontloadmodule" => flags.dontloadmodule = true,
            "dpiaware" => flags.dpiaware = true,
            "callghost" => flags.callghost = true,
            "deletesource" => flags.deletesource = true,
            _ => {}
        }
    }
}

fn parse_sstp_listen(raw: &str) -> Vec<SstpListenTarget> {
    raw.split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|entry| {
            if entry.eq_ignore_ascii_case("none") {
                return SstpListenTarget::None;
            }
            if let Ok(port) = entry.parse::<u16>() {
                return SstpListenTarget::LoopbackPort(port);
            }
            if let Some(port_str) = entry.strip_prefix("localhost:")
                && let Ok(port) = port_str.parse::<u16>()
            {
                return SstpListenTarget::LoopbackPort(port);
            }
            if let Some(rest) = entry.strip_prefix('[')
                && let Some((ip_str, port_str)) = rest.split_once("]:")
                && let (Ok(ip), Ok(port)) = (ip_str.parse::<Ipv6Addr>(), port_str.parse::<u16>())
            {
                return SstpListenTarget::Ipv6Port(ip, port);
            }
            if let Some((ip_str, port_str)) = entry.split_once(':')
                && let (Ok(ip), Ok(port)) = (ip_str.parse::<Ipv4Addr>(), port_str.parse::<u16>())
            {
                return SstpListenTarget::Ipv4Port(ip, port);
            }
            SstpListenTarget::Invalid(entry.to_string())
        })
        .collect()
}

fn parse_time_shift(raw: &str) -> TimeShiftSpec {
    let s = raw.trim();
    if s == "0" {
        return TimeShiftSpec::OffsetSeconds(0);
    }
    if (s.starts_with('+') || s.starts_with('-'))
        && let Ok(secs) = s.parse::<i64>()
    {
        return TimeShiftSpec::OffsetSeconds(secs);
    }
    if s.contains('T') || (s.len() >= 10 && s.as_bytes()[4] == b'-') {
        return TimeShiftSpec::Iso8601(s.to_string());
    }
    TimeShiftSpec::Invalid(s.to_string())
}

fn parse_dump_surface_options(raw: &str) -> DumpSurfaceOptions {
    let mut out = DumpSurfaceOptions::default();
    for part in raw.split(',') {
        match part.trim().to_ascii_lowercase().as_str() {
            "backlog" => out.backlog = true,
            "collision" => out.collision = true,
            _ => {}
        }
    }
    out
}

fn parse_dump_bind(raw: &str) -> Vec<DumpBindEntry> {
    raw.split(';')
        .filter(|s| !s.is_empty())
        .filter_map(|entry| {
            let mut parts = entry.splitn(3, ',');
            let category = parts.next()?.to_string();
            let part = parts.next().unwrap_or("").to_string();
            let enabled = match parts
                .next()
                .map(|v| v.trim().to_ascii_lowercase())
                .as_deref()
            {
                Some("0") | Some("false") => false,
                _ => true,
            };
            Some(DumpBindEntry {
                category,
                part,
                enabled,
            })
        })
        .collect()
}

fn parse_offline_tool_kind(raw: &str) -> OfflineToolKind {
    match raw.trim().to_ascii_lowercase().as_str() {
        "nar" => OfflineToolKind::Nar,
        "updatedata" => OfflineToolKind::UpdateData,
        "archive" => OfflineToolKind::Archive,
        other => OfflineToolKind::Unknown(other.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_option_flags_and_short_aliases() {
        let opts = parse_args(["/o", "kiosk,readonly,callghost"]);
        assert!(opts.options.kiosk);
        assert!(opts.options.readonly);
        assert!(opts.options.callghost);
        assert!(opts.options.is_bootunlock_effective());
        assert!(opts.options.is_standalone_effective());
    }

    #[test]
    fn parses_general_options_long_and_equals() {
        let opts = parse_args([
            "--fmo-name",
            "CustomFmo",
            "--boot-background=off",
            "--ghost",
            "Emily",
            "Nanai",
            "--sstp-listen=9900,[::1]:9901,192.168.0.5:9801,none",
            "--time-shift=+3600",
            "--allow-timemachine-control",
            "--windowmode",
            "perghost",
        ]);
        assert_eq!(opts.fmo_name.as_deref(), Some("CustomFmo"));
        assert_eq!(opts.boot_background, Some(false));
        assert_eq!(opts.ghosts, vec!["Emily", "Nanai"]);
        assert_eq!(opts.window_mode, Some(WindowModeOption::PerGhost));
        assert_eq!(opts.time_shift, Some(TimeShiftSpec::OffsetSeconds(3600)));
        assert!(opts.allow_timemachine_control);
        assert_eq!(
            opts.sstp_listen,
            Some(vec![
                SstpListenTarget::LoopbackPort(9900),
                SstpListenTarget::Ipv6Port(Ipv6Addr::LOCALHOST, 9901),
                SstpListenTarget::Ipv4Port(Ipv4Addr::new(192, 168, 0, 5), 9801),
                SstpListenTarget::None,
            ])
        );
    }

    #[test]
    fn parses_offline_dump_and_tool_options() {
        let dump = parse_args([
            "--offline-dump",
            "C:\\SSP\\ghost\\myGhost",
            "--dump-shell",
            "master",
            "--dump-scope",
            "1",
            "--dump-surface-list",
            "0,surface1",
            "--dump-output-dir",
            "C:\\dump",
            "--dump-output-prefix",
            "x_",
            "--dump-error-log",
            "C:\\dump\\err.csv",
            "--dump-surface-option",
            "backlog,collision",
            "--dump-bind",
            "頭,帽子;アクセサリ,__ALL__,0",
            "--dump-animation",
            "10",
        ]);
        assert_eq!(
            dump.offline_dump.ghost_dir,
            Some(PathBuf::from("C:\\SSP\\ghost\\myGhost"))
        );
        assert_eq!(dump.offline_dump.shell.as_deref(), Some("master"));
        assert_eq!(dump.offline_dump.scope, 1);
        assert_eq!(dump.offline_dump.output_prefix, "x_");
        assert!(dump.offline_dump.surface_options.backlog);
        assert!(dump.offline_dump.surface_options.collision);
        assert_eq!(dump.offline_dump.bind_entries.len(), 2);
        assert!(!dump.offline_dump.bind_entries[1].enabled);
        assert_eq!(dump.offline_dump.animation_id.as_deref(), Some("10"));

        let tool = parse_args([
            "--offline-tool",
            "NAR",
            "--target-dir",
            "C:\\src",
            "--output",
            "C:\\out\\test.nar",
            "--password",
            "secret",
        ]);
        assert_eq!(tool.offline_tool.kind, Some(OfflineToolKind::Nar));
        assert_eq!(tool.offline_tool.password.as_deref(), Some("secret"));
    }
}
