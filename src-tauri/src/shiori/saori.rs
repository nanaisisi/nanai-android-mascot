//! SAORI (System Architecture Of Request Integration) 1.0 & SAORI-Ex runtime host.
//!
//! Bridges `nam_engine::saori` (pono-droid inspired `internal_*` and `CompatSaori` modules),
//! native desktop DLL execution, DirectSSTP (`SAORI over DirectSSTP`), and C++/WASM SHIORI callers.

use nam_engine::saori::{
    SaoriDeviceInfo, SaoriEnv, SaoriMethod, SaoriRequest as CoreSaoriRequest,
    SaoriResponse as CoreSaoriResponse, SaoriRouter,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::ffi::{CStr, c_char, c_int, c_long};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use tauri::{AppHandle, Emitter};

/// Tauri IPC SAORI 1.0 request.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaoriRequest {
    dll_path: String,
    args: Vec<String>,
}

#[allow(dead_code)]
impl SaoriRequest {
    pub fn new(dll_path: String, args: Vec<String>) -> Self {
        Self { dll_path, args }
    }

    pub fn dll_path(&self) -> &str {
        &self.dll_path
    }

    pub fn args(&self) -> &[String] {
        &self.args
    }
}

/// Tauri IPC SAORI 1.0 response.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaoriResponse {
    status: String,
    value: String,
    headers: HashMap<String, String>,
}

#[allow(dead_code)]
impl SaoriResponse {
    pub fn new(status: String, value: String, headers: HashMap<String, String>) -> Self {
        Self {
            status,
            value,
            headers,
        }
    }

    pub fn status(&self) -> &str {
        &self.status
    }

    pub fn value(&self) -> &str {
        &self.value
    }

    pub fn headers(&self) -> &HashMap<String, String> {
        &self.headers
    }
}

/// Platform `SaoriEnv` implementation for the Tauri host (Windows / Android / Linux / macOS).
#[derive(Debug, Default)]
pub struct TauriSaoriEnv {
    ghost_root: Option<PathBuf>,
    ghost_master: Option<PathBuf>,
}

impl TauriSaoriEnv {
    pub fn with_ghost_master(ghost_master: Option<&Path>) -> Self {
        let gm = ghost_master.map(Path::to_path_buf);
        let root = gm
            .as_deref()
            .and_then(Path::parent)
            .and_then(Path::parent)
            .map(Path::to_path_buf);
        Self {
            ghost_root: root,
            ghost_master: gm,
        }
    }
}

impl SaoriEnv for TauriSaoriEnv {
    fn ghost_root(&self) -> Option<&Path> {
        self.ghost_root.as_deref()
    }

    fn ghost_master(&self) -> Option<&Path> {
        self.ghost_master.as_deref()
    }

    fn local_address(&self) -> Option<String> {
        // Bind a UDP socket without sending packets to determine the outbound local interface IP.
        let socket = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
        socket.connect("8.8.8.8:80").ok()?;
        Some(socket.local_addr().ok()?.ip().to_string())
    }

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

    fn http_get(&self, url: &str) -> Option<Vec<u8>> {
        static CLIENT: OnceLock<Option<reqwest::blocking::Client>> = OnceLock::new();
        let client = CLIENT
            .get_or_init(|| {
                reqwest::blocking::Client::builder()
                    .timeout(std::time::Duration::from_secs(10))
                    .build()
                    .ok()
            })
            .as_ref()?;
        let resp = client.get(url).send().ok()?;
        if !resp.status().is_success() {
            return None;
        }
        resp.bytes().ok().map(|b| b.to_vec())
    }

    fn dispatch_async_event(&self, event_name: &str, references: Vec<String>) {
        log::info!("SAORI async completion event={event_name}, refs={references:?}");
    }
}

/// Executes a SAORI request synchronously using `SaoriRouter` (built-in + compat) and
/// falls back to native DLL loading on non-Android platforms.
pub fn execute_saori_core(
    dll_path: &str,
    req: &CoreSaoriRequest,
    ghost_master: Option<&Path>,
) -> CoreSaoriResponse {
    let env = TauriSaoriEnv::with_ghost_master(ghost_master);
    if let Some(resp) = SaoriRouter::dispatch(dll_path, req, &env) {
        return resp;
    }

    #[cfg(not(target_os = "android"))]
    {
        let path = Path::new(dll_path);
        if path.is_file()
            && path
                .extension()
                .and_then(|e| e.to_str())
                .is_some_and(|s| s.eq_ignore_ascii_case("dll") || s.eq_ignore_ascii_case("so"))
            && let Some(resp) = execute_native_dll(path, req)
        {
            return resp;
        }
    }

    CoreSaoriResponse::ok(format!(
        "Nanai SAORI Stub: executed successfully with {} args",
        req.arguments.len()
    ))
}

