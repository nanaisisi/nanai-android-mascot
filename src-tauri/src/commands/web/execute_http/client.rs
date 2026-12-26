//! `\![execute,http-*]` の HTTP 通信実行・レスポンス処理モジュール。

use super::http3::{
    Http3Error, Http3Outcome, Http3RequestParams, Http3Response, SensitiveHeaders,
    send_http3_request,
};
use super::info::{HttpTransferMetrics, build_http_info_references};
use super::options::{HttpMethod, ParsedHttpOptions, ResponseTarget, StreamingMode};
use crate::common::state::AppState;
use bytes::Bytes;
use encoding_rs::Encoding;
use parking_lot::Mutex;
use serde::Serialize;
use std::fs;
use std::io::Write;
use std::net::SocketAddr;
use std::path::{Component, Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::Emitter;

const MAX_NOFILE_BYTES: usize = 128 * 1024;
const MAX_REDIRECTS: usize = 10;

/// フロントエンドへ通知する SHIORI イベントペイロード。
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpShioriEvent {
    pub event_name: String,
    pub references: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct HttpStreamEventPayload<'a> {
    request_id: &'a str,
    event_name: &'a str,
    references: Vec<String>,
}

fn emit_realtime_event(
    app_handle: &tauri::AppHandle,
    request_id: &str,
    event_name: &str,
    references: Vec<String>,
) {
    let payload = HttpStreamEventPayload {
        request_id,
        event_name,
        references,
    };
    let _ = app_handle.emit("execute-http-event", payload);
}

fn replace_newlines_with_soh(text: &str) -> String {
    text.replace("\r\n", "\x01").replace(['\r', '\n'], "\x01")
}

fn decode_with_charset(bytes: &[u8], charset: &str) -> String {
    let encoding = Encoding::for_label(charset.trim().as_bytes()).unwrap_or(encoding_rs::UTF_8);
    let (decoded, _, _) = encoding.decode(bytes);
    decoded.into_owned()
}

fn encode_with_charset(text: &str, charset: &str) -> Vec<u8> {
    let encoding = Encoding::for_label(charset.trim().as_bytes()).unwrap_or(encoding_rs::UTF_8);
    let (encoded, _, _) = encoding.encode(text);
    encoded.into_owned()
}

fn validate_relative_subpath(rel: &str) -> Result<PathBuf, String> {
    let trimmed = rel.trim().replace('\\', "/");
    if trimmed.is_empty() {
        return Err("empty path".to_string());
    }
    let path = Path::new(&trimmed);
    let mut clean = PathBuf::new();
    for comp in path.components() {
        match comp {
            Component::Normal(part) => clean.push(part),
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(format!("invalid path component in: {rel}"));
            }
        }
    }
    if clean.as_os_str().is_empty() {
        return Err("empty path".to_string());
    }
    Ok(clean)
}

fn default_filename_from_url(url: &str) -> String {
    if let Ok(parsed) = reqwest::Url::parse(url)
        && let Some(seg) = parsed
            .path_segments()
            .and_then(|mut s| s.rfind(|p| !p.is_empty()))
    {
        let sanitized: String = seg
            .chars()
            .map(|c| {
                if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') {
                    c
                } else {
                    '_'
                }
            })
            .collect();
        if !sanitized.is_empty() {
            return sanitized;
        }
    }
    "index.html".to_string()
}

fn resolve_var_file_path(
    ghost_dir: &Path,
    file_opt: Option<&str>,
    url: &str,
) -> Result<PathBuf, String> {
    let var_dir = ghost_dir.join("ghost").join("master").join("var");
    let raw_name = match file_opt {
        Some(name) if !name.trim().is_empty() => name.to_string(),
        _ => default_filename_from_url(url),
    };
    let rel = validate_relative_subpath(&raw_name)?;
    Ok(var_dir.join(rel))
}

