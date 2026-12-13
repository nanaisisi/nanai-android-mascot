//! `\![execute,http-*]` コマンドのオプション解析モジュール。

use std::fmt;

/// `\![execute,http-*]` で利用可能な HTTP メソッド。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HttpMethod {
    Get,
    Post,
    Put,
    Head,
    Delete,
    Patch,
    Options,
}

impl HttpMethod {
    /// サブコマンド名（`http-get` や `get` 等）から `HttpMethod` を解決する。
    pub fn parse_subcommand(raw: &str) -> Option<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "http-get" | "get" | "download" => Some(Self::Get),
            "http-post" | "post" | "upload" => Some(Self::Post),
            "http-put" | "put" => Some(Self::Put),
            "http-head" | "head" => Some(Self::Head),
            "http-delete" | "delete" => Some(Self::Delete),
            "http-patch" | "patch" => Some(Self::Patch),
            "http-options" | "options" => Some(Self::Options),
            _ => None,
        }
    }

    /// `Reference0` に格納する小文字メソッド名。
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Get => "get",
            Self::Post => "post",
            Self::Put => "put",
            Self::Head => "head",
            Self::Delete => "delete",
            Self::Patch => "patch",
            Self::Options => "options",
        }
    }

    /// `reqwest::Method` へ変換する。
    pub fn to_reqwest(self) -> reqwest::Method {
        match self {
            Self::Get => reqwest::Method::GET,
            Self::Post => reqwest::Method::POST,
            Self::Put => reqwest::Method::PUT,
            Self::Head => reqwest::Method::HEAD,
            Self::Delete => reqwest::Method::DELETE,
            Self::Patch => reqwest::Method::PATCH,
            Self::Options => reqwest::Method::OPTIONS,
        }
    }
}

impl fmt::Display for HttpMethod {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

/// レスポンス本文の格納先。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ResponseTarget {
    /// `<ghost>/ghost/master/var/<file>` へ保存する（`None` の場合は URL からファイル名を決定）。
    File(Option<String>),
    /// メモリ上へ展開し `Reference3` へ格納する（指定文字コードでデコード、既定 UTF-8）。
    Memory { charset: String },
}

/// ストリーミング受信モード。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StreamingMode {
    Auto,
    Sse,
    Text,
}

/// `--async` / `--sync` の実行モード。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ExecutionMode {
    Async,
    Sync,
}

/// 解決済みの SHIORI イベント名一覧（`OnExecuteHTTPInfo` は常に固定名）。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ResolvedEventNames {
    pub complete: String,
    pub failure: String,
    pub progress: String,
    pub streaming: String,
    pub info: &'static str,
}

impl ResolvedEventNames {
    pub fn from_async_id(async_id: &str) -> Self {
        if async_id.starts_with("On") {
            Self {
                complete: async_id.to_string(),
                failure: format!("{async_id}Failure"),
                progress: format!("{async_id}Progress"),
                streaming: format!("{async_id}Streaming"),
                info: "OnExecuteHTTPInfo",
            }
        } else {
            Self {
                complete: "OnExecuteHTTPComplete".to_string(),
                failure: "OnExecuteHTTPFailure".to_string(),
                progress: "OnExecuteHTTPProgress".to_string(),
                streaming: "OnExecuteHTTPStreaming".to_string(),
                info: "OnExecuteHTTPInfo",
            }
        }
    }
}

/// 解析済み `\![execute,http-*]` オプション群。
#[derive(Debug, Clone)]
pub struct ParsedHttpOptions {
    pub async_id: String,
    pub execution_mode: ExecutionMode,
    pub target: ResponseTarget,
    pub headers: Vec<(String, String)>,
    pub content_type: Option<String>,
    pub params: Vec<String>,
    pub param_charset: String,
    pub param_input_file: Option<String>,
    pub timeout_secs: u64,
    pub insecure: bool,
    pub http3: bool,
    pub info: bool,
    pub keep_error_body: bool,
    pub progress_notify: bool,
    pub streaming: Option<StreamingMode>,
    pub log_file: Option<String>,
    pub nodescript: bool,
}

