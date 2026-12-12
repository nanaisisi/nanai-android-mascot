//! SHIORI DLL 呼び出しの低レベル FFI・ホストプロセス管理
//!
//! [DLL共通仕様], [メモリ管理], [request関数], [ライフサイクル関数 (loadu)]

use std::{
    ffi::{c_int, c_long, c_void},
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
};

pub type Hglobal = *mut c_void;
// [ライフサイクル関数 (loadu)]: load / loadu FFI シグネチャ
pub(crate) type ShioriLoadFn = unsafe extern "C" fn(h: Hglobal, len: c_long) -> c_int;
// [ライフサイクル関数 (loadu)]: unload FFI シグネチャ
pub(crate) type ShioriUnloadFn = unsafe extern "C" fn() -> c_int;
// [request関数]: request FFI シグネチャ
pub(crate) type ShioriRequestFn = unsafe extern "C" fn(h: Hglobal, len: *mut c_long) -> Hglobal;

#[cfg(windows)]
unsafe extern "system" {
    // [メモリ管理]: GlobalAlloc Win32 API 連携
    pub(crate) fn GlobalAlloc(uFlags: u32, dwBytes: usize) -> Hglobal;
    // [メモリ管理]: GlobalFree Win32 API 連携
    pub(crate) fn GlobalFree(hMem: Hglobal) -> Hglobal;
}

#[allow(dead_code)]
pub(crate) const GMEM_FIXED: u32 = 0x0000;

/// PE ヘッダから判定した DLL アーキテクチャ
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[allow(dead_code)]
pub(crate) enum DllArch {
    X86,
    X64,
    Arm64,
    Unknown,
}

/// プロキシまたはインプロセスで解決された SHIORI ABI モード
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[allow(dead_code)]
pub(crate) enum ShioriAbiMode {
    Shiori4V4,
    Shiori4V3,
    Shiori3Loadu,
    Shiori3Load,
}

#[cfg(windows)]
impl DllArch {
    fn target_triple(self) -> Option<&'static str> {
        match self {
            Self::X86 => Some("i686-pc-windows-msvc"),
            Self::X64 => Some("x86_64-pc-windows-msvc"),
            Self::Arm64 => Some("aarch64-pc-windows-msvc"),
            Self::Unknown => None,
        }
    }

    fn bundled_exe_name(self) -> Option<&'static str> {
        match self {
            Self::X86 => Some("nanai-shiori-proxy-x86.exe"),
            Self::X64 => Some("nanai-shiori-proxy-x64.exe"),
            Self::Arm64 => Some("nanai-shiori-proxy-arm64.exe"),
            Self::Unknown => None,
        }
    }
}

/// Out-of-process SHIORI DLL プロキシ (nanai-shiori-proxy) との stdio ブリッジ
#[cfg(windows)]
pub(crate) struct HostProc {
    child: std::process::Child,
    stdin: std::process::ChildStdin,
    reply_rx: std::sync::mpsc::Receiver<Result<(i32, Vec<u8>), String>>,
    abi_mode: ShioriAbiMode,
    posted_messages: Vec<Vec<u8>>,
}

#[cfg(not(windows))]
pub(crate) struct HostProc;

#[cfg(windows)]
impl HostProc {
    pub(crate) fn find_exe(arch: DllArch) -> Option<PathBuf> {
        let bundled_name = arch.bundled_exe_name()?;
        let triple = arch.target_triple()?;
        let dev_name = "nanai-shiori-proxy.exe";
        let mut cands = Vec::new();
        if let Ok(exe) = std::env::current_exe()
            && let Some(d) = exe.parent()
        {
            cands.push(d.join(bundled_name));
            cands.push(d.join("resources").join(bundled_name));
        }
        // 開発時
        cands.push(PathBuf::from(format!(
            "target_shiori_proxy/{triple}/release/{dev_name}"
        )));
        cands.push(PathBuf::from(format!(
            "src-tauri/target_shiori_proxy/{triple}/release/{dev_name}"
        )));
        for prof in ["release", "debug"] {
            cands.push(PathBuf::from(format!(
                "crates/nanai-shiori-proxy/target/{triple}/{prof}/{dev_name}"
            )));
            cands.push(PathBuf::from(format!(
                "../crates/nanai-shiori-proxy/target/{triple}/{prof}/{dev_name}"
            )));
        }
        cands.into_iter().find(|p| p.exists())
    }