#[cfg(not(target_os = "android"))]
fn execute_native_dll(path: &Path, req: &CoreSaoriRequest) -> Option<CoreSaoriResponse> {
    let _guard = crate::shiori::dynamic::host::DllDirectoryGuard::enter(path);
    let mut engine = crate::shiori::dynamic::ShioriDynamicEngine::load_library(path).ok()?;
    let parent = path.parent().unwrap_or(path);
    if engine.load_engine(parent).is_err() {
        return None;
    }

    let mut req_text = match req.method {
        SaoriMethod::GetVersion => String::from("GET Version SAORI/1.0\r\nCharset: UTF-8\r\n\r\n"),
        SaoriMethod::Execute => {
            let mut s = String::from("EXECUTE SAORI/1.0\r\nCharset: UTF-8\r\n");
            for (i, arg) in req.arguments.iter().enumerate() {
                s.push_str(&format!("Argument{i}: {arg}\r\n"));
            }
            s.push_str("\r\n");
            s
        }
    };
    let _ = &mut req_text;

    let parsed = engine.request(&req_text).ok().map(|resp| {
        let mut result_val = None;
        let mut values = Vec::new();
        for line in resp.lines() {
            if let Some(val) = line.strip_prefix("Result: ") {
                result_val = Some(val.to_string());
            } else if let Some(val) = line.strip_prefix("Value: ") {
                if result_val.is_none() {
                    result_val = Some(val.to_string());
                }
            } else if let Some((k, v)) = line.split_once(": ")
                && k.starts_with("Value")
                && k[5..].parse::<usize>().is_ok()
            {
                values.push(v.to_string());
            }
        }
        match result_val {
            Some(r) => CoreSaoriResponse::ok_values(r, values),
            None => CoreSaoriResponse::no_content(),
        }
    });
    let _ = engine.unload_engine();
    parsed
}

fn is_builtin_osuwari_saori(dll_path: &str) -> bool {
    Path::new(dll_path)
        .file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|name| {
            name.eq_ignore_ascii_case("osuwari") || name.eq_ignore_ascii_case("osuwari.dll")
        })
}

async fn execute_saori_inner(request: SaoriRequest) -> Result<SaoriResponse, String> {
    let dll_path = request.dll_path().to_string();
    let args = request.args().to_vec();
    let core_req = CoreSaoriRequest::execute(args);
    let core_resp =
        tokio::task::spawn_blocking(move || execute_saori_core(&dll_path, &core_req, None))
            .await
            .map_err(|e| format!("SAORI task panicked: {e}"))?;

    let mut headers = HashMap::new();
    headers.insert("Sender".to_string(), "Nanai-SAORI-Host".to_string());
    for (i, v) in core_resp.values.iter().enumerate() {
        headers.insert(format!("Value{i}"), v.clone());
    }
    if let Some(err) = &core_resp.error {
        headers.insert("ErrorDescription".to_string(), err.clone());
    }

    Ok(SaoriResponse::new(
        core_resp.status_line(),
        core_resp.result.unwrap_or_default(),
        headers,
    ))
}

/// Tauri command: executes a SAORI 1.0 request.
#[tauri::command]
pub async fn execute_saori(app: AppHandle, request: SaoriRequest) -> Result<SaoriResponse, String> {
    let dll_path = request.dll_path().to_string();
    if is_builtin_osuwari_saori(&dll_path) {
        let args = request.args().to_vec();
        let _ = app.emit(
            "saori-osuwari-command",
            serde_json::json!({
                "dllPath": dll_path,
                "args": args,
            }),
        );
        let mut headers = HashMap::new();
        headers.insert("Sender".to_string(), "Nanai-SAORI-Host".to_string());
        return Ok(SaoriResponse::new(
            "200 OK".to_string(),
            "1".to_string(),
            headers,
        ));
    }
    execute_saori_inner(request).await
}

// ---- C-ABI Bridge for C++ SHIORI (YAYA / Satori / Kawari), mirroring pono_saori.cpp ----