const DEFAULT_TIMEOUT_SECS: u64 = 60;
const MAX_TIMEOUT_SECS: u64 = 300;

impl Default for ParsedHttpOptions {
    fn default() -> Self {
        Self {
            async_id: String::new(),
            execution_mode: ExecutionMode::Async,
            target: ResponseTarget::File(None),
            headers: Vec::new(),
            content_type: None,
            params: Vec::new(),
            param_charset: "UTF-8".to_string(),
            param_input_file: None,
            timeout_secs: DEFAULT_TIMEOUT_SECS,
            insecure: false,
            http3: false,
            info: false,
            keep_error_body: false,
            progress_notify: false,
            streaming: None,
            log_file: None,
            nodescript: false,
        }
    }
}

impl ParsedHttpOptions {
    /// オプション文字列スライスを解析する。
    pub fn parse(raw_options: &[String]) -> Self {
        let mut opts = Self::default();

        for raw in raw_options {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                continue;
            }
            if !trimmed.starts_with("--") {
                // 旧形式 `\![execute,http-post,URL,パラメータ]` の位置引数を --param として扱う
                opts.params.push(trimmed.to_string());
                continue;
            }

            if let Some(val) = trimmed.strip_prefix("--accept=") {
                opts.headers.push(("Accept".to_string(), val.to_string()));
            } else if let Some(val) = trimmed.strip_prefix("--accept-language=") {
                opts.headers
                    .push(("Accept-Language".to_string(), val.to_string()));
            } else if trimmed == "--async" {
                opts.execution_mode = ExecutionMode::Async;
                opts.async_id.clear();
            } else if let Some(val) = trimmed.strip_prefix("--async=") {
                opts.execution_mode = ExecutionMode::Async;
                opts.async_id = val.trim().to_string();
            } else if trimmed == "--sync" {
                opts.execution_mode = ExecutionMode::Sync;
                opts.async_id.clear();
            } else if let Some(val) = trimmed.strip_prefix("--sync=") {
                opts.execution_mode = ExecutionMode::Sync;
                opts.async_id = val.trim().to_string();
            } else if let Some(val) = trimmed.strip_prefix("--authorization=") {
                opts.headers
                    .push(("Authorization".to_string(), val.to_string()));
            } else if let Some(val) = trimmed.strip_prefix("--cookie=") {
                opts.headers.push(("Cookie".to_string(), val.to_string()));
            } else if let Some(val) = trimmed.strip_prefix("--content-type=") {
                opts.content_type = Some(val.trim().to_string());
            } else if let Some(val) = trimmed.strip_prefix("--file=") {
                opts.target = ResponseTarget::File(Some(val.trim().to_string()));
            } else if let Some(val) = trimmed.strip_prefix("--header=") {
                if let Some((name, value)) = val.split_once(':') {
                    let k = name.trim();
                    if !k.is_empty() {
                        opts.headers
                            .push((k.to_string(), value.trim_start().to_string()));
                    }
                }
            } else if trimmed == "--http3" {
                opts.http3 = true;
            } else if trimmed == "--info" {
                opts.info = true;
            } else if trimmed == "--insecure" {
                opts.insecure = true;
            } else if trimmed == "--keep-error-body" {
                opts.keep_error_body = true;
            } else if let Some(val) = trimmed.strip_prefix("--log=") {
                let name = val.trim();
                if !name.is_empty() {
                    opts.log_file = Some(name.to_string());
                }
            } else if trimmed == "--nodescript" {
                opts.nodescript = true;
            } else if trimmed == "--nofile" {
                opts.target = ResponseTarget::Memory {
                    charset: "UTF-8".to_string(),
                };
            } else if let Some(val) = trimmed.strip_prefix("--nofile=") {
                let cs = val.trim();
                opts.target = ResponseTarget::Memory {
                    charset: if cs.is_empty() {
                        "UTF-8".to_string()
                    } else {
                        cs.to_string()
                    },
                };
            } else if trimmed == "--no-cache" {
                opts.headers
                    .push(("Cache-Control".to_string(), "no-cache".to_string()));
            } else if let Some(val) = trimmed.strip_prefix("--param=") {
                opts.params.push(val.to_string());
            } else if let Some(val) = trimmed.strip_prefix("--param-charset=") {
                let cs = val.trim();
                if !cs.is_empty() {
                    opts.param_charset = cs.to_string();
                }
            } else if let Some(val) = trimmed.strip_prefix("--param-input-file=") {
                let path = val.trim();
                if !path.is_empty() {
                    opts.param_input_file = Some(path.to_string());
                }
            } else if trimmed == "--progress-notify" {
                opts.progress_notify = true;
            } else if trimmed == "--streaming" {
                opts.streaming = Some(StreamingMode::Auto);
            } else if let Some(val) = trimmed.strip_prefix("--streaming=") {
                opts.streaming = Some(match val.trim().to_ascii_lowercase().as_str() {
                    "sse" => StreamingMode::Sse,
                    "text" => StreamingMode::Text,
                    _ => StreamingMode::Auto,
                });
            } else if let Some(val) = trimmed.strip_prefix("--timeout=")
                && let Ok(secs) = val.trim().parse::<u64>()
            {
                opts.timeout_secs = secs.clamp(1, MAX_TIMEOUT_SECS);
            }
        }