    pub(crate) fn spawn(dll_path: &Path, arch: DllArch) -> Result<Self, String> {
        use std::process::{Command, Stdio};
        let triple = arch.target_triple().unwrap_or("unknown");
        let exe_label = arch.bundled_exe_name().unwrap_or("nanai-shiori-proxy.exe");
        let exe = Self::find_exe(arch).ok_or_else(|| {
            format!(
                "{exe_label} が見つかりません。`cargo build --release --target {triple} --manifest-path crates/nanai-shiori-proxy/Cargo.toml` を実行してください"
            )
        })?;
        let mut cmd = Command::new(exe);
        cmd.arg(dll_path)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
        }

        let mut child = cmd.spawn().map_err(|e| format!("host spawn failed: {e}"))?;
        let stdin = child.stdin.take().ok_or("no stdin")?;
        let mut stdout = child.stdout.take().ok_or("no stdout")?;
        let stderr = child.stderr.take();

        let (reply_tx, reply_rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            loop {
                let res = read_reply_stream(&mut stdout);
                let is_err = res.is_err();
                if reply_tx.send(res).is_err() || is_err {
                    break;
                }
            }
        });

        if let Some(stderr) = stderr {
            std::thread::spawn(move || {
                use std::io::{BufRead, BufReader};
                let reader = BufReader::new(stderr);
                for line in reader.lines() {
                    if let Ok(l) = line {
                        if l.starts_with("🔍 [nanai-shiori-proxy]:") {
                            log::debug!("{l}");
                        } else {
                            log::warn!("🔴 [nanai-shiori-proxy stderr]: {l}");
                        }
                    } else {
                        break;
                    }
                }
            });
        }

        let mut h = HostProc {
            child,
            stdin,
            reply_rx,
            abi_mode: ShioriAbiMode::Shiori3Load,
            posted_messages: Vec::new(),
        };
        // 起動通知 (ready:shiori4:v4 / ready:shiori4:v3 / ready:loadu / ready:load) を待つ
        let (_, ready_payload) = h
            .read_reply_timeout(std::time::Duration::from_secs(10))
            .map_err(|e| format!("host did not start (DLL load failed?): {e}"))?;
        h.abi_mode = match ready_payload.as_slice() {
            b"ready:shiori4:v4" => ShioriAbiMode::Shiori4V4,
            b"ready:shiori4:v3" => ShioriAbiMode::Shiori4V3,
            b"ready:loadu" => ShioriAbiMode::Shiori3Loadu,
            _ => ShioriAbiMode::Shiori3Load,
        };
        Ok(h)
    }

    pub(crate) fn abi_mode(&self) -> ShioriAbiMode {
        self.abi_mode
    }

    pub(crate) fn is_loadu(&self) -> bool {
        !matches!(self.abi_mode, ShioriAbiMode::Shiori3Load)
    }

    #[allow(dead_code)]
    pub(crate) fn drain_posts(&mut self) -> Vec<Vec<u8>> {
        std::mem::take(&mut self.posted_messages)
    }

    fn read_reply_timeout(
        &mut self,
        timeout: std::time::Duration,
    ) -> Result<(i32, Vec<u8>), String> {
        match self.reply_rx.recv_timeout(timeout) {
            Ok(res) => res,
            Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {
                let _ = self.child.kill();
                Err(format!(
                    "SHIORI host timed out after {}s",
                    timeout.as_secs()
                ))
            }
            Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => {
                Err("SHIORI host process disconnected".to_string())
            }
        }
    }

    pub(crate) fn call(&mut self, cmd: u8, payload: &[u8]) -> Result<(i32, Vec<u8>), String> {
        self.call_with_handler(cmd, payload, &mut handle_shiori4_host_request)
    }

    pub(crate) fn call_with_handler(
        &mut self,
        cmd: u8,
        payload: &[u8],
        host_handler: &mut dyn FnMut(&[u8]) -> (i32, Vec<u8>),
    ) -> Result<(i32, Vec<u8>), String> {
        use std::io::Write;
        const CMD_HOST_REPLY: u8 = 10;
        const MSG_HOST_REQUEST: i32 = -1000;
        const MSG_HOST_POST: i32 = -1001;
        const MSG_HOST_LOG: i32 = -1002;

        let timeout = match cmd {
            1 => std::time::Duration::from_secs(15),
            3 => std::time::Duration::from_secs(3),
            _ => std::time::Duration::from_secs(5),
        };
        let mut msg = Vec::with_capacity(5 + payload.len());
        msg.push(cmd);
        msg.extend_from_slice(&(payload.len() as u32).to_le_bytes());
        msg.extend_from_slice(payload);
        self.stdin.write_all(&msg).map_err(|e| e.to_string())?;
        self.stdin.flush().map_err(|e| e.to_string())?;

        loop {
            let (status, resp_payload) = self.read_reply_timeout(timeout)?;
            match status {
                MSG_HOST_REQUEST => {
                    let (host_status, host_body) = host_handler(&resp_payload);
                    let mut reply_frame = Vec::with_capacity(5 + 4 + host_body.len());
                    reply_frame.push(CMD_HOST_REPLY);
                    reply_frame.extend_from_slice(&((4 + host_body.len()) as u32).to_le_bytes());
                    reply_frame.extend_from_slice(&host_status.to_le_bytes());
                    reply_frame.extend_from_slice(&host_body);
                    self.stdin
                        .write_all(&reply_frame)
                        .map_err(|e| e.to_string())?;
                    self.stdin.flush().map_err(|e| e.to_string())?;
                }
                MSG_HOST_POST => {
                    self.posted_messages.push(resp_payload);
                }
                MSG_HOST_LOG => {
                    if resp_payload.len() >= 4 {
                        let level = i32::from_le_bytes([
                            resp_payload[0],
                            resp_payload[1],
                            resp_payload[2],
                            resp_payload[3],
                        ]);
                        let text = String::from_utf8_lossy(&resp_payload[4..]);
                        match level {
                            1 => log::error!("[shiori4] {text}"),
                            2 => log::warn!("[shiori4] {text}"),
                            3 => log::info!("[shiori4] {text}"),
                            _ => log::debug!("[shiori4] {text}"),
                        }
                    }
                }
                _ => return Ok((status, resp_payload)),
            }
        }
    }
}

