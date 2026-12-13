#[cfg_attr(not(debug_assertions), allow(unused_imports))]
#[allow(unused_imports)]
use tauri::Manager;

macro_rules! println {
    ($($arg:tt)*) => {
        $crate::common::log_print($crate::common::LogLevel::Info, format_args!($($arg)*));
    };
}

macro_rules! eprintln {
    ($($arg:tt)*) => {
        $crate::common::log_print($crate::common::LogLevel::Warn, format_args!($($arg)*));
    };
}

mod bindings;
mod commands;
mod common;
mod events;
mod fmo;
mod ghost;
mod invoke;
mod jumplist;
mod setup;
pub(crate) use setup::cli;
mod shiori;
mod sstp;
mod tray;
pub mod ui_adapter;

pub use common::paths::{
    clean_verbatim_path, normalize_path, resolve_asset_path, resolve_ghost_directory,
};

use common::*;

#[allow(non_camel_case_types)]
pub trait NamEngineInterface {
    fn run(&self);
}

pub struct NanaiAndroidMascotUiApp;

impl NamEngineInterface for NanaiAndroidMascotUiApp {
    fn run(&self) {
        run();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    common::initialize_logging_from_args();

    let startup_opts = cli::parse_env_args();
    cli::apply_dpiaware_if_requested(&startup_opts);
    if let Some(exit_code) = cli::handle_pre_gui_cli(&startup_opts) {
        std::process::exit(exit_code);
    }

    bindings::export_typescript_bindings();

    let boot_unlock = startup_opts.options.is_bootunlock_effective()
        || startup_opts.options.is_standalone_effective();
    let app_state = AppState::new();
    cli::apply_startup_options_to_state(&startup_opts, &app_state);

    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default()
        .plugin(common::logging::build_tauri_log_plugin())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_persisted_scope::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_websocket::init())
        .plugin(tauri_plugin_android_overlay::init())
        .manage(app_state)
        .setup(|app| setup::setup_app(app));

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        builder = builder
            .plugin(tauri_plugin_cli::init())
            .plugin(tauri_plugin_autostart::init(
                tauri_plugin_autostart::MacosLauncher::LaunchAgent,
                None,
            ));
        if !boot_unlock {
            builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
                for arg in args.iter().skip(1) {
                    if commands::web::is_ukagaka_uri(arg) {
                        let _ = commands::web::process_ukagaka_uri(app, arg);
                    } else if let Some(nar_path) = commands::web::extract_local_nar_path(arg) {
                        let app_handle = app.clone();
                        tauri::async_runtime::spawn(async move {
                            let _ = commands::install::install_ghost_archive(
                                nar_path, None, None, app_handle,
                            )
                            .await;
                        });
                    }
                }
                if let Some(win) = app.get_webview_window("subchar_window_0") {
                    let _ = win.set_focus();
                }
            }));
        }
    }

    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .on_menu_event(move |app_handle, event| {
            events::handle_menu_event(app_handle, event);
        });

    let app = builder
        .on_window_event(|window, event| {
            events::handle_window_event(window, event);
        })
        .invoke_handler(invoke::get_invoke_handler())
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        events::handle_run_event(app_handle, &event);
    });
}