        opts
    }

    pub fn event_names(&self) -> ResolvedEventNames {
        ResolvedEventNames::from_async_id(&self.async_id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_on_prefixed_async_id_and_keeps_info_fixed() {
        let names = ResolvedEventNames::from_async_id("OnExample");
        assert_eq!(names.complete, "OnExample");
        assert_eq!(names.failure, "OnExampleFailure");
        assert_eq!(names.progress, "OnExampleProgress");
        assert_eq!(names.streaming, "OnExampleStreaming");
        assert_eq!(names.info, "OnExecuteHTTPInfo");
    }

    #[test]
    fn resolves_non_on_async_id_to_default_events() {
        let names = ResolvedEventNames::from_async_id("my_task");
        assert_eq!(names.complete, "OnExecuteHTTPComplete");
        assert_eq!(names.failure, "OnExecuteHTTPFailure");
        assert_eq!(names.progress, "OnExecuteHTTPProgress");
        assert_eq!(names.streaming, "OnExecuteHTTPStreaming");
        assert_eq!(names.info, "OnExecuteHTTPInfo");
    }

    #[test]
    fn parses_all_documented_options() {
        let opts = ParsedHttpOptions::parse(&[
            "--async=OnFetch".into(),
            "--info".into(),
            "--http3".into(),
            "--keep-error-body".into(),
            "--insecure".into(),
            "--no-cache".into(),
            "--nofile=Shift_JIS".into(),
            "--timeout=999".into(),
            "--param=a=1".into(),
            "--param=b=2".into(),
            "--header=X-Custom: val:1".into(),
        ]);
        assert_eq!(opts.async_id, "OnFetch");
        assert_eq!(opts.execution_mode, ExecutionMode::Async);
        assert!(opts.info);
        assert!(opts.http3);
        assert!(opts.keep_error_body);
        assert!(opts.insecure);
        assert_eq!(opts.timeout_secs, 300);
        assert_eq!(
            opts.target,
            ResponseTarget::Memory {
                charset: "Shift_JIS".into()
            }
        );
        assert_eq!(opts.params, vec!["a=1", "b=2"]);
        assert!(
            opts.headers
                .contains(&("Cache-Control".into(), "no-cache".into()))
        );
        assert!(opts.headers.contains(&("X-Custom".into(), "val:1".into())));
    }
}
