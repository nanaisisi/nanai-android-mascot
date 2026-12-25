//! `quinn` + `h3` + `h3-quinn` による直接 HTTP/3 (QUIC) トランスポート実装。
//!
//! `reqwest` の `http3` feature が要求する `--cfg reqwest_unstable` に依存せず、
//! 安定版 Rust ツールチェーンのまま HTTP/3 リクエストとリダイレクト・ストリーミング受信を行う。

use super::options::{HttpMethod, ParsedHttpOptions};
use bytes::{Buf, Bytes};
use http::{HeaderMap, HeaderName, HeaderValue, Method, Request, StatusCode, Uri};
use parking_lot::Mutex;
use quinn::crypto::rustls::QuicClientConfig;
use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::crypto::CryptoProvider;
use rustls_pki_types::{CertificateDer, ServerName, UnixTime};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::sync::Arc;
use std::time::Duration;
use thiserror::Error;
use tokio::time::{Instant, timeout_at};

const USER_AGENT: &str = "NanaiAndroidMascot/1.0 (SSP Compatible)";
const HTTP3_ALPN: &[u8] = b"h3";

/// HTTP/3 トランスポート固有のエラー種別。
#[derive(Debug, Error)]
pub(super) enum Http3Error {
    #[error("HTTP/3 connection failed: {0}")]
    Connect(String),
    #[error("HTTP/3 request timed out: {0}")]
    Timeout(String),
    #[error("too many redirects")]
    TooManyRedirects,
    #[error("invalid HTTP/3 request: {0}")]
    InvalidRequest(String),
    #[error("HTTP/3 protocol error: {0}")]
    Protocol(String),
}

impl Http3Error {
    /// 接続確立前またはタイムアウトで TCP へフォールバックすべきエラーか判定する。
    pub(super) fn should_fallback_to_tcp(&self) -> bool {
        matches!(self, Self::Connect(_) | Self::Timeout(_))
    }

    /// SHIORI の失敗イベント理由文字列へ変換する。
    pub(super) fn reason(&self) -> &'static str {
        match self {
            Self::Timeout(_) => "timeout",
            Self::TooManyRedirects => "toomanyredirect",
            Self::InvalidRequest(_) => "paramerror",
            Self::Connect(_) | Self::Protocol(_) => "error",
        }
    }
}

/// ストリーミング受信可能な HTTP/3 レスポンス。
pub(super) struct Http3Response {
    pub status: StatusCode,
    pub headers: HeaderMap,
    pub url: reqwest::Url,
    pub remote_addr: Option<SocketAddr>,
    body: Http3BodyStream,
}

impl Http3Response {
    /// レスポンスボディの次チャンクを受信する。終端時は `Ok(None)` を返す。
    pub(super) async fn next_chunk(&mut self) -> Result<Option<Bytes>, Http3Error> {
        let data = timeout_at(self.body.deadline, self.body.stream.recv_data())
            .await
            .map_err(|_| Http3Error::Timeout("response body read timed out".to_string()))?
            .map_err(|err| Http3Error::Protocol(err.to_string()))?;

        match data {
            Some(mut buf) => Ok(Some(buf.copy_to_bytes(buf.remaining()))),
            None => Ok(None),
        }
    }
}

struct Http3BodyStream {
    stream: h3::client::RequestStream<h3_quinn::BidiStream<Bytes>, Bytes>,
    // SendRequest をドロップすると h3 が H3_NO_ERROR で接続を閉じるため、ボディ受信完了まで保持する。
    _send_request: h3::client::SendRequest<h3_quinn::OpenStreams, Bytes>,
    driver_task: tokio::task::JoinHandle<()>,
    _endpoint: quinn::Endpoint,
    deadline: Instant,
}

impl Drop for Http3BodyStream {
    fn drop(&mut self) {
        self.driver_task.abort();
    }
}

#[derive(Debug)]
struct SkipServerVerification {
    provider: Arc<CryptoProvider>,
}

impl SkipServerVerification {
    fn new(provider: Arc<CryptoProvider>) -> Self {
        Self { provider }
    }
}

