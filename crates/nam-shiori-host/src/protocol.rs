use super::ffi::{to_hglobal, GlobalFree, LoadFn, RequestFn, UnloadFn};
use std::ffi::c_long;
use std::io::{Read, Write};

pub const CMD_LOAD: u8 = 1;
pub const CMD_REQUEST: u8 = 2;
pub const CMD_UNLOAD: u8 = 3;
pub const CMD_NOTIFY: u8 = 4;
pub const CMD_HOST_REPLY: u8 = 10;

pub const MSG_HOST_REQUEST: i32 = -1000;
pub const MSG_HOST_POST: i32 = -1001;
pub const MSG_HOST_LOG: i32 = -1002;

pub fn reply(out: &mut impl Write, status: i32, payload: &[u8]) {
    let _ = out.write_all(&status.to_le_bytes());
    let _ = out.write_all(&(payload.len() as u32).to_le_bytes());
    let _ = out.write_all(payload);
    let _ = out.flush();
}

pub fn read_frame(reader: &mut impl Read) -> Option<(u8, Vec<u8>)> {
    let mut head = [0u8; 5];
    if reader.read_exact(&mut head).is_err() {
        return None;
    }
    let cmd = head[0];
    let len = u32::from_le_bytes([head[1], head[2], head[3], head[4]]) as usize;
    let mut payload = vec![0u8; len];
    if reader.read_exact(&mut payload).is_err() {
        return None;
    }
    Some((cmd, payload))
}

pub fn process_single_command(
    cmd: u8,
    payload: &[u8],
    stdout: &mut impl Write,
    f_load: LoadFn,
    f_unload: UnloadFn,
    f_req: RequestFn,
) -> bool {
    match cmd {
        CMD_LOAD => unsafe {
            crate::log_debug("processing command 1 (load)...");
            let h = to_hglobal(payload);
            crate::log_debug("calling f_load...");
            let r = f_load(h, payload.len() as c_long);
            crate::log_debug(&format!("f_load finished with code: {r}"));
            reply(stdout, r as i32, &[]);
            true
        },
        CMD_REQUEST | CMD_NOTIFY => unsafe {
            crate::log_debug("processing command (request/notify)...");
            let req_str = String::from_utf8_lossy(payload);
            let snippet: String = req_str.chars().take(100).collect();
            crate::log_debug(&format!("request payload snippet: {}", snippet));
            let h = to_hglobal(payload);
            let mut n = payload.len() as c_long;
            crate::log_debug("calling f_req...");
            let res = f_req(h, &mut n);
            crate::log_debug(&format!("f_req finished, res ptr: {:p}, len: {n}", res));
            if res.is_null() || n <= 0 {
                reply(stdout, 0, &[]);
            } else {
                let s = std::slice::from_raw_parts(res as *const u8, n as usize);
                reply(stdout, 0, s);
                GlobalFree(res);
            }
            true
        },
        CMD_UNLOAD => {
            let r = unsafe { f_unload() };
            reply(stdout, r as i32, &[]);
            false
        }
        _ => {
            reply(stdout, -1, &[]);
            true
        }
    }
}

pub fn run_command_loop(
    stdin: &mut impl Read,
    stdout: &mut impl Write,
    f_load: LoadFn,
    f_unload: UnloadFn,
    f_req: RequestFn,
    is_loadu: bool,
) {
    let ready_payload: &[u8] = if is_loadu {
        b"ready:loadu"
    } else {
        b"ready:load"
    };
    reply(stdout, 1, ready_payload);

    while let Some((cmd, payload)) = read_frame(stdin) {
        if !process_single_command(cmd, &payload, stdout, f_load, f_unload, f_req) {
            break;
        }
    }
}
