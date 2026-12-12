//! SHIORI Dynamic Engine Definition

use crate::shiori::error::ShioriError;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

#[cfg(all(not(windows), not(target_os = "android")))]
use super::host::Hglobal;
#[cfg(all(windows, not(target_os = "android")))]
use super::host::{DllArch, GMEM_FIXED, GlobalAlloc, GlobalFree, detect_dll_arch};
#[cfg(not(target_os = "android"))]
use super::host::{
    DllDirectoryGuard, HostProc, ShioriAbiMode, ShioriLoadFn, ShioriRequestFn, ShioriUnloadFn,
};
#[cfg(not(target_os = "android"))]
use libloading::Library;

#[allow(dead_code)]
pub struct ShioriDynamicEngine {
    #[cfg(not(target_os = "android"))]
    pub(crate) _lib: Option<Library>,
    pub(crate) dll_path: PathBuf,
    #[cfg(not(target_os = "android"))]
    pub(crate) fns: Option<(ShioriLoadFn, ShioriUnloadFn, ShioriRequestFn)>,
    #[cfg(not(target_os = "android"))]
    pub(crate) is_loadu: bool,
    #[cfg(not(target_os = "android"))]
    pub(crate) abi_mode: ShioriAbiMode,
    #[cfg(not(target_os = "android"))]
    pub(crate) host: Option<std::sync::Mutex<HostProc>>,
    pub(crate) use_shift_jis: AtomicBool,
    pub(crate) is_loaded: bool,
}

#[cfg(not(target_os = "android"))]
unsafe impl Send for ShioriDynamicEngine {}
#[cfg(not(target_os = "android"))]
unsafe impl Sync for ShioriDynamicEngine {}

