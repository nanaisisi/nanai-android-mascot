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
use std::collections::HashSet;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::sync::{Arc, OnceLock};
use std::time::Duration;
use thiserror::Error;
use tokio::time::{Instant, timeout_at};

const USER_AGENT: &str = "NanaiAndroidMascot/1.0 (SSP Compatible)";
const HTTP3_ALPN: &[u8] = b"h3";

/// UDP 遮断環境でリクエスト全体のタイムアウトを消費しきらないための QUIC 接続上限。
const MAX_QUIC_CONNECT_TIMEOUT: Duration = Duration::from_secs(4);

/// 複数 IP（IPv6 + IPv4 等）を順に試す際の 1 アドレスあたり最小接続予算。
const MIN_ADDR_CONNECT_TIMEOUT: Duration = Duration::from_millis(500);

/// クロスオリジンリダイレクト時の機密ヘッダ（`Authorization` / `Cookie`）扱い。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum SensitiveHeaders {
    Keep,
    Strip,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum TlsVerification {
    Verify,
    Insecure,
}

impl TlsVerification {
    fn from_insecure_flag(insecure: bool) -> Self {
        if insecure {
            Self::Insecure
        } else {
            Self::Verify
        }
    }
}

/// HTTP/3 試行の最終結果。
pub(super) enum Http3Outcome {
    /// HTTP/3 で最終レスポンスを受信した。
    Response(Box<Http3Response>),
    /// 送信前（接続確立前または非 HTTPS リダイレクト等）で HTTP/3 を継続できないため TCP へ引き継ぐ。
    FallbackToTcp(TcpFallback),
}

/// HTTP/3 から TCP (`reqwest`) へ安全に引き継ぐためのリクエスト状態。
#[derive(Debug, Clone)]
pub(super) struct TcpFallback {
    /// TCP 側で送信する対象 URL（0 ホップ目なら元 URL、リダイレクト後なら遷移先 URL）。
    pub url: String,
    /// TCP 側で送信する HTTP メソッド（301/302/303 変換後を保持）。
    pub method: Method,
    /// 元のリクエストボディを送信するかどうか（POST→GET 変換後は `false`）。
    pub send_body: bool,
    /// クロスオリジン遷移済みのため機密ヘッダを除外すべきかどうか。
    pub sensitive_headers: SensitiveHeaders,
    /// TCP 側で残っているリダイレクト許容回数。
    pub remaining_redirects: usize,
    /// QUIC 接続失敗によりブラックリスト登録すべき HTTPS エンドポイント。
    pub blocked_endpoint: Option<(String, u16)>,
    /// デバッグログ用のフォールバック理由。
    pub reason: String,
}

/// `send_http3_request` への入力パラメータ。
pub(super) struct Http3RequestParams<'a> {
    pub method: HttpMethod,
    pub url: &'a str,
    pub opts: &'a ParsedHttpOptions,
    pub body_payload: Option<&'a (Vec<u8>, String)>,
    pub redirect_urls: Arc<Mutex<Vec<String>>>,
    pub max_redirects: usize,
    pub blocked_endpoints: &'a Mutex<HashSet<(String, u16)>>,
}

/// HTTP/3 トランスポート固有のエラー種別。
#[derive(Debug, Error)]
pub(super) enum Http3Error {
    /// リクエスト送信前の接続確立失敗（TCP フォールバック対象）。
    #[error("HTTP/3 connection failed: {0}")]
    Connect(String),
    /// リクエスト送信前の接続タイムアウト（TCP フォールバック対象）。
    #[error("HTTP/3 connection timed out: {0}")]
    ConnectTimeout(String),
    /// リクエスト送信開始後のタイムアウト（二重送信防止のためフォールバックしない）。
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
    /// リクエスト送信前の失敗であり、安全に TCP へフォールバックできるか判定する。
    pub(super) fn is_pre_send_fallback(&self) -> bool {
        matches!(self, Self::Connect(_) | Self::ConnectTimeout(_))
    }