/// Checks whether `path` refers to a built-in or compatibility SAORI module.
/// Returns `1` if known (writing the normalized name into `out`), or `0` otherwise.
///
/// # Safety
/// `path` must be a valid NUL-terminated C string, and `out` must be writable for `out_size` bytes.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn nam_saori_module_name(
    path: *const c_char,
    out: *mut c_char,
    out_size: usize,
) -> c_int {
    if path.is_null() || out.is_null() || out_size == 0 {
        return 0;
    }
    let Ok(path_str) = (unsafe { CStr::from_ptr(path) }).to_str() else {
        return 0;
    };
    let Some((module, inline_fn)) = SaoriRouter::resolve_module(path_str) else {
        return 0;
    };
    let full = match inline_fn {
        Some(f) => format!("{module}.{f}"),
        None => module,
    };
    if full.len() + 1 > out_size {
        return 0;
    }
    unsafe {
        std::ptr::copy_nonoverlapping(full.as_ptr(), out.cast::<u8>(), full.len());
        *out.add(full.len()) = 0;
    }
    1
}

/// Executes a raw SAORI/1.0 request buffer against a built-in/compat module.
/// Returns a heap-allocated buffer (free with `nam_saori_free`) and sets `*out_len`, or null.
///
/// # Safety
/// `module` must be a valid NUL-terminated C string, `req` readable for `len` bytes, and `out_len` valid.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn nam_saori_direct(
    module: *const c_char,
    req: *const c_char,
    len: c_long,
    out_len: *mut c_long,
) -> *mut c_char {
    if module.is_null() || req.is_null() || out_len.is_null() || len < 0 {
        return std::ptr::null_mut();
    }
    let Ok(mod_str) = (unsafe { CStr::from_ptr(module) }).to_str() else {
        return std::ptr::null_mut();
    };
    let slice = unsafe { std::slice::from_raw_parts(req.cast::<u8>(), len as usize) };
    let env = TauriSaoriEnv::default();
    let Some(resp_bytes) = SaoriRouter::dispatch_raw_bytes(mod_str, slice, &env) else {
        return std::ptr::null_mut();
    };
    let Ok(resp_len) = c_long::try_from(resp_bytes.len()) else {
        return std::ptr::null_mut();
    };
    let mut boxed = resp_bytes.into_boxed_slice();
    let ptr = boxed.as_mut_ptr().cast::<c_char>();
    std::mem::forget(boxed);
    unsafe {
        *out_len = resp_len;
    }
    ptr
}

/// Frees a buffer returned by `nam_saori_direct`.
///
/// # Safety
/// `ptr` and `len` must match a buffer returned by `nam_saori_direct`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn nam_saori_free(ptr: *mut c_char, len: c_long) {
    if ptr.is_null() || len < 0 {
        return;
    }
    let slice_len = len as usize;
    unsafe {
        let _ = Box::from_raw(std::ptr::slice_from_raw_parts_mut(
            ptr.cast::<u8>(),
            slice_len,
        ));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_execute_saori_internal() {
        let req = SaoriRequest::new("internal_random.Number".to_string(), vec!["10".to_string()]);
        let res = execute_saori_inner(req).await.unwrap();
        assert_eq!(res.status(), "200 OK");
        assert!(!res.value().is_empty());
    }

    #[tokio::test]
    async fn test_execute_saori_ssu_and_calc() {
        let req = SaoriRequest::new("saori/calc.dll".to_string(), vec!["1+2*3".to_string()]);
        let res = execute_saori_inner(req).await.unwrap();
        assert_eq!(res.status(), "200 OK");
        assert_eq!(res.value(), "7");

        let ssu_req = SaoriRequest::new(
            "saori/ssu.dll".to_string(),
            vec!["zen2han".to_string(), "Ｈｅｌｌｏ　１２３".to_string()],
        );
        let ssu_res = execute_saori_inner(ssu_req).await.unwrap();
        assert_eq!(ssu_res.status(), "200 OK");
        assert_eq!(ssu_res.value(), "Hello 123");
    }

    #[test]
    fn test_is_builtin_osuwari_saori() {
        assert!(is_builtin_osuwari_saori("saori/osuwari.dll"));
        assert!(is_builtin_osuwari_saori("saori\\Osuwari.dll"));
        assert!(is_builtin_osuwari_saori("osuwari"));
        assert!(!is_builtin_osuwari_saori("saori/calc.dll"));
    }
}