impl ShioriDynamicEngine {
    #[cfg(not(target_os = "android"))]
    pub fn load_library(dll_path: &Path) -> Result<Self, ShioriError> {
        // Windows では親ディレクトリをサイドルート（DLL 探索パス）として一時的に登録
        let _guard = DllDirectoryGuard::enter(dll_path);

        #[cfg(windows)]
        match detect_dll_arch(dll_path) {
            DllArch::X86 if cfg!(target_pointer_width = "64") => {
                let host =
                    HostProc::spawn(dll_path, DllArch::X86).map_err(ShioriError::HostProcess)?;
                let is_loadu = host.is_loadu();
                let abi_mode = host.abi_mode();
                println!(
                    "🧩 32bit SHIORI DLL を nanai-shiori-host.x86.exe 経由でロード: {:?}",
                    dll_path
                );
                return Ok(Self {
                    _lib: None,
                    dll_path: dll_path.to_path_buf(),
                    fns: None,
                    is_loadu,
                    abi_mode,
                    host: Some(std::sync::Mutex::new(host)),
                    use_shift_jis: AtomicBool::new(false),
                    is_loaded: false,
                });
            }
            DllArch::X64 if cfg!(target_pointer_width = "32") => {
                return Err(ShioriError::HostProcess(
                    "64bit SHIORI DLL cannot be loaded in a 32bit process".to_string(),
                ));
            }
            DllArch::X64 if cfg!(target_pointer_width = "64") => {
                if HostProc::find_exe(DllArch::X64).is_some() {
                    let host = HostProc::spawn(dll_path, DllArch::X64)
                        .map_err(ShioriError::HostProcess)?;
                    let is_loadu = host.is_loadu();
                    let abi_mode = host.abi_mode();
                    println!(
                        "🧩 64bit SHIORI DLL を nanai-shiori-host.x64.exe 経由でロード: {:?}",
                        dll_path
                    );
                    return Ok(Self {
                        _lib: None,
                        dll_path: dll_path.to_path_buf(),
                        fns: None,
                        is_loadu,
                        abi_mode,
                        host: Some(std::sync::Mutex::new(host)),
                        use_shift_jis: AtomicBool::new(false),
                        is_loaded: false,
                    });
                }
                println!(
                    "🧩 64bit SHIORI DLL をインプロセスでロード (nanai-shiori-host.x64.exe 未検出): {:?}",
                    dll_path
                );
            }
            DllArch::Arm64 => {
                if HostProc::find_exe(DllArch::Arm64).is_some() {
                    let host = HostProc::spawn(dll_path, DllArch::Arm64)
                        .map_err(ShioriError::HostProcess)?;
                    let is_loadu = host.is_loadu();
                    let abi_mode = host.abi_mode();
                    println!(
                        "🧩 ARM64 SHIORI DLL を nanai-shiori-host.arm64.exe 経由でロード: {:?}",
                        dll_path
                    );
                    return Ok(Self {
                        _lib: None,
                        dll_path: dll_path.to_path_buf(),
                        fns: None,
                        is_loadu,
                        abi_mode,
                        host: Some(std::sync::Mutex::new(host)),
                        use_shift_jis: AtomicBool::new(false),
                        is_loaded: false,
                    });
                } else if cfg!(not(target_arch = "aarch64")) {
                    return Err(ShioriError::HostProcess(
                        "ARM64 SHIORI DLL requires nanai-shiori-host.arm64.exe".to_string(),
                    ));
                }
            }
            _ => {}
        }

        let lib = unsafe {
            Library::new(dll_path).map_err(|source| ShioriError::LibraryLoad {
                path: dll_path.to_path_buf(),
                source,
            })?
        };

        // SSP 2.6.92+ 規格準拠: loadu (UTF-8) を優先探索し、存在しない場合 load (ANSI/CP932) へフォールバック
        let (load_fn, is_loadu): (ShioriLoadFn, bool) = unsafe {
            if let Ok(sym) = lib.get::<ShioriLoadFn>(b"loadu\0") {
                (*sym, true)
            } else {
                let sym = lib.get::<ShioriLoadFn>(b"load\0").map_err(|source| {
                    ShioriError::SymbolNotFound {
                        symbol: "load/loadu",
                        path: dll_path.to_path_buf(),
                        source,
                    }
                })?;
                (*sym, false)
            }
        };

        let unload_fn: ShioriUnloadFn = unsafe {
            *lib.get(b"unload\0")
                .map_err(|source| ShioriError::SymbolNotFound {
                    symbol: "unload",
                    path: dll_path.to_path_buf(),
                    source,
                })?
        };

        let request_fn: ShioriRequestFn = unsafe {
            *lib.get(b"request\0")
                .map_err(|source| ShioriError::SymbolNotFound {
                    symbol: "request",
                    path: dll_path.to_path_buf(),
                    source,
                })?
        };

        let abi_mode = if is_loadu {
            ShioriAbiMode::Shiori3Loadu
        } else {
            ShioriAbiMode::Shiori3Load
        };

        Ok(Self {
            _lib: Some(lib),
            dll_path: dll_path.to_path_buf(),
            fns: Some((load_fn, unload_fn, request_fn)),
            is_loadu,
            abi_mode,
            host: None,
            use_shift_jis: AtomicBool::new(false),
            is_loaded: false,
        })
    }

    #[cfg(target_os = "android")]
    pub fn load_library(dll_path: &Path) -> Result<Self, ShioriError> {
        Err(ShioriError::LibraryLoadAndroid(format!(
            "Dynamic C-ABI DLL loading ({:?}) is not supported on Android mobile target.",
            dll_path
        )))
    }

