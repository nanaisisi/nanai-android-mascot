use std::path::Path;

fn main() {
    // SHIORI プロキシ / MCP ブリッジ (tauri_build が bundle resources を検証する前に用意する)
    build_shiori_proxy();
    build_mcp_bridge();

    // Tauri build
    tauri_build::build();

    let target = std::env::var("TARGET").unwrap_or_default();
    if target.contains("android") {
        link_android_clang_rt_builtins();
    }
    if target.contains("android") || target.contains("linux") {
        build_yaya_shiori_posix(&target);
    } else {
        // YAYA C++統合スタブのビルド
        build_yaya_shiori_stub();
    }
}

/// Android ターゲット時、NDK の `libclang_rt.builtins-<arch>-android.a` を静的リンクする。
/// LuaJIT (`pasta_shiori` 経由) の `__builtin___clear_cache` が Rust の `-nodefaultlibs` 下で
/// 未解決 (`U __clear_cache`) となり、Android 実機での `dlopen` 時にクラッシュするのを防ぐ。
fn link_android_clang_rt_builtins() {
    let compiler = cc::Build::new().get_compiler();
    let mut cmd = compiler.to_command();
    cmd.arg("--print-libgcc-file-name");
    let Ok(output) = cmd.output() else {
        println!(
            "cargo:warning=failed to run compiler --print-libgcc-file-name for Android builtins"
        );
        return;
    };
    if !output.status.success() {
        println!("cargo:warning=compiler --print-libgcc-file-name failed for Android builtins");
        return;
    }
    let path_str = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let rt_path = Path::new(&path_str);
    let Some(dir) = rt_path.parent() else {
        return;
    };
    let Some(file_name) = rt_path.file_name().and_then(|s| s.to_str()) else {
        return;
    };
    let Some(lib_name) = file_name
        .strip_prefix("lib")
        .and_then(|s| s.strip_suffix(".a"))
    else {
        return;
    };
    println!("cargo:rustc-link-search=native={}", dir.display());
    println!("cargo:rustc-link-lib=static={lib_name}");
}

/// Windows x64 / ARM64 ターゲット時、SHIORI DLL 用ホスト nam-shiori-host.exe をビルドする（arm64 は本体が aarch64 の場合のみ）
fn build_shiori_proxy() {
    println!("cargo:rerun-if-changed=../crates/nam-shiori-host/src");
    println!("cargo:rerun-if-changed=../crates/nam-shiori-host/Cargo.toml");

    let target = std::env::var("TARGET").unwrap_or_default();
    if !target.contains("windows")
        || (!target.starts_with("x86_64") && !target.starts_with("aarch64"))
    {
        return;
    }

    let cargo = std::env::var("CARGO").unwrap_or_else(|_| "cargo".into());
    let mut proxy_targets = vec![
        ("x86_64-pc-windows-msvc", "64bit"),
        ("i686-pc-windows-msvc", "32bit"),
    ];
    if target.starts_with("aarch64") {
        proxy_targets.push(("aarch64-pc-windows-msvc", "arm64"));
    }

    for (proxy_target, label) in proxy_targets {
        // デッドロック(ファイルロック待ち)回避のため独立した target-dir を使用
        let status = std::process::Command::new(&cargo)
            .args([
                "build",
                "--release",
                "--target",
                proxy_target,
                "--target-dir",
                "../target_shiori_host",
                "--manifest-path",
                "../crates/nam-shiori-host/Cargo.toml",
            ])
            // 親ビルドの設定を引き継がない
            .env_remove("CARGO_ENCODED_RUSTFLAGS")
            .env_remove("RUSTFLAGS")
            .env_remove("CARGO_BUILD_TARGET")
            .env_remove("TARGET")
            .status();

        match status {
            Ok(s) if s.success() => {}
            _ => println!(
                "cargo:warning=nam-shiori-host ({label}) のビルドに失敗: `rustup target add {proxy_target}` を実行してください ({label} SHIORI DLL ホストが使えません)"
            ),
        }
    }
}