#[cfg(windows)]
impl Drop for HostProc {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

#[cfg(not(windows))]
impl HostProc {
    pub(crate) fn call(&mut self, _cmd: u8, _payload: &[u8]) -> Result<(i32, Vec<u8>), String> {
        Err("host unsupported".into())
    }
}

/// PE ヘッダから DLL アーキテクチャ (x86: 0x014C / x64: 0x8664) を判定
#[allow(dead_code)]
pub(crate) fn detect_dll_arch(path: &Path) -> DllArch {
    let Ok(mut file) = std::fs::File::open(path) else {
        return DllArch::Unknown;
    };
    let mut dos_header = [0u8; 0x40];
    if file.read_exact(&mut dos_header).is_err() {
        return DllArch::Unknown;
    }
    if &dos_header[0..2] != b"MZ" {
        return DllArch::Unknown;
    }
    let pe_offset = u32::from_le_bytes([
        dos_header[0x3C],
        dos_header[0x3D],
        dos_header[0x3E],
        dos_header[0x3F],
    ]) as u64;
    if file.seek(SeekFrom::Start(pe_offset)).is_err() {
        return DllArch::Unknown;
    }
    let mut pe_header = [0u8; 6];
    if file.read_exact(&mut pe_header).is_err() {
        return DllArch::Unknown;
    }
    if &pe_header[0..4] != b"PE\0\0" {
        return DllArch::Unknown;
    }
    match u16::from_le_bytes([pe_header[4], pe_header[5]]) {
        0x014C => DllArch::X86,
        0x8664 => DllArch::X64,
        0xAA64 => DllArch::Arm64,
        _ => DllArch::Unknown,
    }
}

/// SHIORI4 v4 からの `host.request`（getproperty / setproperty 等）を処理する
#[allow(dead_code)]
pub(crate) fn handle_shiori4_host_request(req_bytes: &[u8]) -> (i32, Vec<u8>) {
    let Ok(req_str) = std::str::from_utf8(req_bytes) else {
        return (400, Vec::new());
    };
    let mut id: Option<&str> = None;
    let mut ref0: Option<&str> = None;
    let mut ref1: Option<&str> = None;
    for line in req_str.lines() {
        let trimmed = line.trim_end_matches('\r');
        if trimmed.is_empty() {
            continue;
        }
        if let Some((k, v)) = trimmed.split_once(':') {
            let key = k.trim();
            let val = v.trim();
            if key.eq_ignore_ascii_case("id") {
                id = Some(val);
            } else if key.eq_ignore_ascii_case("reference0") {
                ref0 = Some(val);
            } else if key.eq_ignore_ascii_case("reference1") {
                ref1 = Some(val);
            }
        }
    }

    match id {
        Some(i) if i.eq_ignore_ascii_case("getproperty") => {
            let Some(prop_name) = ref0.filter(|s| !s.is_empty()) else {
                return (400, Vec::new());
            };
            let val = crate::shiori::property::evaluate_property_query(prop_name);
            if val.is_empty() {
                (204, Vec::new())
            } else {
                (200, format!("Value: {val}\r\n").into_bytes())
            }
        }
        Some(i) if i.eq_ignore_ascii_case("setproperty") => {
            let Some(prop_name) = ref0.filter(|s| !s.is_empty()) else {
                return (400, Vec::new());
            };
            let _val = ref1.unwrap_or("");
            log::debug!("[shiori4] setproperty ignored/accepted: {prop_name}");
            (204, Vec::new())
        }
        _ => (400, Vec::new()),
    }
}

/// プロキシプロセス (nanai-shiori-proxy) の stdout ストリームから (status, payload) を読み取る
#[allow(dead_code)]
pub(crate) fn read_reply_stream(reader: &mut impl std::io::Read) -> Result<(i32, Vec<u8>), String> {
    const MAX_SHIORI_REPLY_LEN: usize = 64 * 1024 * 1024;
    let mut head = [0u8; 8];
    reader.read_exact(&mut head).map_err(|e| e.to_string())?;
    let status = i32::from_le_bytes(
        head[0..4]
            .try_into()
            .map_err(|_| "Invalid status bytes".to_string())?,
    );
    let len = u32::from_le_bytes(
        head[4..8]
            .try_into()
            .map_err(|_| "Invalid length bytes".to_string())?,
    ) as usize;
    if len > MAX_SHIORI_REPLY_LEN {
        return Err(format!("Invalid SHIORI host reply length: {len}"));
    }
    let mut buf = vec![0u8; len];
    reader.read_exact(&mut buf).map_err(|e| e.to_string())?;
    Ok((status, buf))
}

/// DLL 読み込み時にカレントディレクトリ / DLL 検索パスを一時的に変更・復元する RAII ガード
pub(crate) struct DllDirectoryGuard {
    #[cfg(windows)]
    prev_dir: Option<PathBuf>,
}

impl DllDirectoryGuard {
    pub(crate) fn enter(dll_path: &Path) -> Self {
        #[cfg(windows)]
        {
            let prev_dir = std::env::current_dir().ok();
            if let Some(parent) = dll_path.parent() {
                let _ = std::env::set_current_dir(parent);
            }

            Self { prev_dir }
        }

        #[cfg(not(windows))]
        {
            let _ = dll_path;
            Self {}
        }
    }

