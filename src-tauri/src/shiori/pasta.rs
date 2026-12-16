//! Pasta SHIORI engine adapter (`pasta_shiori`).
//!
//! Wraps [`pasta_shiori::actor::instance::ActorInstance`], which isolates the
//! `!Send` Lua/Pasta VM on a dedicated actor thread and exposes a `Send + Sync`
//! handle for SHIORI/3.0 request/response dispatch.

use crate::ui_adapter::shiori::ShioriEngine;
use pasta::actor::instance::{ActorInstance, SpawnError};
use std::path::Path;

/// Built-in Rust SHIORI engine backed by `pasta_shiori`.
#[derive(Default)]
pub struct PastaShioriEngine {
    instance: Option<ActorInstance>,
}

impl PastaShioriEngine {
    /// Creates an unloaded `PastaShioriEngine`.
    pub fn new() -> Self {
        Self { instance: None }
    }
}

fn format_spawn_error(err: SpawnError) -> String {
    match err {
        SpawnError::DirInUse => {
            "Pasta ghost directory is already in use by another instance".to_string()
        }
        SpawnError::Thread(io_err) => format!("Failed to spawn Pasta actor thread: {io_err}"),
        SpawnError::NotReady => {
            "Pasta actor thread exited before initialization completed".to_string()
        }
    }
}

impl ShioriEngine for PastaShioriEngine {
    fn load(&mut self, dir_path: &Path) -> Result<(), String> {
        if self.instance.is_some() {
            let _ = self.unload();
        }

        let instance = ActorInstance::spawn(dir_path.to_path_buf()).map_err(format_spawn_error)?;
        if !instance.loaded() {
            let _ = instance.shutdown();
            return Err(format!(
                "Pasta SHIORI failed to initialize scripts in {:?}",
                dir_path
            ));
        }

        self.instance = Some(instance);
        Ok(())
    }

    fn request(&self, request_str: &str) -> Result<String, String> {
        let Some(ref instance) = self.instance else {
            return Err("Pasta SHIORI is not loaded".to_string());
        };
        Ok(instance.request(request_str))
    }

    fn unload(&mut self) -> Result<(), String> {
        if let Some(instance) = self.instance.take() {
            let _ = instance.shutdown();
        }
        Ok(())
    }

    fn is_loaded(&self) -> bool {
        self.instance.as_ref().is_some_and(ActorInstance::loaded)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unloaded_engine_reports_not_loaded_and_rejects_request() {
        let mut engine = PastaShioriEngine::new();
        assert!(!engine.is_loaded());
        assert!(
            engine
                .request("GET SHIORI/3.0\r\nID: OnBoot\r\n\r\n")
                .is_err()
        );
        assert!(engine.unload().is_ok());
    }
}
