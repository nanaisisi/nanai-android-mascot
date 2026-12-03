//! Generalized help resolver for `nam`.
//!
//! - No topic (`nam --help`, `nam -h`, `nam /?`): prints `clap` CLI usage.
//! - Topic/path/URL (`nam --help <target>`, `nam /? <target>`):
//!   1. Built-in `nam` CLI topics (`option`, `offline-dump`, `offline-tool`, `sstp`, `timemachine`)
//!   2. Local documentation files (`docs/doc/`, `docs/ukadoc-ssp/`, or direct file path)
//!   3. Explicit `http://` / `https://` URL
//!   4. Configurable web base URL via `NAM_HELP_BASE_URL` (default: ukadoc-ssp)

use std::path::{Path, PathBuf};

use clap::CommandFactory;

use super::parser::CliArgs;
use super::types::HelpRequest;

const DEFAULT_HELP_BASE_URL: &str = "https://ukatech.shillest.net/ukadoc-ssp/";

/// Execute help output/navigation for `--help` / `-h` / `/?`.
pub fn handle_help_request(req: &HelpRequest) -> i32 {
    let target = req.file.as_deref().map(str::trim).unwrap_or("");
    if target.is_empty() {
        let mut cmd = CliArgs::command();
        let _ = cmd.print_long_help();
        std::println!();
        return 0;
    }

    if let Some(topic_text) = resolve_builtin_topic(target) {
        std::println!("{topic_text}");
        return 0;
    }

    if target.starts_with("http://") || target.starts_with("https://") {
        open_in_browser(target);
        return 0;
    }

    if let Some(local_path) = resolve_local_doc_path(target) {
        std::println!("Help document: {}", local_path.display());
        if let Ok(content) = std::fs::read_to_string(&local_path) {
            for line in content.lines().take(40) {
                std::println!("{line}");
            }
        }
        return 0;
    }

    let base = std::env::var("NAM_HELP_BASE_URL")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| DEFAULT_HELP_BASE_URL.to_string());
    let base_trimmed = base.trim_end_matches('/');
    let rel = target.trim_start_matches('/');
    let url = format!("{base_trimmed}/{rel}");
    open_in_browser(&url);
    0
}

fn resolve_builtin_topic(topic: &str) -> Option<&'static str> {
    match topic.to_ascii_lowercase().as_str() {
        "option" | "--option" | "options" => Some(
            "nam --option <FLAGS>\n\n\
             Flags (comma-separated):\n  \
             nobootcheck     Skip abnormal-exit check\n  \
             layered         Enable layered translucent window\n  \
             region          Disable layered window (region mode)\n  \
             bootunlock      Skip duplicate-instance check\n  \
             standalone      Do not delegate to existing nam instance\n  \
             kiosk           KIOSK mode (bootunlock,standalone, no input/tray/save)\n  \
             readonly        Read-only mode (bootunlock,standalone, no persistent writes)\n  \
             dontloadmodule  Skip loading SHIORI/MAKOTO/PLUGIN/HEADLINE/CALENDAR\n  \
             dpiaware        Enable Per-Monitor V2 DPI awareness\n  \
             callghost       Launch installed ghost after --install\n  \
             deletesource    Delete source NAR after successful --install",
        ),
        "offline-dump" | "--offline-dump" | "dump" => Some(
            "nam --offline-dump <GHOST_DIR> [OPTIONS]\n\n\
             Options:\n  \
             --dump-shell <NAME>              Target shell folder or name\n  \
             --dump-scope <ID>                Scope ID (default: 0)\n  \
             --dump-surface-list <LIST>       Comma-separated surface IDs or ranges\n  \
             --dump-output-dir <DIR>          Output directory (default: cwd)\n  \
             --dump-output-prefix <PREFIX>    Filename prefix (default: surface)\n  \
             --dump-error-log <CSV_PATH>      Write BOM UTF-8 CSV log; exit 0..3\n  \
             --dump-surface-option <OPTS>     backlog, collision (comma-separated)\n  \
             --dump-bind <SPEC>               category,part,0|1;...\n  \
             --dump-animation <ID>            Render animation frames (_0000.._9999)",
        ),
        "offline-tool" | "--offline-tool" | "tool" => Some(
            "nam --offline-tool <nar|updatedata|archive> --target-dir <DIR> --output <FILE> [--password <PASS>]\n\n\
             Exit codes:\n  \
             0  Success\n  \
             1  Invalid arguments\n  \
             2  Creation failed",
        ),
        "sstp" | "--sstp-listen" => Some(
            "nam --sstp-listen <TARGETS>\n\n\
             Comma-separated listen targets:\n  \
             <port>              Loopback IPv4/IPv6 (e.g. 9801)\n  \
             localhost:<port>    Same as <port>\n  \
             <ipv4>:<port>       Specific IPv4 (e.g. 192.168.0.5:9801)\n  \
             [<ipv6>]:<port>     Specific IPv6 (e.g. [::1]:9801)\n  \
             none                Disable SSTP listening",
        ),
        "timemachine" | "time-shift" | "--time-shift" => Some(
            "nam --time-shift=<VALUE> [--allow-timemachine-control]\n\n\
             Values:\n  \
             +<sec> / -<sec>     Relative offset in seconds\n  \
             0                   Reset offset to 0\n  \
             <ISO8601>           Target datetime (e.g. 2026-12-31T23:59:50)",
        ),
        _ => None,
    }
}

fn resolve_local_doc_path(target: &str) -> Option<PathBuf> {
    let candidate = Path::new(target);
    if candidate.is_file() {
        return Some(candidate.to_path_buf());
    }

    let mut search_roots = Vec::new();
    if let Ok(cwd) = std::env::current_dir() {
        search_roots.push(cwd.join("docs").join("doc"));
        search_roots.push(cwd.join("docs").join("ukadoc-ssp"));
        search_roots.push(cwd);
    }
    if let Ok(exe) = std::env::current_exe()
        && let Some(exe_dir) = exe.parent()
    {
        search_roots.push(exe_dir.join("docs"));
        search_roots.push(exe_dir.to_path_buf());
    }

    let rel = target.trim_start_matches(['/', '\\']);
    for root in search_roots {
        let p = root.join(rel);
        if p.is_file() {
            return Some(p);
        }
        if !rel.ends_with(".md") {
            let with_md = root.join(format!("{rel}.md"));
            if with_md.is_file() {
                return Some(with_md);
            }
        }
    }
    None
}

fn open_in_browser(url: &str) {
    if std::env::var("NAM_HELP_NO_BROWSER").is_ok_and(|v| v == "1") {
        std::println!("Help URL: {url}");
        return;
    }
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("cmd")
            .args(["/C", "start", "", url])
            .spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open").arg(url).spawn();
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let _ = std::process::Command::new("xdg-open").arg(url).spawn();
    }
}
