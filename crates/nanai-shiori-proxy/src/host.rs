use super::ffi::{load_library_ex, LoadFn, RequestFn, UnloadFn};
use super::protocol::{
    read_frame, reply, run_command_loop, CMD_HOST_REPLY, CMD_LOAD, CMD_NOTIFY, CMD_REQUEST,
    CMD_UNLOAD, MSG_HOST_LOG, MSG_HOST_POST, MSG_HOST_REQUEST,
};
use libloading::Symbol;
use shiori4_abi::{
    ShioriApi, ShioriGetApiFn, ShioriHost, ShioriHostBox, ShioriInstance, ShioriResponse,
    ShioriStatus, SHIORI_204_NO_CONTENT, SHIORI_ABI_VERSION, SHIORI_ABI_VERSION_3,
    SHIORI_E_INVALID_UTF8, SHIORI_E_PANIC, SHIORI_E_SHUTDOWN, SHIORI_GET_API_SYMBOL,
};
use std::io::{Read, Write};
use std::path::Path;
use std::sync::{mpsc, Mutex};

struct ProxyHost {
    out_tx: mpsc::Sender<(i32, Vec<u8>)>,
    host_reply_rx: Mutex<mpsc::Receiver<Vec<u8>>>,
}

impl ShioriHost for ProxyHost {
    fn request(&self, req: &[u8]) -> ShioriResponse {
        if self.out_tx.send((MSG_HOST_REQUEST, req.to_vec())).is_err() {
            return ShioriResponse::error();
        }
        let Ok(rx) = self.host_reply_rx.lock() else {
            return ShioriResponse::error();
        };
        let Ok(payload) = rx.recv() else {
            return ShioriResponse::error();
        };
        if payload.len() < 4 {
            return ShioriResponse::error();
        }
        let status = i32::from_le_bytes([payload[0], payload[1], payload[2], payload[3]]);
        let body = payload[4..].to_vec();
        ShioriResponse::with_status(status, body)
    }

    fn post(&self, msg: &[u8]) -> ShioriStatus {
        if self.out_tx.send((MSG_HOST_POST, msg.to_vec())).is_err() {
            SHIORI_E_SHUTDOWN
        } else {
            SHIORI_204_NO_CONTENT
        }
    }

    fn log(&self, level: i32, msg: &str) {
        let mut payload = Vec::with_capacity(4 + msg.len());
        payload.extend_from_slice(&level.to_le_bytes());
        payload.extend_from_slice(msg.as_bytes());
        let _ = self.out_tx.send((MSG_HOST_LOG, payload));
    }
}

fn ensure_trailing_separator(dir: &str) -> String {
    if dir.ends_with('/') || dir.ends_with('\\') {
        dir.to_string()
    } else {
        format!("{dir}{}", std::path::MAIN_SEPARATOR)
    }
}

