use serde::de::DeserializeOwned;
use tauri::{AppHandle, Runtime, plugin::PluginApi};

use crate::error::Result;

pub fn init<R: Runtime, C: DeserializeOwned>(
    app: &AppHandle<R>,
    _api: PluginApi<R, C>,
) -> Result<AndroidOverlay<R>> {
    Ok(AndroidOverlay(app.clone()))
}

/// Access to the android-overlay APIs on desktop (no-op / fallback responses).
pub struct AndroidOverlay<R: Runtime>(AppHandle<R>);

impl<R: Runtime> AndroidOverlay<R> {
    pub fn app_handle(&self) -> &AppHandle<R> {
        &self.0
    }

    pub fn get_overlay_permission_state(&self) -> Result<bool> {
        Ok(true)
    }

    pub fn request_overlay_permission(&self) -> Result<String> {
        Ok("デスクトップ環境のためオーバーレイ権限は不要です（Always On Top有効）".to_string())
    }

    pub fn setup_foreground_service(&self, enabled: bool) -> Result<String> {
        Ok(format!("常駐モード状態: {}", enabled))
    }

    pub fn set_overlay_transparency(&self, alpha: f64) -> Result<f64> {
        Ok(alpha.clamp(0.0, 1.0))
    }

    pub fn set_click_through(&self, enabled: bool) -> Result<bool> {
        Ok(enabled)
    }

    pub fn resize_overlay_window(&self, width: u32, height: u32) -> Result<(u32, u32)> {
        if width == 0 || height == 0 {
            return Err(crate::error::Error::Message(
                "width/height must be positive".to_string(),
            ));
        }
        Ok((width, height))
    }

    pub fn show_menu(&self, _x: f64, _y: f64, _scope: i32) -> Result<()> {
        Ok(())
    }

    pub fn hide_menu(&self) -> Result<()> {
        Ok(())
    }

    pub fn resize_menu(&self, _width: f64, _height: f64) -> Result<()> {
        Ok(())
    }

    pub fn show_submenu(
        &self,
        _menu_type: &str,
        _x: f64,
        _y: f64,
        _width: f64,
        _height: f64,
    ) -> Result<()> {
        Ok(())
    }

    pub fn hide_submenu(&self) -> Result<()> {
        Ok(())
    }

    pub fn resize_submenu(&self, _width: f64, _height: f64) -> Result<()> {
        Ok(())
    }

    pub fn hide_overlay(&self) -> Result<()> {
        Ok(())
    }

    pub fn stop_and_exit(&self) -> Result<()> {
        Ok(())
    }

    pub fn show_balloon(
        &self,
        _scope_id: i32,
        _payload_json: &str,
        _width: f64,
        _height: f64,
    ) -> Result<()> {
        Ok(())
    }

    pub fn hide_balloon(&self, _scope_id: i32) -> Result<()> {
        Ok(())
    }

    pub fn resize_balloon(&self, _scope_id: i32, _width: f64, _height: f64) -> Result<()> {
        Ok(())
    }

    pub fn show_subchar(&self, _scope_id: i32, _width: f64, _height: f64) -> Result<()> {
        Ok(())
    }

    pub fn hide_subchar(&self, _scope_id: i32) -> Result<()> {
        Ok(())
    }

    pub fn dispatch_overlay_event(&self, _event_name: &str, _payload_json: &str) -> Result<()> {
        Ok(())
    }

    pub fn update_notification_tray_icon(
        &self,
        _req: crate::models::UpdateNotificationTrayIconRequest,
    ) -> Result<()> {
        Ok(())
    }

    pub fn sync_display_continuity(
        &self,
        _req: crate::models::DisplayContinuitySnapshotRequest,
    ) -> Result<()> {
        Ok(())
    }

    pub fn set_background_audio_policy(
        &self,
        _req: crate::models::BackgroundAudioPolicyRequest,
    ) -> Result<()> {
        Ok(())
    }
}