fn resolve_param_input_file(ghost_dir: &Path, file_arg: &str) -> Result<PathBuf, String> {
    let master_dir = ghost_dir.join("ghost").join("master");
    let candidate = Path::new(file_arg);
    let resolved = if candidate.is_absolute() {
        candidate.to_path_buf()
    } else {
        master_dir.join(validate_relative_subpath(file_arg)?)
    };
    if !resolved.starts_with(ghost_dir) {
        return Err("param-input-file outside ghost directory".to_string());
    }
    Ok(resolved)
}

fn build_request_body(
    opts: &ParsedHttpOptions,
    ghost_dir: &Path,
) -> Result<Option<(Vec<u8>, String)>, String> {
    if let Some(ref input_file) = opts.param_input_file {
        let path = resolve_param_input_file(ghost_dir, input_file)?;
        let bytes = fs::read(&path).map_err(|e| format!("param-input-file read error: {e}"))?;
        let ct = opts
            .content_type
            .clone()
            .unwrap_or_else(|| "application/octet-stream".to_string());
        if ct.eq_ignore_ascii_case("multipart/form-data") {
            let text = String::from_utf8_lossy(&bytes);
            if let Some(first_line) = text.lines().next() {
                let boundary = first_line.trim().trim_start_matches('-');
                if !boundary.is_empty() {
                    let header_val = format!("multipart/form-data; boundary={boundary}");
                    return Ok(Some((bytes, header_val)));
                }
            }
        }
        return Ok(Some((bytes, ct)));
    }

    if opts.params.is_empty() {
        return Ok(None);
    }

    let ct = opts
        .content_type
        .as_deref()
        .unwrap_or("application/x-www-form-urlencoded");

    if ct.eq_ignore_ascii_case("multipart/form-data") {
        let boundary = format!(
            "----NanaiBoundary{:016x}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        );
        let mut body = Vec::new();
        for param in &opts.params {
            let (field, val) = param.split_once('=').unwrap_or(("param", param.as_str()));
            let header =
                format!("--{boundary}\r\nContent-Disposition: form-data; name=\"{field}\"\r\n\r\n");
            body.extend_from_slice(header.as_bytes());
            body.extend_from_slice(&encode_with_charset(val, &opts.param_charset));
            body.extend_from_slice(b"\r\n");
        }
        body.extend_from_slice(format!("--{boundary}--\r\n").as_bytes());
        return Ok(Some((
            body,
            format!("multipart/form-data; boundary={boundary}"),
        )));
    }

    let joined = if ct.eq_ignore_ascii_case("application/x-www-form-urlencoded")
        && opts.params.iter().all(|p| p.contains('='))
    {
        opts.params.join("&")
    } else {
        opts.params.join("\r\n")
    };

    Ok(Some((
        encode_with_charset(&joined, &opts.param_charset),
        ct.to_string(),
    )))
}

fn format_response_headers(headers: &reqwest::header::HeaderMap) -> String {
    headers
        .iter()
        .filter_map(|(k, v)| {
            v.to_str()
                .ok()
                .map(|val| format!("{}: {}", k.as_str(), replace_newlines_with_soh(val)))
        })
        .collect::<Vec<_>>()
        .join("\x01")
}

fn extract_cookies(headers: &reqwest::header::HeaderMap) -> String {
    headers
        .get_all(reqwest::header::SET_COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .map(replace_newlines_with_soh)
        .collect::<Vec<_>>()
        .join("; ")
}

fn http_version_str(ver: reqwest::Version) -> &'static str {
    match ver {
        reqwest::Version::HTTP_2 => "2",
        reqwest::Version::HTTP_3 => "3",
        _ => "1.1",
    }
}

fn map_reqwest_error_reason(err: &reqwest::Error) -> &'static str {
    if err.is_timeout() {
        "timeout"
    } else if err.is_redirect() {
        "toomanyredirect"
    } else if err.is_builder() {
        "paramerror"
    } else {
        "error"
    }
}

