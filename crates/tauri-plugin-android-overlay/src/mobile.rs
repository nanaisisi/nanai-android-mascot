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
}
