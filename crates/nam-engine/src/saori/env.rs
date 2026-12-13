//! SAORI execution environment, error types, and call/result abstractions.

use super::codec::SaoriResponse;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

/// Version string returned for `GET Version SAORI/1.0` on built-in/compat modules.
pub const INTERNAL_VERSION_RESULT: &str = "Nanai Internal";

/// Maximum byte buffer allowed for internal_data / internal_file operations (8 MiB).
pub const MAX_SAORI_BYTES: usize = 8 * 1024 * 1024;

/// Error returned by a SAORI module.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SaoriError {
    pub code: u16,
    pub description: String,
}

impl SaoriError {
    pub fn bad(description: impl Into<String>) -> Self {
        Self {
            code: 400,
            description: description.into(),
        }
    }

    pub fn fail(description: impl Into<String>) -> Self {
        Self {
            code: 500,
            description: description.into(),
        }
    }

    pub fn into_response(self) -> SaoriResponse {
        SaoriResponse::error(self.code, self.description)
    }
}

/// Result returned by a SAORI function (`Result` + `Value0..N`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SaoriResult {
    pub result: String,
    pub values: Vec<String>,
}

impl SaoriResult {
    pub fn new(result: impl Into<String>) -> Self {
        Self {
            result: result.into(),
            values: Vec::new(),
        }
    }

    pub fn with_values(result: impl Into<String>, values: Vec<String>) -> Self {
        Self {
            result: result.into(),
            values,
        }
    }

    pub fn bool(b: bool) -> Self {
        Self::new(if b { "1" } else { "0" })
    }

    pub fn list(items: Vec<String>) -> Self {
        Self {
            result: items.join(","),
            values: items,
        }
    }

    pub fn into_response(self) -> SaoriResponse {
        if self.result.is_empty() && self.values.is_empty() {
            SaoriResponse::no_content()
        } else {
            SaoriResponse::ok_values(self.result, self.values)
        }
    }
}

/// Device metadata exposed to `saori_cpuid`.
#[derive(Debug, Clone, Default)]
pub struct SaoriDeviceInfo {
    pub os_name: String,
    pub os_version: String,
    pub cpu_vendor: String,
    pub cpu_brand: String,
    pub cpu_cores: usize,
    pub cpu_clock_mhz: u64,
    pub cpu_features: String,
    pub mem_total_mb: u64,
    pub mem_free_mb: u64,
}

/// Platform environment abstraction used by built-in and compatibility SAORI modules.
pub trait SaoriEnv: Send + Sync {
    /// Ghost root directory (sandbox boundary for `internal_file`).
    fn ghost_root(&self) -> Option<&Path> {
        None
    }

    /// Ghost master directory (`ghost/master`).
    fn ghost_master(&self) -> Option<&Path> {
        None
    }

    /// Current Unix epoch time in milliseconds.
    fn now_ms(&self) -> i64 {
        let dur = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default();
        dur.as_millis() as i64
    }

    /// Fills `buf` with pseudo-random or OS-random bytes.
    fn random_bytes(&self, buf: &mut [u8]) {
        // Fallback deterministic-free PRNG seeded from time & address entropy;
        // platform implementations (TauriSaoriEnv) may override with OS CSPRNG.
        let mut seed = self.now_ms() as u64 ^ (buf.as_ptr() as usize as u64);
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .subsec_nanos() as u64;
        seed ^= nanos.wrapping_mul(0x9E37_79B9_7F4A_7C15);
        for chunk in buf.chunks_mut(8) {
            seed ^= seed << 13;
            seed ^= seed >> 7;
            seed ^= seed << 17;
            let bytes = seed.to_le_bytes();
            chunk.copy_from_slice(&bytes[..chunk.len()]);
        }
    }

    /// Encrypts/protects data with a device-local key (`internal_crypto.Protect`).
    fn protect(&self, data: &[u8]) -> Result<Vec<u8>, SaoriError> {
        // Default XOR-obfuscated envelope for headless/test environments.
        let key = b"nanai-saori-default-protect-key!";
        Ok(data
            .iter()
            .enumerate()
            .map(|(i, b)| b ^ key[i % key.len()])
            .collect())
    }

    /// Decrypts data protected by `protect` (`internal_crypto.Unprotect`).
    fn unprotect(&self, data: &[u8]) -> Result<Vec<u8>, SaoriError> {
        self.protect(data)
    }

    /// Copies text to the OS clipboard (`textcopy` / `clipcopy`).
    fn copy_text(&self, _text: &str) -> bool {
        false
    }

    /// Returns the device's local IPv4 address (`saori_ip` `GetLocalIP`).
    fn local_address(&self) -> Option<String> {
        Some("127.0.0.1".to_string())
    }