fn write_debug_log(ghost_dir: &Path, log_file: &str, lines: &[String]) {
    if let Ok(rel) = validate_relative_subpath(log_file) {
        let log_path = ghost_dir.join("ghost").join("master").join("var").join(rel);
        if let Some(parent) = log_path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        if let Ok(mut file) = fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(log_path)
        {
            for line in lines {
                let _ = writeln!(file, "{line}");
            }
        }
    }
}

fn append_info_if_enabled(
    events: &mut Vec<HttpShioriEvent>,
    opts: &ParsedHttpOptions,
    url: &str,
    metrics: &HttpTransferMetrics,
) {
    if opts.info {
        events.push(HttpShioriEvent {
            event_name: opts.event_names().info.to_string(),
            references: build_http_info_references(&opts.async_id, url, metrics),
        });
    }
}

fn build_failure_event(
    opts: &ParsedHttpOptions,
    method: HttpMethod,
    url: &str,
    ref3: String,
    ref4: String,
    cookies: String,
    headers_str: String,
) -> HttpShioriEvent {
    HttpShioriEvent {
        event_name: opts.event_names().failure.to_string(),
        references: vec![
            method.as_str().to_string(),
            opts.async_id.clone(),
            url.to_string(),
            ref3,
            ref4,
            cookies,
            headers_str,
        ],
    }
}

enum TransportBody {
    Reqwest(reqwest::Response),
    Http3(Box<Http3Response>),
}

struct TransportResponse {
    status: reqwest::StatusCode,
    version: reqwest::Version,
    url: reqwest::Url,
    remote_addr: Option<SocketAddr>,
    headers: reqwest::header::HeaderMap,
    body: TransportBody,
}

impl TransportResponse {
    fn from_reqwest(resp: reqwest::Response) -> Self {
        Self {
            status: resp.status(),
            version: resp.version(),
            url: resp.url().clone(),
            remote_addr: resp.remote_addr(),
            headers: resp.headers().clone(),
            body: TransportBody::Reqwest(resp),
        }
    }

    fn from_http3(resp: Http3Response) -> Self {
        Self {
            status: resp.status,
            version: reqwest::Version::HTTP_3,
            url: resp.url.clone(),
            remote_addr: resp.remote_addr,
            headers: resp.headers.clone(),
            body: TransportBody::Http3(Box::new(resp)),
        }
    }

    async fn chunk(&mut self) -> Result<Option<Bytes>, TransportError> {
        match &mut self.body {
            TransportBody::Reqwest(resp) => resp.chunk().await.map_err(TransportError::Reqwest),
            TransportBody::Http3(resp) => resp.next_chunk().await.map_err(TransportError::Http3),
        }
    }
}

enum TransportError {
    Reqwest(reqwest::Error),
    Http3(Http3Error),
}

impl TransportError {
    fn reason(&self) -> &'static str {
        match self {
            Self::Reqwest(err) => map_reqwest_error_reason(err),
            Self::Http3(err) => err.reason(),
        }
    }

    fn status(&self) -> Option<reqwest::StatusCode> {
        match self {
            Self::Reqwest(err) => err.status(),
            Self::Http3(_) => None,
        }
    }
}

impl std::fmt::Display for TransportError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Reqwest(err) => err.fmt(f),
            Self::Http3(err) => err.fmt(f),
        }
    }
}

fn extract_https_endpoint(url: &str) -> Option<(String, u16)> {
    let parsed = reqwest::Url::parse(url).ok()?;
    if !parsed.scheme().eq_ignore_ascii_case("https") {
        return None;
    }
    let host = parsed.host_str()?.to_ascii_lowercase();
    let port = parsed.port_or_known_default().unwrap_or(443);
    Some((host, port))
}

fn has_proxy_env() -> bool {
    const PROXY_VARS: [&str; 6] = [
        "HTTP_PROXY",
        "http_proxy",
        "HTTPS_PROXY",
        "https_proxy",
        "ALL_PROXY",
        "all_proxy",
    ];
    PROXY_VARS.iter().any(|var| {
        std::env::var(var)
            .map(|val| !val.trim().is_empty())
            .unwrap_or(false)
    })
}

