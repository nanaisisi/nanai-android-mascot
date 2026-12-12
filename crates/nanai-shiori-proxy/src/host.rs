use super::ffi::{reset_dll_directory, set_dll_directory, LoadFn, RequestFn, UnloadFn};
use super::protocol::run_command_loop;
use libloading::{Library, Symbol};
use std::io::{Read, Write};
use std::path::Path;

pub fn load_and_run(dll: &str, stdin: &mut impl Read, stdout: &mut impl Write) -> Result<(), i32> {
    let dll_path = Path::new(dll);
    if let Some(parent) = dll_path.parent() {
        set_dll_directory(parent);
    }

    let lib = unsafe { Library::new(dll) }.map_err(|e| {
        eprintln!("load failed: {e}");
        reset_dll_directory();
        2
    })?;

    // loadu 優先検索、存在しなければ従来の load にフォールバック
    let (f_load, is_loadu, f_unload, f_req): (LoadFn, bool, UnloadFn, RequestFn) = unsafe {
        let (a, is_loadu): (LoadFn, bool) = if let Ok(sym) = lib.get::<LoadFn>(b"loadu") {
            (*sym, true)
        } else {
            let sym = lib.get::<LoadFn>(b"load").map_err(|e| {
                eprintln!("neither loadu nor load found: {e}");
                reset_dll_directory();
                3
            })?;
            (*sym, false)
        };
        let b: Symbol<UnloadFn> = lib.get(b"unload").map_err(|e| {
            eprintln!("unload symbol not found: {e}");
            reset_dll_directory();
            3
        })?;
        let c: Symbol<RequestFn> = lib.get(b"request").map_err(|e| {
            eprintln!("request symbol not found: {e}");
            reset_dll_directory();
            3
        })?;
        (a, is_loadu, *b, *c)
    };

    run_command_loop(stdin, stdout, f_load, f_unload, f_req, is_loadu);
    reset_dll_directory();
    Ok(())
}
