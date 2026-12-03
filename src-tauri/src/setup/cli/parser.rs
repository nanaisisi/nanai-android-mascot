//! `clap`-based command-line parser for `nam` startup options.

use std::net::{Ipv4Addr, Ipv6Addr};
use std::path::PathBuf;

use clap::Parser;

use super::types::{
    BootOptionFlags, DumpBindEntry, DumpSurfaceOptions, HelpRequest, OfflineDumpOptions,
    OfflineToolKind, OfflineToolOptions, SstpListenTarget, StartupOptions, TimeShiftSpec,
    WindowModeOption,
};

/// `clap` CLI definition for `nam`.
#[derive(Debug, Parser)]
#[command(
    name = "nam",
    about = "Nanai Android Mascot (SSP-compatible desktop/mobile mascot)",
    version,
    disable_help_flag = true,
    disable_version_flag = true,
    ignore_errors = true
)]
pub struct CliArgs {
    /// Comma-separated boot options (nobootcheck, layered, region, bootunlock, standalone, kiosk, readonly, dontloadmodule, dpiaware, callghost, deletesource)
    #[arg(long = "option", short = 'o', value_name = "FLAGS")]
    pub option: Vec<String>,

    /// Override FMO name
    #[arg(long = "fmo-name", short = 'f', value_name = "NAME")]
    pub fmo_name: Option<String>,

    /// Launch a random ghost
    #[arg(long = "random", short = 'r')]
    pub random: bool,

    /// Place ghost behind other windows on startup (on/off)
    #[arg(
        long = "boot-background",
        value_name = "ON|OFF",
        num_args = 0..=1,
        default_missing_value = "on"
    )]
    pub boot_background: Option<String>,

    /// Ghost folder name, display name, UUID, or absolute path
    #[arg(long = "ghost", short = 'g', value_name = "GHOST", num_args = 1..)]
    pub ghost: Vec<String>,

    /// Show CLI help or open/print help for a topic, local doc, or URL
    #[arg(
        long = "help",
        short = 'h',
        value_name = "TOPIC",
        num_args = 0..=1,
        default_missing_value = ""
    )]
    pub help: Option<String>,

    /// Print version information and exit
    #[arg(long = "version", short = 'V')]
    pub version: bool,

    /// Check for application updates and exit
    #[arg(long = "check-update")]
    pub check_update: bool,

    /// Check and install application updates and exit
    #[arg(long = "update")]
    pub update: bool,

    /// Execute x-ukagaka-link: URL
    #[arg(long = "ukagaka-link", short = 'm', value_name = "URL")]
    pub ukagaka_link: Vec<String>,

    /// Install NAR archive(s)
    #[arg(long = "install", short = 'i', value_name = "NAR", num_args = 1..)]
    pub install: Vec<String>,

    /// Execute SSF file
    #[arg(long = "ssf", short = 's', value_name = "SSF")]
    pub ssf: Vec<String>,

    /// Launch in window mode (shared / perghost)
    #[arg(
        long = "windowmode",
        value_name = "MODE",
        num_args = 0..=1,
        default_missing_value = "default"
    )]
    pub windowmode: Option<String>,

    /// Temporary SSTP listen targets (comma-separated)
    #[arg(long = "sstp-listen", value_name = "TARGETS")]
    pub sstp_listen: Option<String>,

    /// Override GUI font name
    #[arg(long = "guifont", value_name = "FONT")]
    pub guifont: Option<String>,

    /// Temporary virtual time offset (+sec, -sec, 0, or ISO8601)
    #[arg(long = "time-shift", value_name = "VALUE", allow_hyphen_values = true)]
    pub time_shift: Option<String>,

    /// Allow runtime timemachine control via SakuraScript / SSTP
    #[arg(long = "allow-timemachine-control")]
    pub allow_timemachine_control: bool,

    /// Offline surface dump: target ghost directory
    #[arg(long = "offline-dump", value_name = "DIR")]
    pub offline_dump: Option<PathBuf>,

    /// Offline surface dump: shell folder or name
    #[arg(long = "dump-shell", value_name = "SHELL")]
    pub dump_shell: Option<String>,

    /// Offline surface dump: scope ID
    #[arg(long = "dump-scope", value_name = "ID", default_value_t = 0)]
    pub dump_scope: u32,

    /// Offline surface dump: comma-separated surface list or ranges
    #[arg(long = "dump-surface-list", value_name = "LIST")]
    pub dump_surface_list: Option<String>,

    /// Offline surface dump: output directory
    #[arg(long = "dump-output-dir", value_name = "DIR")]
    pub dump_output_dir: Option<PathBuf>,

    /// Offline surface dump: filename prefix
    #[arg(
        long = "dump-output-prefix",
        value_name = "PREFIX",
        default_value = "surface"
    )]
    pub dump_output_prefix: String,

    /// Offline surface dump: CSV error log path
    #[arg(long = "dump-error-log", value_name = "FILE")]
    pub dump_error_log: Option<PathBuf>,

    /// Offline surface dump: backlog,collision
    #[arg(long = "dump-surface-option", value_name = "OPTS")]
    pub dump_surface_option: Option<String>,

    /// Offline surface dump: bind specification (cat,part,on/off;...)
    #[arg(long = "dump-bind", value_name = "SPEC")]
    pub dump_bind: Option<String>,

    /// Offline surface dump: animation ID for frame sequence output
    #[arg(long = "dump-animation", value_name = "ID")]
    pub dump_animation: Option<String>,

    /// Offline tool mode: nar, updatedata, or archive
    #[arg(long = "offline-tool", value_name = "KIND")]
    pub offline_tool: Option<String>,

    /// Offline tool: target directory
    #[arg(long = "target-dir", value_name = "DIR")]
    pub target_dir: Option<PathBuf>,

    /// Offline tool: output file path
    #[arg(long = "output", value_name = "FILE")]
    pub output: Option<PathBuf>,

    /// Offline tool: archive encryption password
    #[arg(long = "password", value_name = "PASS")]
    pub password: Option<String>,

    /// Suppress log output
    #[arg(long = "quiet")]
    pub quiet: bool,

    /// Set log level (off, error, warn, info, debug, trace)
    #[arg(long = "log-level", value_name = "LEVEL")]
    pub log_level: Option<String>,

    /// Positional archive files (.nar) passed via file association or drag-and-drop
    #[arg(value_name = "FILES")]
    pub positional_files: Vec<String>,
}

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
    let mut normalized = Vec::with_capacity(16);
    normalized.push("nam".to_string());
    for raw in args {
        normalized.push(normalize_short_switch(raw.as_ref()));
    }

    let parsed = CliArgs::parse_from(normalized);
    convert_cli_args(parsed)
}

