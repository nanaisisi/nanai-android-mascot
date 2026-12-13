//! Pre-GUI and post-setup runtime handlers for `nam` startup options.

use std::path::PathBuf;

use tauri::Manager;

use super::types::{StartupOptions, TimeShiftSpec, WindowModeOption};
use crate::common::state::AppState;

/// Run pre-GUI CLI modes (`--offline-tool`, `--offline-dump`, `--help`, `--version`, Scoop update).
/// Returns `Some(exit_code)` when the process should exit immediately without starting Tauri GUI.
pub fn handle_pre_gui_cli(opts: &StartupOptions) -> Option<i32> {
    let is_scoop_update = (opts.check_update || opts.update) && is_scoop_managed_install();
    let will_exit = opts.offline_tool.kind.is_some()
        || opts.offline_dump.ghost_dir.is_some()
        || opts.help.is_some()
        || opts.version
        || is_scoop_update;
    if will_exit {
        attach_parent_console_if_windows();
    }

    if is_scoop_update {
        std::println!(
            "Nanai Android Mascot is managed by Scoop. Run `scoop update nanai-android-mascot` to update."
        );
        return Some(0);
    }

    if opts.version {
        std::println!("nam {}", env!("CARGO_PKG_VERSION"));
        return Some(0);
    }
    if opts.offline_tool.kind.is_some() {
        return Some(super::offline_tool::run_offline_tool(&opts.offline_tool));
    }
    if opts.offline_dump.ghost_dir.is_some() {
        return Some(super::offline_dump::run_offline_dump(&opts.offline_dump));
    }
    if let Some(ref help) = opts.help {
        return Some(super::help::handle_help_request(help));
    }
    None
}

fn is_scoop_managed_install() -> bool {
    crate::commands::update::app_updater::is_scoop_managed_install()
}

/// Handle `--check-update` / `--update` after Tauri `AppHandle` is initialized.
pub fn handle_post_setup_cli_update(app_handle: tauri::AppHandle, opts: &StartupOptions) {
    attach_parent_console_if_windows();
    let do_install = opts.update;

    if is_scoop_managed_install() {
        std::println!(
            "Scoop-managed installation detected. Run 'scoop update' followed by 'scoop update nanai-android-mascot'."
        );
        app_handle.exit(0);
        return;
    }

    tauri::async_runtime::spawn(async move {
        let exit_code = if do_install {
            match crate::commands::update::app_updater::download_and_install_app_update(
                app_handle.clone(),
            )
            .await
            {
                Ok(true) => {
                    std::println!("Update downloaded and installed.");
                    0
                }
                Ok(false) => {
                    std::println!("Already up to date.");
                    0
                }
                Err(e) => {
                    std::eprintln!("Update failed: {e}");
                    1
                }
            }
        } else {
            match crate::commands::update::app_updater::check_app_update(app_handle.clone()).await {
                Ok(info) if info.available => {
                    std::println!(
                        "Update available: {} -> {}",
                        info.current_version,
                        info.version.as_deref().unwrap_or("unknown")
                    );
                    0
                }
                Ok(info) => {
                    std::println!("Up to date ({}).", info.current_version);
                    0
                }
                Err(e) => {
                    std::eprintln!("Update check failed: {e}");
                    1
                }
            }
        };
        app_handle.exit(exit_code);
    });
}

#[cfg(target_os = "windows")]
fn attach_parent_console_if_windows() {
    unsafe extern "system" {
        fn AttachConsole(dwProcessId: u32) -> i32;
    }
    const ATTACH_PARENT_PROCESS: u32 = u32::MAX;
    unsafe {
        let _ = AttachConsole(ATTACH_PARENT_PROCESS);
    }
}

#[cfg(not(target_os = "windows"))]
fn attach_parent_console_if_windows() {}

/// Apply Per-Monitor V2 DPI awareness on Windows when `--option dpiaware` is passed.
#[cfg(target_os = "windows")]
pub fn apply_dpiaware_if_requested(opts: &StartupOptions) {
    if !opts.options.dpiaware {
        return;
    }
    unsafe extern "system" {
        fn SetProcessDpiAwarenessContext(value: isize) -> i32;
    }
    // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = -4
    unsafe {
        let _ = SetProcessDpiAwarenessContext(-4);
    }
}

#[cfg(not(target_os = "windows"))]
pub fn apply_dpiaware_if_requested(_opts: &StartupOptions) {}

