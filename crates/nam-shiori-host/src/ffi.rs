use std::ffi::{c_int, c_long, c_void};

pub type H = *mut c_void;
pub type LoadFn = unsafe extern "C" fn(H, c_long) -> c_int;
pub type UnloadFn = unsafe extern "C" fn() -> c_int;
pub type RequestFn = unsafe extern "C" fn(H, *mut c_long) -> H;

#[cfg(windows)]
#[link(name = "kernel32")]
unsafe extern "system" {
    pub fn GlobalAlloc(flags: u32, bytes: usize) -> H;
    pub fn GlobalFree(h: H) -> H;
    fn LoadLibraryExW(lpLibFileName: *const u16, hFile: H, dwFlags: u32) -> H;
    fn GetCurrentProcess() -> H;
    fn GetStdHandle(nStdHandle: u32) -> H;
    fn SetStdHandle(nStdHandle: u32, hHandle: H) -> i32;
    fn DuplicateHandle(
        hSourceProcessHandle: H,
        hSourceHandle: H,
        hTargetProcessHandle: H,
        lpTargetHandle: *mut H,
        dwDesiredAccess: u32,
        bInheritHandle: i32,
        dwOptions: u32,
    ) -> i32;
}

#[cfg(windows)]
unsafe extern "C" {
    fn _open_osfhandle(osfhandle: isize, flags: i32) -> i32;
    fn _dup2(fd1: i32, fd2: i32) -> i32;
    fn _close(fd: i32) -> i32;
}

/// 親プロセスとのバイナリ IPC 用 stdout パイプを複製して退避し、
/// プロセスの STD_OUTPUT_HANDLE / CRT FD 1 を NUL へリダイレクトする。
/// これにより satori.dll 等の DLL が printf / cout で stdout へ出力しても
/// バイナリフレーム（status + len + payload）が破壊されない。
#[cfg(windows)]
pub fn isolate_ipc_stdout() -> Option<std::fs::File> {
    use std::os::windows::io::{FromRawHandle, IntoRawHandle};

    const STD_OUTPUT_HANDLE: u32 = (-11i32) as u32;
    const DUPLICATE_SAME_ACCESS: u32 = 0x0000_0002;

    unsafe {
        let orig_stdout = GetStdHandle(STD_OUTPUT_HANDLE);
        if orig_stdout.is_null() || (orig_stdout as isize) == -1 {
            return None;
        }
        let proc_handle = GetCurrentProcess();
        let mut dup_handle: H = std::ptr::null_mut();
        if DuplicateHandle(
            proc_handle,
            orig_stdout,
            proc_handle,
            &mut dup_handle,
            0,
            0,
            DUPLICATE_SAME_ACCESS,
        ) == 0
        {
            return None;
        }

        // Win32 STD_OUTPUT_HANDLE 用（DLL 内の独立 CRT が GetStdHandle で参照する）
        if let Ok(nul_win32) = std::fs::OpenOptions::new().write(true).open("NUL") {
            let nul_raw = nul_win32.into_raw_handle();
            let _ = SetStdHandle(STD_OUTPUT_HANDLE, nul_raw as H);
        }

        // ホストプロセスと同一 CRT を共有する DLL 向けに FD 1 も NUL へ差し替える
        if let Ok(nul_crt) = std::fs::OpenOptions::new().write(true).open("NUL") {
            let nul_raw = nul_crt.into_raw_handle();
            let nul_fd = _open_osfhandle(nul_raw as isize, 0);
            if nul_fd >= 0 {
                let _ = _dup2(nul_fd, 1);
                let _ = _close(nul_fd);
            }
        }

        Some(std::fs::File::from_raw_handle(dup_handle as _))
    }
}

#[cfg(not(windows))]
pub fn isolate_ipc_stdout() -> Option<std::fs::File> {
    None
}

#[cfg(not(windows))]
extern "C" {
    fn malloc(size: usize) -> *mut c_void;
    fn free(ptr: *mut c_void);
}

#[cfg(windows)]
pub fn load_library_ex(dll_path: &std::path::Path) -> Result<libloading::Library, String> {
    use std::os::windows::ffi::OsStrExt;
    const LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR: u32 = 0x0000_0100;
    const LOAD_LIBRARY_SEARCH_DEFAULT_DIRS: u32 = 0x0000_1000;

    let abs_path = std::path::absolute(dll_path).unwrap_or_else(|_| dll_path.to_path_buf());
    let mut wide: Vec<u16> = abs_path.as_os_str().encode_wide().collect();
    wide.push(0);

    let hmod = unsafe {
        LoadLibraryExW(
            wide.as_ptr(),
            std::ptr::null_mut(),
            LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_DEFAULT_DIRS,
        )
    };
    if hmod.is_null() {
        return Err(std::io::Error::last_os_error().to_string());
    }
    Ok(unsafe { libloading::os::windows::Library::from_raw(hmod as _) }.into())
}

#[cfg(not(windows))]
pub fn load_library_ex(dll_path: &std::path::Path) -> Result<libloading::Library, String> {
    unsafe { libloading::Library::new(dll_path) }.map_err(|e| e.to_string())
}

#[cfg(not(windows))]
#[allow(non_snake_case)]
pub unsafe fn GlobalAlloc(_flags: u32, bytes: usize) -> H {
    malloc(bytes)
}

#[cfg(not(windows))]
#[allow(non_snake_case)]
pub unsafe fn GlobalFree(h: H) -> H {
    if !h.is_null() {
        free(h);
    }
    std::ptr::null_mut()
}

pub unsafe fn to_hglobal(data: &[u8]) -> H {
    unsafe {
        let h = GlobalAlloc(0, data.len() + 1);
        assert!(!h.is_null(), "GlobalAlloc failed");
        std::ptr::copy_nonoverlapping(data.as_ptr(), h as *mut u8, data.len());
        *(h as *mut u8).add(data.len()) = 0;
        h
    }
}
