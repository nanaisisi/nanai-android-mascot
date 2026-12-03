//! Startup option types for `nam` (`docs/ukadoc-ssp/functions/option.md` compatible).

use std::net::{Ipv4Addr, Ipv6Addr};
use std::path::PathBuf;

/// Boolean flags set via `--option` (`/o`).
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct BootOptionFlags {
    pub nobootcheck: bool,
    pub layered: bool,
    pub region: bool,
    pub bootunlock: bool,
    pub standalone: bool,
    pub kiosk: bool,
    pub readonly: bool,
    pub dontloadmodule: bool,
    pub dpiaware: bool,
    pub callghost: bool,
    pub deletesource: bool,
}

impl BootOptionFlags {
    /// Returns true if another running `nam` instance should not be delegated to.
    pub fn is_standalone_effective(&self) -> bool {
        self.standalone || self.kiosk || self.readonly
    }

    /// Returns true if duplicate instance check should be skipped.
    pub fn is_bootunlock_effective(&self) -> bool {
        self.bootunlock || self.kiosk || self.readonly
    }

    /// Returns true if persistent writes to user settings/files must be suppressed.
    pub fn is_readonly_effective(&self) -> bool {
        self.readonly || self.kiosk
    }
}

/// Window mode specified by `--windowmode`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WindowModeOption {
    Default,
    Shared,
    PerGhost,
}

/// A single parsed `--sstp-listen` target.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SstpListenTarget {
    None,
    LoopbackPort(u16),
    Ipv4Port(Ipv4Addr, u16),
    Ipv6Port(Ipv6Addr, u16),
    Invalid(String),
}

/// Parsed `--time-shift` value.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TimeShiftSpec {
    /// Offset in seconds relative to system clock.
    OffsetSeconds(i64),
    /// Target timestamp string (ISO8601) to compute offset against at startup.
    Iso8601(String),
    /// Unparseable value (ignored at runtime, logged as error).
    Invalid(String),
}

/// Sub-options for `--dump-surface-option`.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct DumpSurfaceOptions {
    pub backlog: bool,
    pub collision: bool,
}

/// A single `--dump-bind` entry: `category,part,enabled`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DumpBindEntry {
    pub category: String,
    pub part: String,
    pub enabled: bool,
}

/// Options for `--offline-dump`.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct OfflineDumpOptions {
    pub ghost_dir: Option<PathBuf>,
    pub shell: Option<String>,
    pub scope: u32,
    pub surface_list: Option<String>,
    pub output_dir: Option<PathBuf>,
    pub output_prefix: String,
    pub error_log: Option<PathBuf>,
    pub surface_options: DumpSurfaceOptions,
    pub bind_entries: Vec<DumpBindEntry>,
    pub animation_id: Option<String>,
}

/// Tool kind for `--offline-tool`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OfflineToolKind {
    Nar,
    UpdateData,
    Archive,
    Unknown(String),
}

/// Options for `--offline-tool`.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct OfflineToolOptions {
    pub kind: Option<OfflineToolKind>,
    pub target_dir: Option<PathBuf>,
    pub output: Option<PathBuf>,
    pub password: Option<String>,
}

/// Help page request from `--help` (`/?`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HelpRequest {
    pub file: Option<String>,
}

/// Complete parsed startup options for `nam`.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct StartupOptions {
    pub options: BootOptionFlags,
    pub fmo_name: Option<String>,
    pub random_ghost: bool,
    pub boot_background: Option<bool>,
    pub ghosts: Vec<String>,
    pub help: Option<HelpRequest>,
    pub version: bool,
    pub check_update: bool,
    pub update: bool,
    pub ukagaka_links: Vec<String>,
    pub install_nars: Vec<String>,
    pub ssf_files: Vec<String>,
    pub window_mode: Option<WindowModeOption>,
    pub sstp_listen: Option<Vec<SstpListenTarget>>,
    pub gui_font: Option<String>,
    pub time_shift: Option<TimeShiftSpec>,
    pub allow_timemachine_control: bool,
    pub offline_dump: OfflineDumpOptions,
    pub offline_tool: OfflineToolOptions,
}

impl StartupOptions {
    /// Release one-shot startup action inputs after initial boot setup completes,
    /// while keeping runtime-persistent settings (`readonly`, `kiosk`, `fmo_name`, etc.).
    pub fn clear_oneshot_actions(&mut self) {
        self.random_ghost = false;
        self.ghosts.clear();
        self.help = None;
        self.version = false;
        self.check_update = false;
        self.update = false;
        self.ukagaka_links.clear();
        self.install_nars.clear();
        self.ssf_files.clear();
    }
}