    /// Returns the device's hostname (`saori_ip` `GetLocalHostname`).
    fn host_name(&self) -> Option<String> {
        std::env::var("COMPUTERNAME")
            .or_else(|_| std::env::var("HOSTNAME"))
            .ok()
            .or_else(|| Some("localhost".to_string()))
    }

    /// Returns OS/CPU/memory info (`saori_cpuid`).
    fn device_info(&self) -> SaoriDeviceInfo {
        SaoriDeviceInfo {
            os_name: std::env::consts::OS.to_string(),
            os_version: String::new(),
            cpu_vendor: std::env::consts::ARCH.to_string(),
            cpu_brand: std::env::consts::ARCH.to_string(),
            cpu_cores: std::thread::available_parallelism()
                .map(|n| n.get())
                .unwrap_or(1),
            cpu_clock_mhz: 0,
            cpu_features: String::new(),
            mem_total_mb: 0,
            mem_free_mb: 0,
        }
    }

    /// Returns recent CPU usage percentage (`cpuusage`).
    fn cpu_load(&self) -> Option<u32> {
        Some(0)
    }

    /// Returns whether the host appears online (`httpc` with no URL).
    fn online(&self) -> bool {
        true
    }

    /// Performs a synchronous HTTP GET (`httpc`).
    fn http_get(&self, _url: &str) -> Option<Vec<u8>> {
        None
    }

    /// Controls audio playback (`mciaudio`: `"play"`, `"loop"`, `"stop"`).
    fn audio(&self, _command: &str, _file: Option<&Path>) -> bool {
        false
    }

    /// Notifies that `houchi` was loaded/invoked.
    fn on_houchi(&self) {}

    /// Dispatches an `--async=<id>` completion event to the active ghost.
    fn dispatch_async_event(&self, _event_name: &str, _references: Vec<String>) {}
}

/// Default headless `SaoriEnv` implementation for tests and standalone `nam-engine` usage.
#[derive(Debug, Default)]
pub struct DefaultSaoriEnv {
    pub ghost_root: Option<PathBuf>,
    pub ghost_master: Option<PathBuf>,
}

impl SaoriEnv for DefaultSaoriEnv {
    fn ghost_root(&self) -> Option<&Path> {
        self.ghost_root.as_deref()
    }

    fn ghost_master(&self) -> Option<&Path> {
        self.ghost_master.as_deref()
    }
}

/// Parsed positional arguments and `--key=value` options for an `internal_*` function call.
pub struct SaoriCall<'a> {
    pub env: &'a dyn SaoriEnv,
    pub positional: Vec<String>,
    pub options: HashMap<String, String>,
}

impl<'a> SaoriCall<'a> {
    /// Parses `Argument1..N` into positional arguments and `--key=value` / `--flag` options.
    pub fn parse(
        env: &'a dyn SaoriEnv,
        raw_args: &[String],
        positional_count: Option<usize>,
        allowed_options: &[&str],
    ) -> Result<Self, SaoriError> {
        let mut positional = Vec::new();
        let mut options = HashMap::new();
        let mut reading_options = false;

        for arg in raw_args {
            let is_opt = arg.starts_with("--");
            if let Some(limit) = positional_count {
                if positional.len() >= limit {
                    reading_options = true;
                }
            } else if is_opt {
                reading_options = true;
            }

            if reading_options {
                let Some(stripped) = arg.strip_prefix("--") else {
                    return Err(SaoriError::bad("invalid parameter"));
                };
                let (k, v) = match stripped.split_once('=') {
                    Some((k, v)) => (k.to_ascii_lowercase(), v.to_string()),
                    None => (stripped.to_ascii_lowercase(), String::new()),
                };
                if k != "async"
                    && !allowed_options
                        .iter()
                        .any(|opt| opt.eq_ignore_ascii_case(&k))
                {
                    return Err(SaoriError::bad("invalid parameter"));
                }
                options.insert(k, v);
            } else {
                positional.push(arg.clone());
            }
        }

        Ok(Self {
            env,
            positional,
            options,
        })
    }

    pub fn arg(&self, index: usize) -> Result<&str, SaoriError> {
        self.positional
            .get(index)
            .map(String::as_str)
            .ok_or_else(|| SaoriError::bad("missing parameter"))
    }

    pub fn opt(&self, key: &str) -> Option<&str> {
        self.options
            .get(&key.to_ascii_lowercase())
            .map(String::as_str)
    }

    pub fn int_arg(&self, index: usize, min: i64, max: i64) -> Result<i64, SaoriError> {
        let val = self
            .arg(index)?
            .trim()
            .parse::<i64>()
            .map_err(|_| SaoriError::bad("invalid parameter"))?;
        if val < min || val > max {
            return Err(SaoriError::bad("invalid parameter"));
        }
        Ok(val)
    }
}