fn build_tcp_client(
    opts: &ParsedHttpOptions,
    redirect_tracker: Arc<Mutex<Vec<String>>>,
    max_redirects: usize,
    timeout: Duration,
) -> Result<reqwest::Client, reqwest::Error> {
    let redirect_policy = reqwest::redirect::Policy::custom(move |attempt| {
        if attempt.previous().len() > max_redirects {
            attempt.error("too many redirects")
        } else {
            redirect_tracker
                .lock()
                .push(attempt.url().as_str().to_string());
            attempt.follow()
        }
    });

    reqwest::Client::builder()
        .user_agent("NanaiAndroidMascot/1.0 (SSP Compatible)")
        .timeout(timeout)
        .danger_accept_invalid_certs(opts.insecure)
        .redirect(redirect_policy)
        .build()
}

fn prepare_tcp_request(
    client: &reqwest::Client,
    method: reqwest::Method,
    url: &str,
    opts: &ParsedHttpOptions,
    body_payload: Option<&(Vec<u8>, String)>,
    sensitive_headers: SensitiveHeaders,
) -> reqwest::RequestBuilder {
    let mut req_builder = client.request(method, url);
    if let Some((bytes, ct)) = body_payload {
        req_builder = req_builder
            .header(reqwest::header::CONTENT_TYPE, ct)
            .body(bytes.clone());
    }
    for (name, val) in &opts.headers {
        if sensitive_headers == SensitiveHeaders::Strip
            && (name.eq_ignore_ascii_case("authorization") || name.eq_ignore_ascii_case("cookie"))
        {
            continue;
        }
        req_builder = req_builder.header(name.as_str(), val.as_str());
    }
    req_builder
}