/// Windows デスクトップターゲット時、stdio-to-TCP MCP ブリッジ nam-mcp-bridge.exe をビルドする
fn build_mcp_bridge() {
    println!("cargo:rerun-if-changed=../crates/nam-mcp-bridge/src");
    println!("cargo:rerun-if-changed=../crates/nam-mcp-bridge/Cargo.toml");

    let target = std::env::var("TARGET").unwrap_or_default();
    if !target.contains("windows") {
        return;
    }

    let cargo = std::env::var("CARGO").unwrap_or_else(|_| "cargo".into());
    let status = std::process::Command::new(&cargo)
        .args([
            "build",
            "--release",
            "--target-dir",
            "../target_mcp_bridge",
            "--manifest-path",
            "../crates/nam-mcp-bridge/Cargo.toml",
        ])
        .env_remove("CARGO_ENCODED_RUSTFLAGS")
        .env_remove("RUSTFLAGS")
        .env_remove("CARGO_BUILD_TARGET")
        .env_remove("TARGET")
        .status();

    match status {
        Ok(s) if s.success() => {}
        _ => println!("cargo:warning=nam-mcp-bridge のビルドに失敗しました"),
    }
}

fn build_yaya_shiori_stub() {
    println!("cargo:rerun-if-changed=../cpp");

    let mut build = cc::Build::new();

    // C++標準とコンパイラ設定
    build.cpp(true).std("c++17");

    let target = std::env::var("TARGET").unwrap_or_default();
    if target.contains("windows") {
        build.define("WIN32", None);
        let target_env = std::env::var("CARGO_CFG_TARGET_ENV").unwrap_or_default();
        if target_env == "msvc" {
            build.flag("-EHsc");
        } else {
            build.flag("-mthreads");
        }
    } else if target.contains("darwin") {
        let sysroot_output = std::process::Command::new("xcrun")
            .args(["--sdk", "macosx", "--show-sdk-path"])
            .output();
        if let Ok(output) = sysroot_output {
            let sysroot = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if !sysroot.is_empty() {
                build.flag(format!("-isysroot{}", sysroot));
            }
        }
    } else if target.contains("linux") {
        build
            .define("POSIX", None)
            .flag_if_supported("-fexceptions")
            .flag_if_supported("-frtti");
    }

    let cpp_interface_dir = Path::new("../cpp");
    let yaya_dir = Path::new("../cpp/yaya-shiori");

    // YAYAディレクトリをインクルードパスに追加
    if yaya_dir.exists() {
        build.include(yaya_dir);
    }
    build.include(cpp_interface_dir);

    // Rust統合インターフェイス（スタブ実装を使用）
    build.file(cpp_interface_dir.join("yaya_rust_interface_stub.cpp"));

    // ビルド実行
    build.compile("yaya_shiori_stub");

    println!("cargo:rustc-link-lib=static=yaya_shiori_stub");
}

fn write_if_changed(path: &Path, content: &[u8]) {
    if let Ok(existing) = std::fs::read(path)
        && existing == content
    {
        return;
    }
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    std::fs::write(path, content).expect("failed to write converted YAYA source");
}

