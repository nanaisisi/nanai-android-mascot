# type,種別

- **規格**: [type.md](https://ukatech.shillest.net/ukadoc-spec/descript_install.html#install-txt) (ukadoc-spec/descript/install/install-txt/type.md)
- **検索語**: type
- **対応状況**: ✅ 対応済

## 突合結果

`src-tauri/src/commands/install/archive.rs` において `type` キー（`ghost`, `balloon`, `shell`, `plugin`, `headline`, `supplement`, `package`）をパースし、インストールターゲット種別を判定・振り分ける実装が行われている。

## 実装箇所

- `crates/shiori-host32/src/ffi.rs:3` `pub type H = *mut c_void;`
- `crates/shiori-host32/src/ffi.rs:4` `pub type LoadFn = unsafe extern "C" fn(H, i32) -> i32;`
- `crates/shiori-host32/src/ffi.rs:5` `pub type UnloadFn = unsafe extern "C" fn() -> i32;`
- `crates/shiori-host32/src/ffi.rs:6` `pub type RequestFn = unsafe extern "C" fn(H, *mut i32) -> H;`
- `crates/shiori-host32/src/main.rs:208` `"--crate-type=cdylib",`