fn run_shiori4_loop(
    api: &ShioriApi,
    is_v4: bool,
    stdin: &mut (impl Read + Send),
    stdout: &mut (impl Write + Send),
) {
    let (out_tx, out_rx) = mpsc::channel::<(i32, Vec<u8>)>();
    let (cmd_tx, cmd_rx) = mpsc::channel::<(u8, Vec<u8>)>();
    let (host_reply_tx, host_reply_rx) = mpsc::channel::<Vec<u8>>();

    let ready_payload: &[u8] = if is_v4 {
        b"ready:shiori4:v4"
    } else {
        b"ready:shiori4:v3"
    };
    let _ = out_tx.send((1, ready_payload.to_vec()));

    let host_box = ShioriHostBox::new(ProxyHost {
        out_tx: out_tx.clone(),
        host_reply_rx: Mutex::new(host_reply_rx),
    });

    std::thread::scope(|s| {
        s.spawn(move || {
            for (st, body) in out_rx {
                reply(stdout, st, &body);
            }
        });

        s.spawn(move || {
            while let Some((cmd, payload)) = read_frame(stdin) {
                if cmd == CMD_HOST_REPLY {
                    if host_reply_tx.send(payload).is_err() {
                        break;
                    }
                } else if cmd_tx.send((cmd, payload)).is_err() {
                    break;
                }
            }
        });

        let mut instance: Option<ShioriInstance<'_>> = None;

        while let Ok((cmd, payload)) = cmd_rx.recv() {
            match cmd {
                CMD_LOAD => {
                    instance = None;
                    let Ok(dir_str) = std::str::from_utf8(&payload) else {
                        let _ = out_tx.send((0, Vec::new()));
                        continue;
                    };
                    let dir_with_sep = ensure_trailing_separator(dir_str);
                    let loaded = if is_v4 {
                        api.load(&host_box, &dir_with_sep)
                    } else {
                        api.load_v3(&dir_with_sep)
                    };
                    if let Some(inst) = loaded {
                        instance = Some(inst);
                        let _ = out_tx.send((1, Vec::new()));
                    } else {
                        let _ = out_tx.send((0, Vec::new()));
                    }
                }
                CMD_REQUEST => {
                    let Some(inst) = instance.as_mut() else {
                        let _ = out_tx.send((-1, Vec::new()));
                        continue;
                    };
                    let Ok(req_str) = std::str::from_utf8(&payload) else {
                        let _ = out_tx.send((SHIORI_E_INVALID_UTF8, Vec::new()));
                        continue;
                    };
                    match inst.request(req_str) {
                        Ok(resp) => {
                            let _ = out_tx.send((resp.status, resp.body.to_vec()));
                        }
                        Err(err_st) => {
                            let _ = out_tx.send((err_st, Vec::new()));
                            if err_st == SHIORI_E_PANIC {
                                instance = None;
                                break;
                            }
                        }
                    }
                }
                CMD_NOTIFY => {
                    let Some(inst) = instance.as_mut() else {
                        let _ = out_tx.send((-1, Vec::new()));
                        continue;
                    };
                    let Ok(req_str) = std::str::from_utf8(&payload) else {
                        let _ = out_tx.send((SHIORI_E_INVALID_UTF8, Vec::new()));
                        continue;
                    };
                    match inst.notify(req_str) {
                        Ok(st) => {
                            let _ = out_tx.send((st, Vec::new()));
                        }
                        Err(err_st) => {
                            let _ = out_tx.send((err_st, Vec::new()));
                            if err_st == SHIORI_E_PANIC {
                                instance = None;
                                break;
                            }
                        }
                    }
                }
                CMD_UNLOAD => {
                    drop(instance.take());
                    let _ = out_tx.send((1, Vec::new()));
                    break;
                }
                _ => {
                    let _ = out_tx.send((-1, Vec::new()));
                }
            }
        }

        drop(instance);
        drop(out_tx);
    });
}

pub fn load_and_run(
    dll: &str,
    stdin: &mut (impl Read + Send),
    stdout: &mut (impl Write + Send),
) -> Result<(), i32> {
    let dll_path = Path::new(dll);
    let lib = load_library_ex(dll_path).map_err(|e| {
        eprintln!("load failed: {e}");
        2
    })?;

    // SHIORI4 C ABI (shiori_get_api) を最優先で探索
    if let Ok(get_api_sym) = unsafe { lib.get::<ShioriGetApiFn>(SHIORI_GET_API_SYMBOL) } {
        let get_api: ShioriGetApiFn = *get_api_sym;
        let api_v4 =
            unsafe { ShioriApi::from_raw(get_api(SHIORI_ABI_VERSION), SHIORI_ABI_VERSION) };
        if let Ok(api) = api_v4 {
            run_shiori4_loop(api, true, stdin, stdout);
            return Ok(());
        }
        let api_v3 =
            unsafe { ShioriApi::from_raw(get_api(SHIORI_ABI_VERSION_3), SHIORI_ABI_VERSION_3) };
        if let Ok(api) = api_v3 {
            run_shiori4_loop(api, false, stdin, stdout);
            return Ok(());
        }
        eprintln!("shiori_get_api returned unsupported ABI version");
        return Err(3);
    }

    // 従来型 SHIORI/3.0: loadu 優先検索、存在しなければ load にフォールバック
    let (f_load, is_loadu, f_unload, f_req): (LoadFn, bool, UnloadFn, RequestFn) = unsafe {
        let (a, is_loadu): (LoadFn, bool) = if let Ok(sym) = lib.get::<LoadFn>(b"loadu") {
            (*sym, true)
        } else {
            let sym = lib.get::<LoadFn>(b"load").map_err(|e| {
                eprintln!("neither loadu nor load found: {e}");
                3
            })?;
            (*sym, false)
        };
        let b: Symbol<UnloadFn> = lib.get(b"unload").map_err(|e| {
            eprintln!("unload symbol not found: {e}");
            3
        })?;
        let c: Symbol<RequestFn> = lib.get(b"request").map_err(|e| {
            eprintln!("request symbol not found: {e}");
            3
        })?;
        (a, is_loadu, *b, *c)
    };

    run_command_loop(stdin, stdout, f_load, f_unload, f_req, is_loadu);
    Ok(())
}
