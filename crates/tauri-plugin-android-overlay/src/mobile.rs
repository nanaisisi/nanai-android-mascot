use serde::de::DeserializeOwned;
use tauri::{
    AppHandle, Runtime,
    plugin::{PluginApi, PluginHandle},
};

use crate::error::Result;
use crate::models::*;

#[cfg(target_os = "android")]
const PLUGIN_IDENTIFIER: &str = "com.nanai_android_mascot.plugin.overlay";

pub fn init<R: Runtime, C: DeserializeOwned>(
    _app: &AppHandle<R>,
    api: PluginApi<R, C>,
) -> Result<AndroidOverlay<R>> {
    #[cfg(target_os = "android")]
    let handle = api.register_android_plugin(PLUGIN_IDENTIFIER, "AndroidOverlayPlugin")?;
    #[cfg(target_os = "ios")]
    let handle = api.register_ios_plugin(|| todo!("iOS plugin not supported"))?;
    Ok(AndroidOverlay(handle))
}

/// Access to the android-overlay APIs on mobile.
pub struct AndroidOverlay<R: Runtime>(PluginHandle<R>);

impl<R: Runtime> AndroidOverlay<R> {
    pub fn get_overlay_permission_state(&self) -> Result<bool> {
        let res: OverlayPermissionResponse =
            self.0.run_mobile_plugin("getOverlayPermissionState", ())?;
        Ok(res.granted)
    }

    pub fn request_overlay_permission(&self) -> Result<String> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("requestOverlayPermission", ())?;
        Ok("Androidオーバーレイ設定画面への誘導を行いました".to_string())
    }

    pub fn setup_foreground_service(&self, enabled: bool) -> Result<String> {
        self.0.run_mobile_plugin::<serde_json::Value>(
            "setupForegroundService",
            ForegroundServiceRequest { enabled },
        )?;
        Ok(format!("Android常駐サービスを切り替えました: {}", enabled))
    }

    pub fn set_overlay_transparency(&self, alpha: f64) -> Result<f64> {
        let clamped = alpha.clamp(0.0, 1.0);
        self.0.run_mobile_plugin::<serde_json::Value>(
            "setOverlayTransparency",
            TransparencyRequest {
                alpha: clamped as f32,
            },
        )?;
        Ok(clamped)
    }

    pub fn set_click_through(&self, enabled: bool) -> Result<bool> {
        self.0.run_mobile_plugin::<serde_json::Value>(
            "setClickThrough",
            ClickThroughRequest { enabled },
        )?;
        Ok(enabled)
    }

    pub fn resize_overlay_window(&self, width: u32, height: u32) -> Result<(u32, u32)> {
        if width == 0 || height == 0 {
            return Err(crate::error::Error::Message(
                "width/height must be positive".to_string(),
            ));
        }
        self.0.run_mobile_plugin::<serde_json::Value>(
            "resizeOverlayWindow",
            ResizeOverlayRequest {
                width: width as i32,
                height: height as i32,
            },
        )?;
        Ok((width, height))
    }

    pub fn show_menu(&self, x: f64, y: f64, scope: i32) -> Result<()> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("showMenu", ShowMenuRequest { x, y, scope })?;
        Ok(())
    }

    pub fn hide_menu(&self) -> Result<()> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("hideMenu", ())?;
        Ok(())
    }

    pub fn resize_menu(&self, width: f64, height: f64) -> Result<()> {
        self.0.run_mobile_plugin::<serde_json::Value>(
            "resizeMenu",
            ResizePopupRequest { width, height },
        )?;
        Ok(())
    }

    pub fn show_submenu(
        &self,
        menu_type: &str,
        x: f64,
        y: f64,
        width: f64,
        height: f64,
    ) -> Result<()> {
        self.0.run_mobile_plugin::<serde_json::Value>(
            "showSubmenu",
            ShowSubmenuRequest {
                menu_type: menu_type.to_string(),
                x,
                y,
                width,
                height,
            },
        )?;
        Ok(())
    }

    pub fn hide_submenu(&self) -> Result<()> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("hideSubmenu", ())?;
        Ok(())
    }

    pub fn resize_submenu(&self, width: f64, height: f64) -> Result<()> {
        self.0.run_mobile_plugin::<serde_json::Value>(
            "resizeSubmenu",
            ResizePopupRequest { width, height },
        )?;
        Ok(())
    }

    pub fn hide_overlay(&self) -> Result<()> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("hideOverlay", ())?;
        Ok(())
    }

    pub fn stop_and_exit(&self) -> Result<()> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("stopAndExit", ())?;
        Ok(())
    }

    pub fn show_balloon(
        &self,
        scope_id: i32,
        payload_json: &str,
        width: f64,
        height: f64,
    ) -> Result<()> {
        self.0.run_mobile_plugin::<serde_json::Value>(
            "showBalloon",
            ShowBalloonRequest {
                scope_id,
                payload_json: payload_json.to_string(),
                width,
                height,
            },
        )?;
        Ok(())
    }

    pub fn hide_balloon(&self, scope_id: i32) -> Result<()> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("hideBalloon", ScopeRequest { scope_id })?;
        Ok(())
    }

    pub fn resize_balloon(&self, scope_id: i32, width: f64, height: f64) -> Result<()> {
        self.0.run_mobile_plugin::<serde_json::Value>(
            "resizeBalloon",
            ScopeSizeRequest {
                scope_id,
                width,
                height,
            },
        )?;
        Ok(())
    }

    pub fn show_subchar(&self, scope_id: i32, width: f64, height: f64) -> Result<()> {
        self.0.run_mobile_plugin::<serde_json::Value>(
            "showSubchar",
            ScopeSizeRequest {
                scope_id,
                width,
                height,
            },
        )?;
        Ok(())
    }

    pub fn hide_subchar(&self, scope_id: i32) -> Result<()> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("hideSubchar", ScopeRequest { scope_id })?;
        Ok(())
    }

    pub fn dispatch_overlay_event(&self, event_name: &str, payload_json: &str) -> Result<()> {
        self.0.run_mobile_plugin::<serde_json::Value>(
            "dispatchOverlayEvent",
            DispatchOverlayEventRequest {
                event_name: event_name.to_string(),
                payload_json: payload_json.to_string(),
            },
        )?;
        Ok(())
    }

    pub fn update_notification_tray_icon(
        &self,
        req: UpdateNotificationTrayIconRequest,
    ) -> Result<()> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("updateNotificationTrayIcon", req)?;
        Ok(())
    }

    pub fn sync_display_continuity(&self, req: DisplayContinuitySnapshotRequest) -> Result<()> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("syncDisplayContinuity", req)?;
        Ok(())
    }

    pub fn set_background_audio_policy(&self, req: BackgroundAudioPolicyRequest) -> Result<()> {
        self.0
            .run_mobile_plugin::<serde_json::Value>("setBackgroundAudioPolicy", req)?;
        Ok(())
    }
}