/// HTTP リクエストを実行し、最終的な SHIORI イベント列を返す。
pub async fn execute_http_request(
    app_handle: &tauri::AppHandle,
    state: &AppState,
    request_id: &str,
    method: HttpMethod,
    url: &str,
    opts: &ParsedHttpOptions,
    ghost_dir: &Path,
) -> Vec<HttpShioriEvent> {
    let event_names = opts.event_names();
    let started_at = Instant::now();
    let mut metrics = HttpTransferMetrics {
        is_tls: url.to_ascii_lowercase().starts_with("https://"),
        ..Default::default()
    };
    let mut log_lines = vec![format!(
        "[execute-http] {} {} (http3_requested={})",
        method, url, opts.http3
    )];

    // 保存先パスの事前検証
    let resolved_file_path = match &opts.target {
        ResponseTarget::File(file_opt) => {
            match resolve_var_file_path(ghost_dir, file_opt.as_deref(), url) {
                Ok(p) => Some(p),
                Err(err) => {
                    metrics.time_total = started_at.elapsed();
                    metrics.errormsg = Some(err);
                    let mut events = Vec::new();
                    append_info_if_enabled(&mut events, opts, url, &metrics);
                    events.push(build_failure_event(
                        opts,
                        method,
                        url,
                        String::new(),
                        "paramerror".to_string(),
                        String::new(),
                        String::new(),
                    ));
                    return events;
                }
            }
        }
        ResponseTarget::Memory { .. } => None,
    };

    let ref3_target_str = resolved_file_path
        .as_ref()
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default();

    // リクエストボディ構築
    let body_payload = match build_request_body(opts, ghost_dir) {
        Ok(b) => b,
        Err(err) => {
            metrics.time_total = started_at.elapsed();
            metrics.errormsg = Some(err);
            let mut events = Vec::new();
            append_info_if_enabled(&mut events, opts, url, &metrics);
            events.push(build_failure_event(
                opts,
                method,
                url,
                ref3_target_str,
                "paramerror".to_string(),
                String::new(),
                String::new(),
            ));
            return events;
        }
    };

    let redirect_urls = Arc::new(Mutex::new(Vec::<String>::new()));
    let http3_endpoint = if opts.http3 && !has_proxy_env() {
        extract_https_endpoint(url).filter(|ep| !state.http3_blocked_endpoints.lock().contains(ep))
    } else {
        None
    };

    let mut tcp_url = url.to_string();
    let mut tcp_method = method.to_reqwest();
    let mut tcp_body = body_payload.as_ref();
    let mut tcp_sensitive_headers = SensitiveHeaders::Keep;
    let mut tcp_max_redirects = MAX_REDIRECTS;

    let mut resp_result: Option<Result<TransportResponse, TransportError>> = None;
    if http3_endpoint.is_some() {
        let h3_params = Http3RequestParams {
            method,
            url,
            opts,
            body_payload: body_payload.as_ref(),
            redirect_urls: Arc::clone(&redirect_urls),
            max_redirects: MAX_REDIRECTS,
            blocked_endpoints: &state.http3_blocked_endpoints,
        };
        match send_http3_request(h3_params).await {
            Ok(Http3Outcome::Response(r)) => {
                resp_result = Some(Ok(TransportResponse::from_http3(*r)));
            }
            Ok(Http3Outcome::FallbackToTcp(fallback)) => {
                if let Some(ref blocked) = fallback.blocked_endpoint {
                    state.http3_blocked_endpoints.lock().insert(blocked.clone());
                    log_lines.push(format!(
                        "[http3] {} — falling back to TCP for {}:{} (url={})",
                        fallback.reason, blocked.0, blocked.1, fallback.url
                    ));
                } else {
                    log_lines.push(format!(
                        "[http3] {} — continuing via TCP (url={})",
                        fallback.reason, fallback.url
                    ));
                }
                tcp_url = fallback.url;
                tcp_method = fallback.method;
                if !fallback.send_body {
                    tcp_body = None;
                }
                tcp_sensitive_headers = fallback.sensitive_headers;
                tcp_max_redirects = fallback.remaining_redirects;
            }
            Err(err) => resp_result = Some(Err(TransportError::Http3(err))),
        }
    }

    let final_send = match resp_result {
        Some(res) => res,
        None => {
            let tcp_timeout = Duration::from_secs(opts.timeout_secs)
                .saturating_sub(started_at.elapsed())
                .max(Duration::from_secs(1));
            let client_tcp = match build_tcp_client(
                opts,
                Arc::clone(&redirect_urls),
                tcp_max_redirects,
                tcp_timeout,
            ) {
                Ok(c) => c,
                Err(err) => {
                    metrics.time_total = started_at.elapsed();
                    metrics.errormsg = Some(err.to_string());
                    let mut events = Vec::new();
                    append_info_if_enabled(&mut events, opts, url, &metrics);
                    events.push(build_failure_event(
                        opts,
                        method,
                        url,
                        ref3_target_str,
                        "paramerror".to_string(),
                        String::new(),
                        String::new(),
                    ));
                    return events;
                }
            };
            prepare_tcp_request(
                &client_tcp,
                tcp_method,
                &tcp_url,
                opts,
                tcp_body,
                tcp_sensitive_headers,
            )
            .send()
            .await
            .map(TransportResponse::from_reqwest)
            .map_err(TransportError::Reqwest)
        }
    };

    let mut resp = match final_send {
        Ok(r) => r,
        Err(err) => {
            metrics.redirect_urls = redirect_urls.lock().clone();
            metrics.time_total = started_at.elapsed();
            metrics.errormsg = Some(err.to_string());
            if let Some(status) = err.status() {
                metrics.response_code = Some(status.as_u16());
            }
            let reason = err.reason().to_string();
            log_lines.push(format!("[error] {reason}: {err}"));
            if let Some(ref log_file) = opts.log_file {
                write_debug_log(ghost_dir, log_file, &log_lines);
            }
            let mut events = Vec::new();
            append_info_if_enabled(&mut events, opts, url, &metrics);
            events.push(build_failure_event(
                opts,
                method,
                url,
                ref3_target_str,
                reason,
                String::new(),
                String::new(),
            ));
            return events;
        }
    };

    metrics.time_starttransfer = Some(started_at.elapsed());
    metrics.redirect_urls = redirect_urls.lock().clone();
    metrics.response_code = Some(resp.status.as_u16());
    metrics.http_version = Some(http_version_str(resp.version));
    metrics.url_effective = Some(resp.url.as_str().to_string());
    metrics.is_tls = resp.url.scheme().eq_ignore_ascii_case("https");
    metrics.remote_addr = resp.remote_addr;
    metrics.content_type = resp
        .headers
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .map(ToString::to_string);
    metrics.content_encoding = resp
        .headers
        .get(reqwest::header::CONTENT_ENCODING)
        .and_then(|v| v.to_str().ok())
        .map(ToString::to_string);

    let status = resp.status;
    let status_code = status.as_u16();
    let headers_str = format_response_headers(&resp.headers);
    let cookies = extract_cookies(&resp.headers);
    let has_body = method != HttpMethod::Head && !matches!(status_code, 204 | 304);
    let is_success = status.is_success();
    let should_keep_body = has_body && (is_success || opts.keep_error_body);

    let mut body_bytes = Vec::new();
    let mut total_downloaded: u64 = 0;
    let mut stream_line_buf = String::new();

    if should_keep_body {
        loop {
            match resp.chunk().await {
                Ok(Some(chunk)) => {
                    total_downloaded += chunk.len() as u64;

                    if let Some(stream_mode) = opts.streaming {
                        let chunk_text = String::from_utf8_lossy(&chunk);
                        if matches!(
                            stream_mode,
                            StreamingMode::Sse | StreamingMode::Text | StreamingMode::Auto
                        ) {
                            stream_line_buf.push_str(&chunk_text);
                            while let Some(pos) = stream_line_buf.find('\n') {
                                let line =
                                    stream_line_buf[..pos].trim_end_matches('\r').to_string();
                                stream_line_buf.drain(..=pos);
                                if !line.is_empty() {
                                    emit_realtime_event(
                                        app_handle,
                                        request_id,
                                        &event_names.streaming,
                                        vec![
                                            method.as_str().to_string(),
                                            opts.async_id.clone(),
                                            url.to_string(),
                                            ref3_target_str.clone(),
                                            replace_newlines_with_soh(&line),
                                            cookies.clone(),
                                            headers_str.clone(),
                                        ],
                                    );
                                }
                            }
                        }
                    }

                    if opts.progress_notify {
                        emit_realtime_event(
                            app_handle,
                            request_id,
                            &event_names.progress,
                            vec![
                                method.as_str().to_string(),
                                opts.async_id.clone(),
                                url.to_string(),
                                ref3_target_str.clone(),
                                status_code.to_string(),
                                cookies.clone(),
                                headers_str.clone(),
                            ],
                        );
                    }

                    match &opts.target {
                        ResponseTarget::Memory { .. } => {
                            if body_bytes.len() < MAX_NOFILE_BYTES {
                                let remain = MAX_NOFILE_BYTES - body_bytes.len();
                                let take = chunk.len().min(remain);
                                body_bytes.extend_from_slice(&chunk[..take]);
                            }
                        }
                        ResponseTarget::File(_) => {
                            body_bytes.extend_from_slice(&chunk);
                        }
                    }
                }
                Ok(None) => break,
                Err(err) => {
                    metrics.time_total = started_at.elapsed();
                    metrics.size_download = Some(total_downloaded);
                    metrics.errormsg = Some(err.to_string());
                    let reason = err.reason().to_string();
                    let mut events = Vec::new();
                    append_info_if_enabled(&mut events, opts, url, &metrics);
                    events.push(build_failure_event(
                        opts,
                        method,
                        url,
                        ref3_target_str,
                        reason,
                        cookies,
                        headers_str,
                    ));
                    return events;
                }
            }
        }
    }

    if !stream_line_buf.trim().is_empty() && opts.streaming.is_some() {
        emit_realtime_event(
            app_handle,
            request_id,
            &event_names.streaming,
            vec![
                method.as_str().to_string(),
                opts.async_id.clone(),
                url.to_string(),
                ref3_target_str.clone(),
                replace_newlines_with_soh(stream_line_buf.trim_end_matches('\r')),
                cookies.clone(),
                headers_str.clone(),
            ],
        );
    }

    metrics.time_total = started_at.elapsed();
    if has_body {
        metrics.size_download = Some(total_downloaded);
    }

    log_lines.push(format!(
        "[response] status={} bytes={} elapsed_ms={}",
        status_code,
        total_downloaded,
        metrics.time_total.as_millis()
    ));
    if let Some(ref log_file) = opts.log_file {
        write_debug_log(ghost_dir, log_file, &log_lines);
    }

    let mut final_ref3 = ref3_target_str;
    if should_keep_body {
        match &opts.target {
            ResponseTarget::Memory { charset } => {
                let decoded = decode_with_charset(&body_bytes, charset);
                final_ref3 = replace_newlines_with_soh(&decoded);
            }
            ResponseTarget::File(_) => {
                if let Some(ref file_path) = resolved_file_path {
                    if let Some(parent) = file_path.parent()
                        && let Err(err) = fs::create_dir_all(parent)
                    {
                        metrics.errormsg = Some(err.to_string());
                        let mut events = Vec::new();
                        append_info_if_enabled(&mut events, opts, url, &metrics);
                        events.push(build_failure_event(
                            opts,
                            method,
                            url,
                            final_ref3,
                            "fileio".to_string(),
                            cookies,
                            headers_str,
                        ));
                        return events;
                    }
                    if let Err(err) = fs::write(file_path, &body_bytes) {
                        metrics.errormsg = Some(err.to_string());
                        let mut events = Vec::new();
                        append_info_if_enabled(&mut events, opts, url, &metrics);
                        events.push(build_failure_event(
                            opts,
                            method,
                            url,
                            final_ref3,
                            "fileio".to_string(),
                            cookies,
                            headers_str,
                        ));
                        return events;
                    }
                }
            }
        }
    } else if matches!(opts.target, ResponseTarget::Memory { .. }) {
        final_ref3 = String::new();
    }

    let mut events = Vec::new();
    append_info_if_enabled(&mut events, opts, url, &metrics);

    if is_success {
        events.push(HttpShioriEvent {
            event_name: event_names.complete,
            references: vec![
                method.as_str().to_string(),
                opts.async_id.clone(),
                url.to_string(),
                final_ref3,
                status_code.to_string(),
                cookies,
                headers_str,
            ],
        });
    } else {
        events.push(build_failure_event(
            opts,
            method,
            url,
            final_ref3,
            status_code.to_string(),
            cookies,
            headers_str,
        ));
    }

    events
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_relative_subpaths_and_rejects_traversal() {
        assert_eq!(
            validate_relative_subpath("sub/out.txt").unwrap(),
            PathBuf::from("sub/out.txt")
        );
        assert!(validate_relative_subpath("../escape.txt").is_err());
        assert!(validate_relative_subpath("/abs/path.txt").is_err());
    }

    #[test]
    fn replaces_newlines_with_soh_for_nofile_and_headers() {
        assert_eq!(
            replace_newlines_with_soh("a\r\nb\nc\rd"),
            "a\x01b\x01c\x01d"
        );
    }

    #[test]
    fn extracts_https_endpoint_only_for_tls_urls() {
        assert_eq!(
            extract_https_endpoint("https://Example.COM/path"),
            Some(("example.com".to_string(), 443))
        );
        assert_eq!(
            extract_https_endpoint("https://example.com:8443/path"),
            Some(("example.com".to_string(), 8443))
        );
        assert_eq!(extract_https_endpoint("http://example.com/path"), None);
    }
}