fn normalize_short_switch(token: &str) -> String {
    if token.starts_with("--") || token.len() != 2 {
        return token.to_string();
    }
    let bytes = token.as_bytes();
    if bytes[0] != b'/' && bytes[0] != b'-' {
        return token.to_string();
    }
    match (bytes[1] as char).to_ascii_lowercase() {
        'o' => "-o".to_string(),
        'f' => "-f".to_string(),
        'r' => "-r".to_string(),
        'g' => "-g".to_string(),
        '?' | 'h' => "-h".to_string(),
        'm' => "-m".to_string(),
        'i' => "-i".to_string(),
        's' => "-s".to_string(),
        _ => token.to_string(),
    }
}

fn convert_cli_args(cli: CliArgs) -> StartupOptions {
    let mut boot_flags = BootOptionFlags::default();
    for raw in &cli.option {
        apply_option_flags(raw, &mut boot_flags);
    }

    let boot_background = cli.boot_background.as_deref().map(|val| {
        !matches!(
            val.trim().to_ascii_lowercase().as_str(),
            "off" | "0" | "false"
        )
    });

    let window_mode =
        cli.windowmode
            .as_deref()
            .map(|val| match val.trim().to_ascii_lowercase().as_str() {
                "shared" => WindowModeOption::Shared,
                "perghost" => WindowModeOption::PerGhost,
                _ => WindowModeOption::Default,
            });

    let help = cli.help.map(|raw| {
        let trimmed = raw.trim().to_string();
        HelpRequest {
            file: if trimmed.is_empty() {
                None
            } else {
                Some(trimmed)
            },
        }
    });

    let mut install_nars = cli.install;
    let mut update = cli.update;
    for raw in cli.positional_files {
        if raw.eq_ignore_ascii_case("update") {
            update = true;
        } else if let Some(nar_path) = crate::commands::web::extract_local_nar_path(&raw) {
            install_nars.push(nar_path);
        }
    }

    StartupOptions {
        options: boot_flags,
        fmo_name: cli.fmo_name,
        random_ghost: cli.random,
        boot_background,
        ghosts: cli.ghost,
        help,
        version: cli.version,
        check_update: cli.check_update,
        update,
        ukagaka_links: cli.ukagaka_link,
        install_nars,
        ssf_files: cli.ssf,
        window_mode,
        sstp_listen: cli.sstp_listen.as_deref().map(parse_sstp_listen),
        gui_font: cli.guifont,
        time_shift: cli.time_shift.as_deref().map(parse_time_shift),
        allow_timemachine_control: cli.allow_timemachine_control,
        offline_dump: OfflineDumpOptions {
            ghost_dir: cli.offline_dump,
            shell: cli.dump_shell,
            scope: cli.dump_scope,
            surface_list: cli.dump_surface_list,
            output_dir: cli.dump_output_dir,
            output_prefix: cli.dump_output_prefix,
            error_log: cli.dump_error_log,
            surface_options: cli
                .dump_surface_option
                .as_deref()
                .map(parse_dump_surface_options)
                .unwrap_or_default(),
            bind_entries: cli
                .dump_bind
                .as_deref()
                .map(parse_dump_bind)
                .unwrap_or_default(),
            animation_id: cli.dump_animation,
        },
        offline_tool: OfflineToolOptions {
            kind: cli.offline_tool.as_deref().map(parse_offline_tool_kind),
            target_dir: cli.target_dir,
            output: cli.output,
            password: cli.password,
        },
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
    let targets: Vec<SstpListenTarget> = raw
        .split(',')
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
        .collect();
    if targets.is_empty() {
        vec![SstpListenTarget::None]
    } else {
        targets
    }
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
    fn parses_help_short_and_topic() {
        let bare = parse_args(["/?"]);
        assert_eq!(bare.help, Some(HelpRequest { file: None }));

        let topic = parse_args(["--help", "offline-tool"]);
        assert_eq!(
            topic.help,
            Some(HelpRequest {
                file: Some("offline-tool".to_string())
            })
        );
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

    #[test]
    fn test_parse_positional_nar_args() {
        let opts = parse_args([r"C:\downloads\sample.nar", r"C:\downloads\ignore.txt"]);
        assert_eq!(opts.install_nars, vec![r"C:\downloads\sample.nar"]);
    }

    #[test]
    fn test_parse_update_cli_flags() {
        let check = parse_args(["--check-update"]);
        assert!(check.check_update);
        assert!(!check.update);

        let flag_update = parse_args(["--update"]);
        assert!(flag_update.update);
        assert!(!flag_update.check_update);

        let subcmd_update = parse_args(["update"]);
        assert!(subcmd_update.update);
    }
}
