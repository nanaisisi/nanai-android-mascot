//! フロントエンド（JS/TS）からのログをRustターミナルに転送するコマンド

#[tauri::command]
pub async fn log_from_frontend(message: String, level: Option<String>) -> Result<(), String> {
    let lvl = level.unwrap_or_else(|| "info".to_string());
    match lvl.to_lowercase().as_str() {
        "error" => {
            log::error!("🌐 [Frontend Error]: {message}");
        }
        "warn" => {
            log::warn!("🌐 [Frontend Warn]: {message}");
        }
        "debug" => {
            log::debug!("🌐 [Frontend Debug]: {message}");
        }
        "trace" => {
            log::trace!("🌐 [Frontend Trace]: {message}");
        }
        _ => {
            log::info!("🌐 [Frontend]: {message}");
        }
    }
    Ok(())
}
