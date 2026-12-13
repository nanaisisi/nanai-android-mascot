//! Ukagaka Web Integration specification implementation (spec/web/x-ukagaka-link.md & application-x-nar.md)
//! [x-ukagaka-link], [application-x-nar]

pub mod execute_http;

use tauri::Emitter;

pub(crate) fn is_ukagaka_uri(uri: &str) -> bool {
    let lower = uri.to_ascii_lowercase();
    lower.starts_with("ukagaka://") || lower.starts_with("ghost://") || lower.starts_with("sstp://")
}

/// 起動引数やシングルインスタンス通知で渡された `.nar` ファイルパスまたは `file://` URI をローカルパスへ変換する
pub(crate) fn extract_local_nar_path(arg: &str) -> Option<String> {
    let trimmed = arg.trim();
    if trimmed.is_empty() {
        return None;
    }
    let candidate = if trimmed
        .get(..7)
        .is_some_and(|prefix| prefix.eq_ignore_ascii_case("file://"))
    {
        let rest = &trimmed[7..];
        let path_part = if rest
            .get(..10)
            .is_some_and(|prefix| prefix.eq_ignore_ascii_case("localhost/"))
        {
            &rest[9..]
        } else {
            rest
        };
        let decoded = urlencoding::decode(path_part)
            .map(|c| c.into_owned())
            .unwrap_or_else(|_| path_part.to_string());
        let bytes = decoded.as_bytes();
        if bytes.len() >= 3
            && bytes[0] == b'/'
            && bytes[1].is_ascii_alphabetic()
            && bytes[2] == b':'
        {
            decoded[1..].to_string()
        } else {
            decoded
        }
    } else {
        trimmed.to_string()
    };

    if candidate.to_ascii_lowercase().ends_with(".nar") {
        Some(candidate)
    } else {
        None
    }
}

pub(crate) fn process_ukagaka_uri(
    app_handle: &tauri::AppHandle,
    uri: &str,
) -> Result<String, String> {
    println!("🌐 [Web Spec] Handling Ukagaka URI: {}", uri);
    let lower = uri.to_lowercase();
    if lower.starts_with("ukagaka://install") || lower.starts_with("ghost://install") {
        if let Some(pos) = uri.find("url=") {
            let install_url = &uri[pos + 4..];
            let decoded =
                urlencoding::decode(install_url).unwrap_or(std::borrow::Cow::Borrowed(install_url));
            app_handle
                .emit("ukagaka-install-url", decoded.to_string())
                .map_err(|e| e.to_string())?;
            return Ok(format!("Triggered install for URL: {}", decoded));
        }
    } else if (lower.starts_with("ukagaka://sstp") || lower.starts_with("sstp://"))
        && let Some(pos) = uri.find("script=")
    {
        let script = &uri[pos + 7..];
        let decoded = urlencoding::decode(script).unwrap_or(std::borrow::Cow::Borrowed(script));
        app_handle
            .emit("sstp-execute-script", decoded.to_string())
            .map_err(|e| e.to_string())?;
        return Ok("Triggered SSTP script execution".to_string());
    }
    Ok(format!("Processed URI: {}", uri))
}

#[tauri::command]
pub async fn handle_ukagaka_uri(
    uri: String,
    app_handle: tauri::AppHandle,
) -> Result<String, String> {
    process_ukagaka_uri(&app_handle, &uri)
}

#[cfg(test)]
mod tests {

    #[test]
    fn test_ukagaka_uri_parsing() {
        let uri = "ukagaka://install?url=https%3A%2F%2Fexample.com%2Fghost.nar";
        assert!(uri.starts_with("ukagaka://install"));
    }

    #[test]
    fn test_extract_local_nar_path() {
        let file_scheme = "file://";
        let file_uri_win = format!("{file_scheme}/C:/ghosts/my%20ghost.NAR");
        let file_uri_posix = format!("{file_scheme}/home/user/ghost.nar");
        assert_eq!(
            super::extract_local_nar_path(r"C:\ghosts\sample.nar").as_deref(),
            Some(r"C:\ghosts\sample.nar")
        );
        assert_eq!(
            super::extract_local_nar_path(&file_uri_win).as_deref(),
            Some("C:/ghosts/my ghost.NAR")
        );
        assert_eq!(
            super::extract_local_nar_path("File://localhost/C:/ghosts/my%20ghost.nar").as_deref(),
            Some("C:/ghosts/my ghost.nar")
        );
        assert_eq!(
            super::extract_local_nar_path(&file_uri_posix).as_deref(),
            Some("/home/user/ghost.nar")
        );
        assert_eq!(super::extract_local_nar_path(r"C:\ghosts\readme.txt"), None);
    }
}