    /// SHIORI の失敗イベント理由文字列へ変換する。
    pub(super) fn reason(&self) -> &'static str {
        match self {
            Self::ConnectTimeout(_) | Self::Timeout(_) => "timeout",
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

fn build_quic_client_config(mode: TlsVerification) -> Result<quinn::ClientConfig, String> {
    let provider = Arc::new(rustls::crypto::aws_lc_rs::default_provider());
    let builder = rustls::ClientConfig::builder_with_provider(Arc::clone(&provider))
        .with_protocol_versions(&[&rustls::version::TLS13])
        .map_err(|err| format!("TLS 1.3 config error: {err}"))?;

    let mut tls_config = match mode {
        TlsVerification::Insecure => builder
            .dangerous()
            .with_custom_certificate_verifier(Arc::new(SkipServerVerification::new(provider)))
            .with_no_client_auth(),
        TlsVerification::Verify => {
            let root_store =
                rustls::RootCertStore::from_iter(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
            builder
                .with_root_certificates(root_store)
                .with_no_client_auth()
        }
    };
    tls_config.alpn_protocols = vec![HTTP3_ALPN.to_vec()];

    let quic_crypto = QuicClientConfig::try_from(tls_config)
        .map_err(|err| format!("QUIC TLS config error: {err}"))?;
    Ok(quinn::ClientConfig::new(Arc::new(quic_crypto)))
}

fn cached_quic_client_config(mode: TlsVerification) -> Result<quinn::ClientConfig, Http3Error> {
    static VERIFIED_CONFIG: OnceLock<Result<quinn::ClientConfig, String>> = OnceLock::new();
    static INSECURE_CONFIG: OnceLock<Result<quinn::ClientConfig, String>> = OnceLock::new();

    let cell = match mode {
        TlsVerification::Verify => &VERIFIED_CONFIG,
        TlsVerification::Insecure => &INSECURE_CONFIG,
    };

    cell.get_or_init(|| build_quic_client_config(mode))
        .clone()
        .map_err(Http3Error::InvalidRequest)
}

fn bind_addr_for(remote: SocketAddr) -> SocketAddr {
    match remote.ip() {
        IpAddr::V4(_) => SocketAddr::new(IpAddr::V4(Ipv4Addr::UNSPECIFIED), 0),
        IpAddr::V6(_) => SocketAddr::new(IpAddr::V6(Ipv6Addr::UNSPECIFIED), 0),
    }
}

/// リクエスト全体のタイムアウトから、QUIC 接続確立に割く上限時間を算出する。
fn quic_connect_budget(total_timeout: Duration) -> Duration {
    let half = total_timeout / 2;
    if half.is_zero() {
        total_timeout
    } else {
        half.min(MAX_QUIC_CONNECT_TIMEOUT)
    }
}

/// IPv6 無応答時に IPv4 が後回しにならないよう、アドレス族を交互に並べ替える。
fn interleave_ip_families(addrs: Vec<SocketAddr>) -> Vec<SocketAddr> {
    let mut v6 = Vec::new();
    let mut v4 = Vec::new();
    for addr in addrs {
        if addr.is_ipv6() {
            v6.push(addr);
        } else {
            v4.push(addr);
        }
    }

    let mut ordered = Vec::with_capacity(v6.len() + v4.len());
    let mut v6_iter = v6.into_iter();
    let mut v4_iter = v4.into_iter();
    loop {
        match (v6_iter.next(), v4_iter.next()) {
            (Some(a), Some(b)) => {
                ordered.push(a);
                ordered.push(b);
            }
            (Some(a), None) => {
                ordered.push(a);
                ordered.extend(v6_iter);
                break;
            }
            (None, Some(b)) => {
                ordered.push(b);
                ordered.extend(v4_iter);
                break;
            }
            (None, None) => break,
        }
    }
    ordered
}

/// 残りアドレス数に応じて 1 アドレスあたりのハンドシェイク期限を算出する。
fn per_addr_deadline(connect_deadline: Instant, now: Instant, remaining_addrs: usize) -> Instant {
    let remaining = connect_deadline.saturating_duration_since(now);
    let divisor = u32::try_from(remaining_addrs.max(1)).unwrap_or(u32::MAX);
    let share = remaining / divisor;
    now + share.max(MIN_ADDR_CONNECT_TIMEOUT).min(remaining)
}

async fn connect_quic(
    host: &str,
    port: u16,
    client_config: &quinn::ClientConfig,
    connect_deadline: Instant,
) -> Result<(quinn::Endpoint, quinn::Connection, SocketAddr), Http3Error> {
    let raw_addrs: Vec<SocketAddr> =
        timeout_at(connect_deadline, tokio::net::lookup_host((host, port)))
            .await
            .map_err(|_| {
                Http3Error::ConnectTimeout(format!("DNS lookup timed out for {host}:{port}"))
            })?
            .map_err(|err| {
                Http3Error::Connect(format!("DNS lookup failed for {host}:{port}: {err}"))
            })?
            .collect();

    if raw_addrs.is_empty() {
        return Err(Http3Error::Connect(format!(
            "no addresses resolved for {host}:{port}"
        )));
    }

    let addrs = interleave_ip_families(raw_addrs);
    let mut last_err: Option<Http3Error> = None;

    for (idx, remote_addr) in addrs.iter().copied().enumerate() {
        let now = Instant::now();
        if now >= connect_deadline {
            break;
        }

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

        let addr_deadline = per_addr_deadline(connect_deadline, now, addrs.len() - idx);
        match timeout_at(addr_deadline, connecting).await {
            Ok(Ok(conn)) => return Ok((endpoint, conn, remote_addr)),
            Ok(Err(err)) => {
                last_err = Some(Http3Error::Connect(format!(
                    "QUIC handshake failed for {remote_addr}: {err}"
                )));
            }
            Err(_) => {
                last_err = Some(Http3Error::ConnectTimeout(format!(
                    "QUIC handshake timed out for {remote_addr}"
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
    sensitive_headers: SensitiveHeaders,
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
        if sensitive_headers == SensitiveHeaders::Strip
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

struct HopRequest<'a> {
    method: Method,
    url: &'a reqwest::Url,
    host: &'a str,
    port: u16,
    opts: &'a ParsedHttpOptions,
    body_payload: Option<&'a (Vec<u8>, String)>,
    sensitive_headers: SensitiveHeaders,
}

async fn send_single_h3_hop(
    hop: &HopRequest<'_>,
    client_config: &quinn::ClientConfig,
    connect_budget: Duration,
    request_deadline: Instant,
) -> Result<Http3Response, Http3Error> {
    // 接続確立前にリクエスト生成を検証し、不正ヘッダ等で無駄な UDP ハンドシェイクを行わない。
    let request = build_h3_request(
        hop.method.clone(),
        hop.url,
        hop.opts,
        hop.body_payload,
        hop.sensitive_headers,
    )?;

    let connect_deadline = request_deadline.min(Instant::now() + connect_budget);
    let (endpoint, quinn_conn, remote_addr) =
        connect_quic(hop.host, hop.port, client_config, connect_deadline).await?;

    let (mut driver, mut send_request) = timeout_at(
        connect_deadline,
        h3::client::new(h3_quinn::Connection::new(quinn_conn)),
    )
    .await
    .map_err(|_| Http3Error::ConnectTimeout("HTTP/3 handshake timed out".to_string()))?
    .map_err(|err| Http3Error::Connect(format!("HTTP/3 init failed: {err}")))?;

    let driver_task = tokio::spawn(async move {
        let _ = std::future::poll_fn(|cx| driver.poll_close(cx)).await;
    });

    let mut req_stream = timeout_at(request_deadline, send_request.send_request(request))
        .await
        .map_err(|_| Http3Error::Timeout("HTTP/3 send_request timed out".to_string()))?
        .map_err(|err| Http3Error::Protocol(format!("HTTP/3 send_request failed: {err}")))?;

    if let Some((bytes, _)) = hop.body_payload
        && !bytes.is_empty()
    {
        timeout_at(
            request_deadline,
            req_stream.send_data(Bytes::copy_from_slice(bytes)),
        )
        .await
        .map_err(|_| Http3Error::Timeout("HTTP/3 body send timed out".to_string()))?
        .map_err(|err| Http3Error::Protocol(format!("HTTP/3 body send failed: {err}")))?;
    }

    timeout_at(request_deadline, req_stream.finish())
        .await
        .map_err(|_| Http3Error::Timeout("HTTP/3 finish timed out".to_string()))?
        .map_err(|err| Http3Error::Protocol(format!("HTTP/3 finish failed: {err}")))?;

    let response = timeout_at(request_deadline, req_stream.recv_response())
        .await
        .map_err(|_| Http3Error::Timeout("HTTP/3 response headers timed out".to_string()))?
        .map_err(|err| Http3Error::Protocol(format!("HTTP/3 recv_response failed: {err}")))?;

    Ok(Http3Response {
        status: response.status(),
        headers: response.headers().clone(),
        url: hop.url.clone(),
        remote_addr: Some(remote_addr),
        body: Http3BodyStream {
            stream: req_stream,
            _send_request: send_request,
            driver_task,
            _endpoint: endpoint,
            deadline: request_deadline,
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

/// HTTP/3 でリクエストを送信し、リダイレクトを追跡した最終レスポンスまたは TCP 引き継ぎ情報を返す。
pub(super) async fn send_http3_request(
    params: Http3RequestParams<'_>,
) -> Result<Http3Outcome, Http3Error> {
    let initial_url = reqwest::Url::parse(params.url)
        .map_err(|err| Http3Error::InvalidRequest(format!("invalid URL: {err}")))?;
    let initial_origin = initial_url.origin();
    let client_config =
        cached_quic_client_config(TlsVerification::from_insecure_flag(params.opts.insecure))?;
    let total_timeout = Duration::from_secs(params.opts.timeout_secs);
    let connect_budget = quic_connect_budget(total_timeout);
    let request_deadline = Instant::now() + total_timeout;

    let mut current_url = initial_url;
    let mut current_method = params.method.to_reqwest();
    let mut current_body = params.body_payload;
    let mut redirect_count = 0usize;

    loop {
        let sensitive_headers = if current_url.origin() == initial_origin {
            SensitiveHeaders::Keep
        } else {
            SensitiveHeaders::Strip
        };
        let remaining_redirects = params.max_redirects.saturating_sub(redirect_count);

        if !current_url.scheme().eq_ignore_ascii_case("https") {
            return Ok(Http3Outcome::FallbackToTcp(TcpFallback {
                url: current_url.as_str().to_string(),
                method: current_method,
                send_body: current_body.is_some(),
                sensitive_headers,
                remaining_redirects,
                blocked_endpoint: None,
                reason: format!(
                    "non-HTTPS scheme '{}' requires TCP transport",
                    current_url.scheme()
                ),
            }));
        }

        let host = current_url
            .host_str()
            .ok_or_else(|| Http3Error::InvalidRequest("missing host in URL".to_string()))?;
        let port = current_url.port_or_known_default().unwrap_or(443);
        let endpoint_key = (host.to_ascii_lowercase(), port);

        let is_blocked = params.blocked_endpoints.lock().contains(&endpoint_key);
        if is_blocked {
            return Ok(Http3Outcome::FallbackToTcp(TcpFallback {
                url: current_url.as_str().to_string(),
                method: current_method,
                send_body: current_body.is_some(),
                sensitive_headers,
                remaining_redirects,
                blocked_endpoint: None,
                reason: format!(
                    "HTTP/3 previously failed for {}:{}",
                    endpoint_key.0, endpoint_key.1
                ),
            }));
        }

        let hop = HopRequest {
            method: current_method.clone(),
            url: &current_url,
            host,
            port,
            opts: params.opts,
            body_payload: current_body,
            sensitive_headers,
        };

        let response = match send_single_h3_hop(
            &hop,
            &client_config,
            connect_budget,
            request_deadline,
        )
        .await
        {
            Ok(resp) => resp,
            Err(err) if err.is_pre_send_fallback() => {
                return Ok(Http3Outcome::FallbackToTcp(TcpFallback {
                    url: current_url.as_str().to_string(),
                    method: current_method,
                    send_body: current_body.is_some(),
                    sensitive_headers,
                    remaining_redirects,
                    blocked_endpoint: Some(endpoint_key),
                    reason: err.to_string(),
                }));
            }
            Err(err) => return Err(err),
        };

        if !is_redirect_status(response.status) {
            return Ok(Http3Outcome::Response(Box::new(response)));
        }

        let Some(location_val) = response
            .headers
            .get(http::header::LOCATION)
            .and_then(|v| v.to_str().ok())
        else {
            return Ok(Http3Outcome::Response(Box::new(response)));
        };

        if redirect_count >= params.max_redirects {
            return Err(Http3Error::TooManyRedirects);
        }

        let next_url = current_url.join(location_val).map_err(|err| {
            Http3Error::Protocol(format!("invalid redirect Location '{location_val}': {err}"))
        })?;

        params
            .redirect_urls
            .lock()
            .push(next_url.as_str().to_string());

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
    fn caches_quic_client_config_for_verified_and_insecure_modes() {
        assert!(cached_quic_client_config(TlsVerification::Verify).is_ok());
        assert!(cached_quic_client_config(TlsVerification::Insecure).is_ok());
    }

    #[test]
    fn distinguishes_pre_send_fallback_from_post_send_timeout() {
        let connect_err = Http3Error::Connect("refused".to_string());
        assert!(connect_err.is_pre_send_fallback());
        assert_eq!(connect_err.reason(), "error");

        let connect_timeout = Http3Error::ConnectTimeout("handshake timed out".to_string());
        assert!(connect_timeout.is_pre_send_fallback());
        assert_eq!(connect_timeout.reason(), "timeout");

        let post_send_timeout = Http3Error::Timeout("response timed out".to_string());
        assert!(!post_send_timeout.is_pre_send_fallback());
        assert_eq!(post_send_timeout.reason(), "timeout");

        let redirect_err = Http3Error::TooManyRedirects;
        assert!(!redirect_err.is_pre_send_fallback());
        assert_eq!(redirect_err.reason(), "toomanyredirect");

        let invalid_err = Http3Error::InvalidRequest("bad url".to_string());
        assert!(!invalid_err.is_pre_send_fallback());
        assert_eq!(invalid_err.reason(), "paramerror");
    }

    #[test]
    fn caps_quic_connect_budget_to_leave_room_for_tcp_fallback() {
        assert_eq!(
            quic_connect_budget(Duration::from_secs(30)),
            MAX_QUIC_CONNECT_TIMEOUT
        );
        assert_eq!(
            quic_connect_budget(Duration::from_secs(4)),
            Duration::from_secs(2)
        );
        assert_eq!(
            quic_connect_budget(Duration::from_secs(1)),
            Duration::from_millis(500)
        );
    }

    #[test]
    fn interleaves_ipv6_and_ipv4_addresses_for_fallback() {
        let v6_a: SocketAddr = "[2001:db8::1]:443".parse().expect("valid v6");
        let v6_b: SocketAddr = "[2001:db8::2]:443".parse().expect("valid v6");
        let v4_a: SocketAddr = "192.0.2.1:443".parse().expect("valid v4");

        let ordered = interleave_ip_families(vec![v6_a, v6_b, v4_a]);
        assert_eq!(ordered, vec![v6_a, v4_a, v6_b]);
    }

    #[test]
    fn splits_per_address_deadline_across_multiple_candidates() {
        let now = Instant::now();
        let connect_deadline = now + Duration::from_secs(4);

        let first = per_addr_deadline(connect_deadline, now, 2);
        assert_eq!(first.duration_since(now), Duration::from_secs(2));

        let single = per_addr_deadline(connect_deadline, now, 1);
        assert_eq!(single.duration_since(now), Duration::from_secs(4));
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

        let same_origin = build_h3_request(Method::GET, &url, &opts, None, SensitiveHeaders::Keep)
            .expect("same-origin request builds");
        assert!(same_origin.headers().contains_key("authorization"));
        assert!(same_origin.headers().contains_key("cookie"));
        assert!(same_origin.headers().contains_key("x-custom"));

        let cross_origin =
            build_h3_request(Method::GET, &url, &opts, None, SensitiveHeaders::Strip)
                .expect("cross-origin request builds");
        assert!(!cross_origin.headers().contains_key("authorization"));
        assert!(!cross_origin.headers().contains_key("cookie"));
        assert!(cross_origin.headers().contains_key("x-custom"));
    }
}