    #[cfg(not(target_os = "android"))]
    pub fn load_engine(&mut self, dir_path: &Path) -> Result<(), String> {
        if let Ok(raw) = std::fs::read(dir_path.join("descript.txt")) {
            let text = String::from_utf8_lossy(&raw);
            for line in text.lines() {
                if let Some((key, val)) = line.split_once(',') {
                    let key_trimmed = key.trim().to_ascii_lowercase();
                    if key_trimmed == "charset" || key_trimmed == "shiori.charset" {
                        let v = val.trim().to_ascii_lowercase();
                        if v.contains("shift_jis")
                            || v.contains("shift-jis")
                            || v == "sjis"
                            || v == "cp932"
                            || v == "ms932"
                        {
                            self.use_shift_jis.store(true, Ordering::Relaxed);
                        } else if v.contains("utf-8") || v == "utf8" {
                            self.use_shift_jis.store(false, Ordering::Relaxed);
                        }
                    }
                }
            }
        }

        // SHIORI4 は常に UTF-8 固定のため descript.txt の charset 指定で Shift_JIS にしない
        if matches!(
            self.abi_mode,
            ShioriAbiMode::Shiori4V4 | ShioriAbiMode::Shiori4V3
        ) {
            self.use_shift_jis.store(false, Ordering::Relaxed);
        }

        let path_str = dir_path.to_string_lossy();
        let encoded_bytes: Vec<u8> = {
            #[cfg(windows)]
            {
                if self.is_loadu {
                    path_str.as_bytes().to_vec()
                } else {
                    let (encoded, _, _) = encoding_rs::SHIFT_JIS.encode(&path_str);
                    encoded.into_owned()
                }
            }
            #[cfg(not(windows))]
            {
                path_str.as_bytes().to_vec()
            }
        };
        let len = encoded_bytes.len() as std::ffi::c_long;

        if let Some(host) = &self.host {
            let (code, _) = host
                .lock()
                .map_err(|e| e.to_string())?
                .call(1, &encoded_bytes)?;
            if code == 1 {
                self.is_loaded = true;
                Ok(())
            } else {
                Err(format!("Host load failed with code {}", code))
            }
        } else if let Some((fn_load, _, _)) = self.fns {
            #[cfg(windows)]
            unsafe {
                let hmem = GlobalAlloc(GMEM_FIXED, encoded_bytes.len() + 1);
                if hmem.is_null() {
                    return Err("GlobalAlloc failed".to_string());
                }
                std::ptr::copy_nonoverlapping(
                    encoded_bytes.as_ptr(),
                    hmem as *mut u8,
                    encoded_bytes.len(),
                );
                *(hmem as *mut u8).add(encoded_bytes.len()) = 0;
                let res = (fn_load)(hmem, len);
                GlobalFree(hmem);
                if res == 1 {
                    self.is_loaded = true;
                    Ok(())
                } else {
                    Err(format!("SHIORI load failed with code {}", res))
                }
            }
            #[cfg(not(windows))]
            unsafe {
                let mut buf = encoded_bytes.clone();
                buf.push(0);
                let ptr = buf.as_mut_ptr() as Hglobal;
                let res = (fn_load)(ptr, len);
                if res == 1 {
                    self.is_loaded = true;
                    Ok(())
                } else {
                    Err(format!("SHIORI load failed with code {}", res))
                }
            }
        } else {
            Err("Not loaded".to_string())
        }
    }

    #[cfg(target_os = "android")]
    pub fn load_engine(&mut self, _dir_path: &Path) -> Result<(), String> {
        Err("Dynamic DLL loading not supported on Android".to_string())
    }

    pub fn unload_engine(&mut self) -> Result<(), String> {
        if !self.is_loaded {
            return Ok(());
        }

        #[cfg(not(target_os = "android"))]
        {
            if let Some(host) = &self.host {
                let _ = host.lock().map_err(|e| e.to_string())?.call(3, &[]);
                self.is_loaded = false;
                Ok(())
            } else if let Some((_, fn_unload, _)) = self.fns {
                unsafe {
                    let res = (fn_unload)();
                    self.is_loaded = false;
                    if res == 1 {
                        Ok(())
                    } else {
                        Err(format!("SHIORI unload failed with code {}", res))
                    }
                }
            } else {
                self.is_loaded = false;
                Ok(())
            }
        }
        #[cfg(target_os = "android")]
        {
            self.is_loaded = false;
            Ok(())
        }
    }
}

impl Drop for ShioriDynamicEngine {
    fn drop(&mut self) {
        let _ = self.unload_engine();
    }
}