fn build_yaya_shiori_posix(target: &str) {
    let is_android = target.contains("android");
    let yaya_dir = Path::new("../cpp/yaya-shiori");
    let cpp_dir = Path::new("../cpp");
    let shim_dir = Path::new("../cpp/android_iconv_shim");
    println!("cargo:rerun-if-changed=../cpp/yaya_rust_interface.cpp");
    println!("cargo:rerun-if-changed=../cpp/yaya_rust_interface.h");
    if is_android {
        println!("cargo:rerun-if-changed=../cpp/android_iconv_shim/iconv.h");
        println!("cargo:rerun-if-changed=../cpp/android_iconv_shim/nanai_android_compat.h");
    }

    if !yaya_dir.join("aya5.cpp").exists() {
        println!(
            "cargo:warning=cpp/yaya-shiori が未初期化または存在しないためスタブビルドへフォールバックします"
        );
        build_yaya_shiori_stub();
        return;
    }

    let out_dir = std::path::PathBuf::from(std::env::var("OUT_DIR").expect("OUT_DIR not set"));
    let utf8_root = out_dir.join("yaya_utf8");

    let cpp_sources = [
        "aya5.cpp",
        "ayavm.cpp",
        "basis.cpp",
        "ccct.cpp",
        "comment.cpp",
        "digest.cpp",
        "dir_enum.cpp",
        "duplevinfo.cpp",
        "file.cpp",
        "file1.cpp",
        "function.cpp",
        "globalvariable.cpp",
        "html.cpp",
        "jsonxml.cpp",
        "lib.cpp",
        "lib1.cpp",
        "localvariable.cpp",
        "log.cpp",
        "logexcode.cpp",
        "manifest.cpp",
        "messages.cpp",
        "misc.cpp",
        "mt19937ar.cpp",
        "parser0.cpp",
        "parser1.cpp",
        "proccapture.cpp",
        "selecter.cpp",
        "sqlitedb.cpp",
        "sysfunc.cpp",
        "value.cpp",
        "variable.cpp",
        "workthread.cpp",
        "wsex.cpp",
        "yamltoml.cpp",
        "posix_utils.cpp",
        "tinyxml2/tinyxml2.cpp",
        "uka_regexp/uka_regexp.cpp",
    ];

    let mut converted_cpp_paths = Vec::with_capacity(cpp_sources.len());
    for rel in cpp_sources {
        let src_path = yaya_dir.join(rel);
        println!("cargo:rerun-if-changed={}", src_path.display());
        let raw_bytes = std::fs::read(&src_path)
            .unwrap_or_else(|e| panic!("failed to read {}: {e}", src_path.display()));
        let (decoded, _, _) = encoding_rs::SHIFT_JIS.decode(&raw_bytes);
        let canonical_src = std::fs::canonicalize(&src_path).unwrap_or_else(|_| src_path.clone());
        let escaped_path = canonical_src.to_string_lossy().replace('\\', "/");
        let content = format!("#line 1 \"{escaped_path}\"\n{decoded}");
        let out_path = utf8_root.join(rel);
        write_if_changed(&out_path, content.as_bytes());
        converted_cpp_paths.push(out_path);
    }

    let mut cpp_build = cc::Build::new();
    cpp_build
        .cpp(true)
        .std("c++14")
        .define("POSIX", None)
        .define("_FILE_OFFSET_BITS", Some("64"))
        .flag_if_supported("-fexceptions")
        .flag_if_supported("-frtti")
        .flag_if_supported("-Wno-everything")
        .flag_if_supported("-w");
    if is_android {
        let compat_header = std::fs::canonicalize(shim_dir.join("nanai_android_compat.h"))
            .unwrap_or_else(|_| shim_dir.join("nanai_android_compat.h"));
        let compat_header_str = compat_header.to_string_lossy().replace('\\', "/");
        cpp_build
            .define("ANDROID", None)
            .flag("-include")
            .flag(&compat_header_str)
            .include(shim_dir);
    }
    cpp_build
        .include(yaya_dir)
        .include(yaya_dir.join("tinyxml2"))
        .include(yaya_dir.join("uka_regexp"))
        .include(cpp_dir);
    for p in &converted_cpp_paths {
        cpp_build.file(p);
    }
    cpp_build.file(cpp_dir.join("yaya_rust_interface.cpp"));
    cpp_build.compile("yaya_shiori_native");

    let c_sources = [
        "sqlite3_yaya.c",
        "parson/parson.c",
        "gumbo/src/attribute.c",
        "gumbo/src/char_ref.c",
        "gumbo/src/char_ref_gperf.c",
        "gumbo/src/error.c",
        "gumbo/src/parser.c",
        "gumbo/src/string_buffer.c",
        "gumbo/src/string_piece.c",
        "gumbo/src/tag.c",
        "gumbo/src/tokenizer.c",
        "gumbo/src/utf8.c",
        "gumbo/src/util.c",
        "gumbo/src/vector.c",
    ];
    let mut c_build = cc::Build::new();
    c_build
        .cpp(false)
        .define("POSIX", None)
        .define("_FILE_OFFSET_BITS", Some("64"))
        .flag_if_supported("-Wno-everything")
        .flag_if_supported("-w")
        .include(yaya_dir);
    if is_android {
        c_build.define("ANDROID", None);
    }
    for rel in c_sources {
        let p = yaya_dir.join(rel);
        println!("cargo:rerun-if-changed={}", p.display());
        c_build.file(p);
    }
    c_build.compile("yaya_shiori_c_deps");

    println!("cargo:rustc-link-lib=dl");
    println!("cargo:rustc-link-lib=m");
    if !is_android {
        println!("cargo:rustc-link-lib=pthread");
    }
}
