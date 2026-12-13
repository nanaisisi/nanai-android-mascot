//! Tauri アプリケーション起動時初期化 (setup hook) 処理

pub mod cli;
#[cfg(desktop)]
pub(crate) mod mcp;

use crate::commands;
use crate::common::state::AppState;
use crate::jumplist;
use crate::shiori;
#[cfg(not(target_os = "android"))]
use crate::tray;
use tauri::Manager;

pub fn setup_app(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    std::println!(
        "🟢 Tauri .setup() 呼び出し開始！ OS: {}",
        std::env::consts::OS
    );

    crate::invoke::android_overlay_ipc::register_overlay_app_handle(app.handle().clone());
    {
        use tauri_plugin_deep_link::DeepLinkExt;

        let deep_link_handle = app.handle().clone();
        if let Ok(Some(urls)) = app.deep_link().get_current() {
            for url in urls {
                let _ = commands::web::process_ukagaka_uri(&deep_link_handle, url.as_str());
            }
        }
        let open_url_handle = app.handle().clone();
        app.deep_link().on_open_url(move |event| {
            for url in event.urls() {
                let _ = commands::web::process_ukagaka_uri(&open_url_handle, url.as_str());
            }
        });
        #[cfg(desktop)]
        {
            let _ = app.deep_link().register_all();
        }
    }
    let startup_opts = app.state::<AppState>().startup_options.lock().clone();
    if startup_opts.check_update || startup_opts.update {
        cli::handle_post_setup_cli_update(app.handle().clone(), &startup_opts);
        return Ok(());
    }

    crate::common::paths::ensure_default_assets_seeded(app.handle());
    if !startup_opts.options.is_bootunlock_effective() {
        shiori::fmo::acquire_base_ware_mutexes();
    }
    if !startup_opts.options.is_readonly_effective() {
        let _ = jumplist::setup_taskbar_jumplist(app);
    }

    #[cfg(not(target_os = "android"))]
    {
        std::println!("🟢 not(target_os = \"android\") ブロック突入");
        if !startup_opts.options.kiosk {
            let tray = tray::setup_tray(
                app,
                tray::TrayCallbacks {
                    on_toggle_minimize: Box::new(|app_handle, next_min| {
                        tauri::async_runtime::spawn(async move {
                            let _ = commands::window::hide_menu_window(app_handle.clone()).await;
                            let _ = commands::window::hide_submenu_window(app_handle.clone()).await;
                            if next_min {
                                if let Some(win0) =
                                    app_handle.get_webview_window("subchar_window_0")
                                {
                                    let _ = win0.hide();
                                }
                                if let Some(win1) =
                                    app_handle.get_webview_window("subchar_window_1")
                                {
                                    let _ = win1.hide();
                                }
                            } else {
                                let _ = commands::window::character_window::visibility::show_character_window(
                                app_handle.clone(),
                                commands::window::character_window::visibility::ShowCharacterWindowParams::new(
                                    0, None, None, None, None,
                                ),
                            )
                            .await;
                                let _ = commands::window::character_window::visibility::show_character_window(
                                app_handle.clone(),
                                commands::window::character_window::visibility::ShowCharacterWindowParams::new(
                                    1, None, None, None, None,
                                ),
                            )
                            .await;
                            }
                        });
                    }),
                    on_right_click: Box::new(|app_handle, x, y| {
                        tauri::async_runtime::spawn(async move {
                            let _ = commands::window::show_menu_window(
                                app_handle,
                                commands::window::menu_window::ShowMenuWindowParams::new(
                                    x,
                                    y,
                                    Some(0),
                                ),
                            )
                            .await;
                        });
                    }),
                },
            )?;
            let state = app.state::<AppState>();
            *state.tray_icon.lock() = Some(tray.clone());
            app.manage(tray);
            std::println!("🟢 システムトレイのセットアップが完了しました");
        }

        #[cfg(desktop)]
        commands::window::click_through::start_hit_test_monitor(app.handle().clone());

        #[cfg(desktop)]
        mcp::start_mcp_server(app.handle().clone());

        // バルーン・メニュー等の補助ウィンドウを先行キャッシュ（起動時のもたつき解消）およびキャラクターウィンドウの自動表示
        let app_handle_preload = app.handle().clone();
        let opts_for_startup = startup_opts.clone();
        tauri::async_runtime::block_on(async move {
            crate::cli::run_post_setup_startup_actions(
                app_handle_preload.clone(),
                opts_for_startup,
            )
            .await;
            let _ = commands::window::preload_auxiliary_windows(app_handle_preload.clone()).await;
            let _ = commands::window::character_window::visibility::show_character_window(
                app_handle_preload.clone(),
                commands::window::character_window::visibility::ShowCharacterWindowParams::new(
                    0, None, None, None, None,
                ),
            )
            .await;
            let _ = commands::window::character_window::visibility::show_character_window(
                app_handle_preload.clone(),
                commands::window::character_window::visibility::ShowCharacterWindowParams::new(
                    1, None, None, None, None,
                ),
            )
            .await;
        });
    }

    #[cfg(target_os = "android")]
    let _ = app;

    Ok(())
}