impl ServerCertVerifier for SkipServerVerification {
    fn verify_server_cert(
        &self,
        _end_entity: &CertificateDer<'_>,
        _intermediates: &[CertificateDer<'_>],
        _server_name: &ServerName<'_>,
        _ocsp_response: &[u8],
        _now: UnixTime,
    ) -> Result<ServerCertVerified, rustls::Error> {
        Ok(ServerCertVerified::assertion())
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &rustls::DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls12_signature(
            message,
            cert,
            dss,
            &self.provider.signature_verification_algorithms,
        )
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &rustls::DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls13_signature(
            message,
            cert,
            dss,
            &self.provider.signature_verification_algorithms,
        )
    }

    fn supported_verify_schemes(&self) -> Vec<rustls::SignatureScheme> {
        self.provider
            .signature_verification_algorithms
            .supported_schemes()
    }
}

fn build_quic_client_config(insecure: bool) -> Result<quinn::ClientConfig, Http3Error> {
    let provider = Arc::new(rustls::crypto::aws_lc_rs::default_provider());
    let builder = rustls::ClientConfig::builder_with_provider(Arc::clone(&provider))
        .with_protocol_versions(&[&rustls::version::TLS13])
        .map_err(|err| Http3Error::InvalidRequest(format!("TLS 1.3 config error: {err}")))?;

    let mut tls_config = if insecure {
        builder
            .dangerous()
            .with_custom_certificate_verifier(Arc::new(SkipServerVerification::new(provider)))
            .with_no_client_auth()
    } else {
        let root_store =
            rustls::RootCertStore::from_iter(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
        builder
            .with_root_certificates(root_store)
            .with_no_client_auth()
    };
    tls_config.alpn_protocols = vec![HTTP3_ALPN.to_vec()];

    let quic_crypto = QuicClientConfig::try_from(tls_config)
        .map_err(|err| Http3Error::InvalidRequest(format!("QUIC TLS config error: {err}")))?;
    Ok(quinn::ClientConfig::new(Arc::new(quic_crypto)))
}

fn bind_addr_for(remote: SocketAddr) -> SocketAddr {
    match remote.ip() {
        IpAddr::V4(_) => SocketAddr::new(IpAddr::V4(Ipv4Addr::UNSPECIFIED), 0),
        IpAddr::V6(_) => SocketAddr::new(IpAddr::V6(Ipv6Addr::UNSPECIFIED), 0),
    }
}

async fn connect_quic(
    host: &str,
    port: u16,
    client_config: &quinn::ClientConfig,
    deadline: Instant,
) -> Result<(quinn::Endpoint, quinn::Connection, SocketAddr), Http3Error> {
    let addrs: Vec<SocketAddr> = timeout_at(deadline, tokio::net::lookup_host((host, port)))
        .await
        .map_err(|_| Http3Error::Timeout(format!("DNS lookup timed out for {host}:{port}")))?
        .map_err(|err| Http3Error::Connect(format!("DNS lookup failed for {host}:{port}: {err}")))?
        .collect();

    if addrs.is_empty() {
        return Err(Http3Error::Connect(format!(
            "no addresses resolved for {host}:{port}"
        )));
    }

    let mut last_err: Option<Http3Error> = None;
    for remote_addr in addrs {
        let bind_addr = bind_addr_for(remote_addr);
        let mut endpoint = match quinn::Endpoint::client(bind_addr) {
            Ok(ep) => ep,
            Err(err) => {
                last_err = Some(Http3Error::Connect(format!(
                    "UDP socket bind failed on {bind_addr}: {err}"
                )));
                continue;
            }
        };
        endpoint.set_default_client_config(client_config.clone());

        let connecting = match endpoint.connect(remote_addr, host) {
            Ok(c) => c,
            Err(err) => {
                last_err = Some(Http3Error::Connect(format!(
                    "QUIC connect initiation failed for {remote_addr}: {err}"
                )));
                continue;
            }
        };

        match timeout_at(deadline, connecting).await {
            Ok(Ok(conn)) => return Ok((endpoint, conn, remote_addr)),
            Ok(Err(err)) => {
                last_err = Some(Http3Error::Connect(format!(
                    "QUIC handshake failed for {remote_addr}: {err}"
                )));
            }
            Err(_) => {
                return Err(Http3Error::Timeout(format!(
                    "QUIC handshake timed out for {host}:{port}"
                )));
            }
        }
    }

    Err(last_err
        .unwrap_or_else(|| Http3Error::Connect(format!("QUIC connect failed for {host}:{port}"))))
}

fn build_h3_request(
    method: Method,
    url: &reqwest::Url,
    opts: &ParsedHttpOptions,
    body_payload: Option<&(Vec<u8>, String)>,
    strip_sensitive_headers: bool,
) -> Result<Request<()>, Http3Error> {
    let uri: Uri = url
        .as_str()
        .parse()
        .map_err(|err| Http3Error::InvalidRequest(format!("invalid URI: {err}")))?;

    let mut builder = Request::builder()
        .method(method)
        .uri(uri)
        .header(http::header::USER_AGENT, USER_AGENT);

    if let Some((bytes, ct)) = body_payload {
        builder = builder
            .header(http::header::CONTENT_TYPE, ct.as_str())
            .header(http::header::CONTENT_LENGTH, bytes.len());
    }

    for (name, val) in &opts.headers {
        if strip_sensitive_headers
            && (name.eq_ignore_ascii_case("authorization") || name.eq_ignore_ascii_case("cookie"))
        {
            continue;
        }
        let header_name = HeaderName::from_bytes(name.as_bytes()).map_err(|err| {
            Http3Error::InvalidRequest(format!("invalid header name '{name}': {err}"))
        })?;
        let header_val = HeaderValue::from_str(val).map_err(|err| {
            Http3Error::InvalidRequest(format!("invalid header value for '{name}': {err}"))
        })?;
        builder = builder.header(header_name, header_val);
    }

    builder
        .body(())
        .map_err(|err| Http3Error::InvalidRequest(format!("request build failed: {err}")))
}

async fn send_single_h3_hop(
    method: Method,
    url: &reqwest::Url,
    opts: &ParsedHttpOptions,
    body_payload: Option<&(Vec<u8>, String)>,
    client_config: &quinn::ClientConfig,
    strip_sensitive_headers: bool,
    deadline: Instant,
) -> Result<Http3Response, Http3Error> {
    if !url.scheme().eq_ignore_ascii_case("https") {
        return Err(Http3Error::Connect(format!(
            "non-HTTPS scheme '{}' requires TCP transport",
            url.scheme()
        )));
    }
    let host = url
        .host_str()
        .ok_or_else(|| Http3Error::InvalidRequest("missing host in URL".to_string()))?;
    let port = url.port_or_known_default().unwrap_or(443);

    let (endpoint, quinn_conn, remote_addr) =
        connect_quic(host, port, client_config, deadline).await?;

    let (mut driver, mut send_request) = timeout_at(
        deadline,
        h3::client::new(h3_quinn::Connection::new(quinn_conn)),
    )
    .await
    .map_err(|_| Http3Error::Timeout("HTTP/3 handshake timed out".to_string()))?
    .map_err(|err| Http3Error::Connect(format!("HTTP/3 init failed: {err}")))?;

    let driver_task = tokio::spawn(async move {
        let _ = std::future::poll_fn(|cx| driver.poll_close(cx)).await;
    });

    let request = build_h3_request(method, url, opts, body_payload, strip_sensitive_headers)?;

    let mut req_stream = timeout_at(deadline, send_request.send_request(request))
        .await
        .map_err(|_| Http3Error::Timeout("HTTP/3 send_request timed out".to_string()))?
        .map_err(|err| Http3Error::Protocol(format!("HTTP/3 send_request failed: {err}")))?;

    if let Some((bytes, _)) = body_payload
        && !bytes.is_empty()
    {
        timeout_at(
            deadline,
            req_stream.send_data(Bytes::copy_from_slice(bytes)),
        )
        .await
        .map_err(|_| Http3Error::Timeout("HTTP/3 body send timed out".to_string()))?
        .map_err(|err| Http3Error::Protocol(format!("HTTP/3 body send failed: {err}")))?;
    }

    timeout_at(deadline, req_stream.finish())
        .await
        .map_err(|_| Http3Error::Timeout("HTTP/3 finish timed out".to_string()))?
        .map_err(|err| Http3Error::Protocol(format!("HTTP/3 finish failed: {err}")))?;

    let response = timeout_at(deadline, req_stream.recv_response())
        .await
        .map_err(|_| Http3Error::Timeout("HTTP/3 response headers timed out".to_string()))?
        .map_err(|err| Http3Error::Protocol(format!("HTTP/3 recv_response failed: {err}")))?;

    Ok(Http3Response {
        status: response.status(),
        headers: response.headers().clone(),
        url: url.clone(),
        remote_addr: Some(remote_addr),
        body: Http3BodyStream {
            stream: req_stream,
            _send_request: send_request,
            driver_task,
            _endpoint: endpoint,
            deadline,
        },
    })
}

fn is_redirect_status(status: StatusCode) -> bool {
    matches!(
        status,
        StatusCode::MOVED_PERMANENTLY
            | StatusCode::FOUND
            | StatusCode::SEE_OTHER
            | StatusCode::TEMPORARY_REDIRECT
            | StatusCode::PERMANENT_REDIRECT
    )
}

/// HTTP/3 でリクエストを送信し、リダイレクトを追跡した最終レスポンスを返す。
pub(super) async fn send_http3_request(
    method: HttpMethod,
    url: &str,
    opts: &ParsedHttpOptions,
    body_payload: Option<&(Vec<u8>, String)>,
    redirect_urls: Arc<Mutex<Vec<String>>>,
    max_redirects: usize,
) -> Result<Http3Response, Http3Error> {
    let initial_url = reqwest::Url::parse(url)
        .map_err(|err| Http3Error::InvalidRequest(format!("invalid URL: {err}")))?;
    let initial_origin = initial_url.origin();
    let client_config = build_quic_client_config(opts.insecure)?;
    let deadline = Instant::now() + Duration::from_secs(opts.timeout_secs);

    let mut current_url = initial_url;
    let mut current_method = method.to_reqwest();
    let mut current_body = body_payload;
    let mut redirect_count = 0usize;

    loop {
        let strip_sensitive = current_url.origin() != initial_origin;
        let response = send_single_h3_hop(
            current_method.clone(),
            &current_url,
            opts,
            current_body,
            &client_config,
            strip_sensitive,
            deadline,
        )
        .await?;

        if !is_redirect_status(response.status) {
            return Ok(response);
        }

        let Some(location_val) = response
            .headers
            .get(http::header::LOCATION)
            .and_then(|v| v.to_str().ok())
        else {
            return Ok(response);
        };

        if redirect_count >= max_redirects {
            return Err(Http3Error::TooManyRedirects);
        }

        let next_url = current_url.join(location_val).map_err(|err| {
            Http3Error::Protocol(format!("invalid redirect Location '{location_val}': {err}"))
        })?;

        redirect_urls.lock().push(next_url.as_str().to_string());

        if response.status == StatusCode::SEE_OTHER
            || (matches!(
                response.status,
                StatusCode::MOVED_PERMANENTLY | StatusCode::FOUND
            ) && current_method == Method::POST)
        {
            current_method = Method::GET;
            current_body = None;
        }

        current_url = next_url;
        redirect_count += 1;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_quic_client_config_for_verified_and_insecure_modes() {
        assert!(build_quic_client_config(false).is_ok());
        assert!(build_quic_client_config(true).is_ok());
    }

    #[test]
    fn maps_http3_errors_to_expected_fallback_and_reasons() {
        let connect_err = Http3Error::Connect("refused".to_string());
        assert!(connect_err.should_fallback_to_tcp());
        assert_eq!(connect_err.reason(), "error");

        let timeout_err = Http3Error::Timeout("timed out".to_string());
        assert!(timeout_err.should_fallback_to_tcp());
        assert_eq!(timeout_err.reason(), "timeout");

        let redirect_err = Http3Error::TooManyRedirects;
        assert!(!redirect_err.should_fallback_to_tcp());
        assert_eq!(redirect_err.reason(), "toomanyredirect");

        let invalid_err = Http3Error::InvalidRequest("bad url".to_string());
        assert!(!invalid_err.should_fallback_to_tcp());
        assert_eq!(invalid_err.reason(), "paramerror");
    }

    #[test]
    fn strips_sensitive_headers_only_on_cross_origin_redirects() {
        let mut opts = ParsedHttpOptions::parse(&[]);
        opts.headers = vec![
            ("Authorization".to_string(), "Bearer secret".to_string()),
            ("Cookie".to_string(), "sid=123".to_string()),
            ("X-Custom".to_string(), "keep".to_string()),
        ];
        let url = reqwest::Url::parse("https://example.com/test").expect("valid test URL");

        let same_origin = build_h3_request(Method::GET, &url, &opts, None, false)
            .expect("same-origin request builds");
        assert!(same_origin.headers().contains_key("authorization"));
        assert!(same_origin.headers().contains_key("cookie"));
        assert!(same_origin.headers().contains_key("x-custom"));

        let cross_origin = build_h3_request(Method::GET, &url, &opts, None, true)
            .expect("cross-origin request builds");
        assert!(!cross_origin.headers().contains_key("authorization"));
        assert!(!cross_origin.headers().contains_key("cookie"));
        assert!(cross_origin.headers().contains_key("x-custom"));
    }
}
