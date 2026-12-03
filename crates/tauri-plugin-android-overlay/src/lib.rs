use tauri::{
    Manager, Runtime,
    plugin::{Builder, TauriPlugin},
};

pub use error::{Error, Result};
pub use models::*;

#[cfg(desktop)]
mod desktop;
#[cfg(mobile)]
mod mobile;

mod error;
mod models;

#[cfg(desktop)]
use desktop::AndroidOverlay;
#[cfg(mobile)]
use mobile::AndroidOverlay;

/// Extensions to [`tauri::App`], [`tauri::AppHandle`] and [`tauri::Window`] to access the android-overlay APIs.
pub trait AndroidOverlayExt<R: Runtime> {
    fn android_overlay(&self) -> &AndroidOverlay<R>;
}

impl<R: Runtime, T: Manager<R>> AndroidOverlayExt<R> for T {
    fn android_overlay(&self) -> &AndroidOverlay<R> {
        self.state::<AndroidOverlay<R>>().inner()
    }
}

/// Initializes the plugin.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("android-overlay")
        .setup(|app, api| {
            #[cfg(mobile)]
            let android_overlay = mobile::init(app, api)?;
            #[cfg(desktop)]
            let android_overlay = desktop::init(app, api)?;
            app.manage(android_overlay);
            Ok(())
        })
        .build()
}