    #[allow(dead_code)]
    pub(crate) fn is_active(&self) -> bool {
        true
    }
}

impl Drop for DllDirectoryGuard {
    fn drop(&mut self) {
        #[cfg(windows)]
        {
            if let Some(prev) = &self.prev_dir {
                let _ = std::env::set_current_dir(prev);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::read_reply_stream;
    use std::io::Cursor;

    #[test]
    fn test_read_reply_stream_success() {
        let mut data = Vec::new();
        let status: i32 = 200;
        let payload = b"SHIORI/3.0 200 OK\r\n\r\n";
        data.extend_from_slice(&status.to_le_bytes());
        data.extend_from_slice(&(payload.len() as u32).to_le_bytes());
        data.extend_from_slice(payload);

        let mut cursor = Cursor::new(data);
        let res = read_reply_stream(&mut cursor).expect("expected successful read");
        assert_eq!(res.0, 200);
        assert_eq!(res.1, payload);
    }

    #[test]
    fn test_read_reply_stream_empty_payload() {
        let mut data = Vec::new();
        let status: i32 = 1;
        let payload: &[u8] = b"";
        data.extend_from_slice(&status.to_le_bytes());
        data.extend_from_slice(&(payload.len() as u32).to_le_bytes());

        let mut cursor = Cursor::new(data);
        let res =
            read_reply_stream(&mut cursor).expect("expected successful read of empty payload");
        assert_eq!(res.0, 1);
        assert_eq!(res.1, Vec::<u8>::new());
    }

    #[test]
    fn test_read_reply_stream_truncated_header() {
        let data = vec![0u8; 4]; // only 4 bytes instead of 8
        let mut cursor = Cursor::new(data);
        let res = read_reply_stream(&mut cursor);
        assert!(res.is_err());
    }

    #[test]
    fn test_read_reply_stream_truncated_payload() {
        let mut data = Vec::new();
        let status: i32 = 0;
        let len: u32 = 10;
        data.extend_from_slice(&status.to_le_bytes());
        data.extend_from_slice(&len.to_le_bytes());
        data.extend_from_slice(b"12345"); // only 5 bytes instead of 10

        let mut cursor = Cursor::new(data);
        let res = read_reply_stream(&mut cursor);
        assert!(res.is_err());
    }

    #[test]
    fn test_dll_directory_guard_lifecycle() {
        use super::DllDirectoryGuard;
        use std::path::Path;

        let guard = DllDirectoryGuard::enter(Path::new("dummy/ghost/master/shiori.dll"));
        assert!(guard.is_active());
        drop(guard);
    }

    #[test]
    fn test_detect_dll_arch_pe_variants() {
        use super::{DllArch, detect_dll_arch};

        let make_pe = |machine: u16| -> Vec<u8> {
            let mut buf = vec![0u8; 0x80];
            buf[0] = b'M';
            buf[1] = b'Z';
            buf[0x3C..0x40].copy_from_slice(&0x40u32.to_le_bytes());
            buf[0x40..0x44].copy_from_slice(b"PE\0\0");
            buf[0x44..0x46].copy_from_slice(&machine.to_le_bytes());
            buf
        };

        let dir = std::env::temp_dir();
        let x86_path = dir.join("test_detect_arch_x86.dll");
        let x64_path = dir.join("test_detect_arch_x64.dll");
        let arm64_path = dir.join("test_detect_arch_arm64.dll");
        let bad_path = dir.join("test_detect_arch_invalid.dll");

        std::fs::write(&x86_path, make_pe(0x014C)).unwrap();
        std::fs::write(&x64_path, make_pe(0x8664)).unwrap();
        std::fs::write(&arm64_path, make_pe(0xAA64)).unwrap();
        std::fs::write(&bad_path, b"not a pe file").unwrap();

        assert_eq!(detect_dll_arch(&x86_path), DllArch::X86);
        assert_eq!(detect_dll_arch(&x64_path), DllArch::X64);
        assert_eq!(detect_dll_arch(&arm64_path), DllArch::Arm64);
        assert_eq!(detect_dll_arch(&bad_path), DllArch::Unknown);
        assert_eq!(
            detect_dll_arch(&dir.join("__missing_pe__.dll")),
            DllArch::Unknown
        );

        let _ = std::fs::remove_file(x86_path);
        let _ = std::fs::remove_file(x64_path);
        let _ = std::fs::remove_file(arm64_path);
        let _ = std::fs::remove_file(bad_path);
    }
}