/// Apply parsed startup options into `AppState` before window setup.
pub fn apply_startup_options_to_state(opts: &StartupOptions, state: &AppState) {
    *state.startup_options.lock() = opts.clone();

    if let Some(mode) = opts.window_mode {
        let mode_str = match mode {
            WindowModeOption::Default | WindowModeOption::Shared => "window_shared",
            WindowModeOption::PerGhost => "window_perghost",
        };
        *state.window_mode.lock() = mode_str.to_string();
    }

    if let Some(ref ts) = opts.time_shift {
        match ts {
            TimeShiftSpec::OffsetSeconds(secs) => {
                *state.time_shift_seconds.lock() = *secs;
            }
            TimeShiftSpec::Iso8601(raw) => {
                if let Some(offset) = compute_iso8601_offset_seconds(raw) {
                    *state.time_shift_seconds.lock() = offset;
                } else {
                    std::eprintln!("Invalid --time-shift ISO8601 timestamp: {raw}");
                }
            }
            TimeShiftSpec::Invalid(raw) => {
                std::eprintln!("Invalid --time-shift value ignored: {raw}");
            }
        }
    }

    // Register temporary parent directories for absolute `--ghost` paths.
    let mut temp_roots = Vec::new();
    for ghost_spec in &opts.ghosts {
        let p = PathBuf::from(ghost_spec);
        if p.is_absolute()
            && p.join("ghost")
                .join("master")
                .join("descript.txt")
                .is_file()
            && let Some(parent) = p.parent()
        {
            temp_roots.push(parent.to_string_lossy().to_string());
        }
    }
    if !temp_roots.is_empty() {
        *state.temporary_ghost_roots.lock() = temp_roots;
    }
}

fn compute_iso8601_offset_seconds(raw: &str) -> Option<i64> {
    if let Ok(ts) = raw.parse::<jiff::Timestamp>() {
        return Some(ts.as_second() - jiff::Timestamp::now().as_second());
    }
    if let Ok(dt) = raw.parse::<jiff::civil::DateTime>()
        && let Ok(ts) = jiff::ZonedDateTime::now().offset().to_timestamp(dt)
    {
        return Some(ts.as_second() - jiff::Timestamp::now().as_second());
    }
    None
}

/// Execute startup tasks that require Tauri `AppHandle` (`initial_install.nar`, `--install`, `--ghost`, `--random`).
pub async fn run_post_setup_startup_actions(app_handle: tauri::AppHandle, opts: StartupOptions) {
    let readonly = opts.options.is_readonly_effective();

    // 1. initial_install.nar alongside executable
    if !readonly
        && let Ok(exe_path) = std::env::current_exe()
        && let Some(exe_dir) = exe_path.parent()
    {
        let initial_nar = exe_dir.join("initial_install.nar");
        if initial_nar.is_file() {
            let path_str = initial_nar.to_string_lossy().to_string();
            if crate::commands::install::install_ghost_archive(
                path_str,
                None,
                None,
                app_handle.clone(),
            )
            .await
            .is_ok()
            {
                let _ = std::fs::remove_file(&initial_nar);
            }
        }
    }

    // 2. --install <NAR>...
    let mut last_installed_ghost: Option<String> = None;
    if !readonly {
        for nar in &opts.install_nars {
            if let Ok(info) = crate::commands::install::install_ghost_archive(
                nar.clone(),
                None,
                None,
                app_handle.clone(),
            )
            .await
            {
                last_installed_ghost = Some(info.name().to_string());
                if opts.options.deletesource {
                    let _ = std::fs::remove_file(nar);
                }
            }
        }
    }

    // 3. Determine initial ghost (--ghost / --option callghost / --random)
    let state = app_handle.state::<AppState>();
    if let Some(first_ghost) = opts.ghosts.first() {
        *state.current_ghost_name.lock() = Some(first_ghost.clone());
    } else if opts.options.callghost
        && let Some(installed) = last_installed_ghost
    {
        *state.current_ghost_name.lock() = Some(installed);
    } else if opts.random_ghost
        && let Ok(scan) = crate::ghost::scan::directory::scan_ghost_directory(
            state.clone(),
            "ghost".to_string(),
            app_handle.clone(),
        )
        .await
        && !scan.ghosts().is_empty()
    {
        let ghosts = scan.ghosts();
        let nanos = jiff::Timestamp::now().as_nanosecond().unsigned_abs() as usize;
        let idx = nanos % ghosts.len();
        *state.current_ghost_name.lock() = Some(ghosts[idx].name().to_string());
    }

    state.startup_options.lock().clear_oneshot_actions();
}
