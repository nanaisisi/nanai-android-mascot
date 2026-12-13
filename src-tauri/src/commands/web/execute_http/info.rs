//! `OnExecuteHTTPInfo` イベント用の転送メトリクスと Reference 生成モジュール。

use std::net::SocketAddr;
use std::time::Duration;

/// 1回の HTTP 取得で収集された転送情報。
#[derive(Debug, Clone, Default)]
pub struct HttpTransferMetrics {
    pub response_code: Option<u16>,
    pub http_version: Option<&'static str>,
    pub url_effective: Option<String>,
    pub redirect_urls: Vec<String>,
    pub content_type: Option<String>,
    pub content_encoding: Option<String>,
    pub size_download: Option<u64>,
    pub remote_addr: Option<SocketAddr>,
    pub ssl_version: Option<String>,
    pub is_tls: bool,
    pub time_namelookup: Option<Duration>,
    pub time_connect: Option<Duration>,
    pub time_appconnect: Option<Duration>,
    pub time_starttransfer: Option<Duration>,
    pub time_total: Duration,
    pub errormsg: Option<String>,
}

/// URL からユーザー名・パスワードを除去する。
pub fn sanitize_url_credentials(raw_url: &str) -> String {
    let Ok(mut parsed) = reqwest::Url::parse(raw_url) else {
        return sanitize_info_value(raw_url);
    };
    if !parsed.username().is_empty() {
        let _ = parsed.set_username("");
    }
    if parsed.password().is_some() {
        let _ = parsed.set_password(None);
    }
    sanitize_info_value(parsed.as_str())
}

/// `OnExecuteHTTPInfo` の値からバイト値1および改行を除去する。
pub fn sanitize_info_value(val: &str) -> String {
    val.chars()
        .filter(|&c| c != '\x01' && c != '\r' && c != '\n')
        .collect()
}

fn format_secs_millis(d: Duration) -> String {
    format!("{:.3}", d.as_secs_f64())
}

fn push_kv(refs: &mut Vec<String>, key: &str, value: &str) {
    let clean = sanitize_info_value(value);
    refs.push(format!("{key}\x01{clean}"));
}

/// `OnExecuteHTTPInfo` の `Reference0..` 配列を構築する。
pub fn build_http_info_references(
    async_id: &str,
    target_url: &str,
    metrics: &HttpTransferMetrics,
) -> Vec<String> {
    let mut refs = Vec::with_capacity(20);
    refs.push(sanitize_info_value(async_id));
    refs.push(sanitize_info_value(target_url));

    if let Some(code) = metrics.response_code {
        push_kv(&mut refs, "response_code", &code.to_string());
    }
    if let Some(ver) = metrics.http_version {
        push_kv(&mut refs, "http_version", ver);
    }
    if let Some(ref effective) = metrics.url_effective {
        push_kv(
            &mut refs,
            "url_effective",
            &sanitize_url_credentials(effective),
        );
    }

    push_kv(
        &mut refs,
        "num_redirects",
        &metrics.redirect_urls.len().to_string(),
    );
    for (idx, redirect_url) in metrics.redirect_urls.iter().enumerate() {
        let key = format!("redirect_url_{}", idx + 1);
        push_kv(&mut refs, &key, &sanitize_url_credentials(redirect_url));
    }

    if let Some(ref ct) = metrics.content_type {
        push_kv(&mut refs, "content_type", ct);
    }
    if let Some(ref ce) = metrics.content_encoding {
        push_kv(&mut refs, "content_encoding", ce);
    }
    if let Some(size) = metrics.size_download {
        push_kv(&mut refs, "size_download", &size.to_string());
        let total_secs = metrics.time_total.as_secs_f64();
        if total_secs > 0.0 {
            let speed = (size as f64 / total_secs).floor() as u64;
            push_kv(&mut refs, "speed_download", &speed.to_string());
        }
    }

    if let Some(addr) = metrics.remote_addr {
        push_kv(&mut refs, "remote_ip", &addr.ip().to_string());
        push_kv(&mut refs, "remote_port", &addr.port().to_string());
    }
    if metrics.is_tls
        && let Some(ref ssl) = metrics.ssl_version
    {
        push_kv(&mut refs, "ssl_version", ssl);
    }

    if let Some(d) = metrics.time_namelookup {
        push_kv(&mut refs, "time_namelookup", &format_secs_millis(d));
    }
    if let Some(d) = metrics.time_connect {
        push_kv(&mut refs, "time_connect", &format_secs_millis(d));
    }
    if metrics.is_tls
        && let Some(d) = metrics.time_appconnect
    {
        push_kv(&mut refs, "time_appconnect", &format_secs_millis(d));
    }
    if let Some(d) = metrics.time_starttransfer {
        push_kv(&mut refs, "time_starttransfer", &format_secs_millis(d));
    }

    push_kv(
        &mut refs,
        "time_total",
        &format_secs_millis(metrics.time_total),
    );

    if let Some(ref err) = metrics.errormsg
        && !err.trim().is_empty()
    {
        push_kv(&mut refs, "errormsg", err);
    }

    refs
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::{IpAddr, Ipv4Addr};

    #[test]
    fn builds_info_references_with_sanitization_and_redirects() {
        let metrics = HttpTransferMetrics {
            response_code: Some(200),
            http_version: Some("2"),
            url_effective: Some("https://user:secret@example.com/final\npath".into()),
            redirect_urls: vec!["https://user:pass@example.com/hop1".into()],
            content_type: Some("text/plain; charset=utf-8".into()),
            content_encoding: Some("gzip".into()),
            size_download: Some(1000),
            remote_addr: Some(SocketAddr::new(
                IpAddr::V4(Ipv4Addr::new(93, 184, 216, 34)),
                443,
            )),
            ssl_version: None,
            is_tls: true,
            time_namelookup: Some(Duration::from_millis(12)),
            time_connect: Some(Duration::from_millis(34)),
            time_appconnect: Some(Duration::from_millis(78)),
            time_starttransfer: Some(Duration::from_millis(120)),
            time_total: Duration::from_millis(250),
            errormsg: None,
        };

        let refs = build_http_info_references("id1", "https://example.com/start", &metrics);
        assert_eq!(refs[0], "id1");
        assert_eq!(refs[1], "https://example.com/start");
        assert!(refs.contains(&"response_code\x01200".into()));
        assert!(refs.contains(&"http_version\x012".into()));
        assert!(refs.contains(&"url_effective\x01https://example.com/finalpath".into()));
        assert!(refs.contains(&"num_redirects\x011".into()));
        assert!(refs.contains(&"redirect_url_1\x01https://example.com/hop1".into()));
        assert!(refs.contains(&"speed_download\x014000".into()));
        assert!(refs.contains(&"remote_ip\x0193.184.216.34".into()));
        assert!(refs.contains(&"remote_port\x01443".into()));
        assert!(refs.contains(&"time_total\x010.250".into()));
        assert!(!refs.iter().any(|r| r.starts_with("errormsg\x01")));
    }
}
