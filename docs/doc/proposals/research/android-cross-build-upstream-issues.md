# Android クロスビルド上流課題調査・切り分け記録 (`luajit-src` / `embed-resource` / `pasta_shiori`)

- **作成日**: 2026-12-26（最終更新: 2026-12-29）
- **対象依存チェーン**: `pasta_shiori 0.7.5` → `pasta_lua 0.7.5` → `mlua 0.12` → `mlua-sys 0.14.0` → `luajit-src 210.7.5+63c8f1a`（`LuaJIT/LuaJIT` `63c8f1a`）、および `pasta_shiori 0.7.5` → `embed-resource 3.0.12`
- **関連ドキュメント**:
  - [開発時トラブル集（セクション 1.6）](../../developer/release-and-ops/dev-troubleshooting.md)
  - [SHIORI 対応検討・実行アーキテクチャ設計](../../developer/architecture/shiori-support-design.md)
  - [Cargo 設定分離検討書（セクション 6.1）](../studies/cargo-config-separation-study.md)
- **本リポジトリ側の回避実装**:
  - [scripts/run-cargo-with-env.mjs](../../../../scripts/run-cargo-with-env.mjs)
  - [scripts/luajit-host-cc.mjs](../../../../scripts/luajit-host-cc.mjs)
  - [scripts/android-noop-rc.cmd](../../../../scripts/android-noop-rc.cmd) / [scripts/android-noop-rc.mjs](../../../../scripts/android-noop-rc.mjs)
  - [.github/workflows/ci.yml](../../../../.github/workflows/ci.yml) / [.github/workflows/release.yml](../../../../.github/workflows/release.yml)

---

## 1. 全体サマリーと上流スタンスの整理

`pasta_shiori 0.7.5` を組み込んだ Android クロスビルド（特に Windows ホストおよび Linux CI の `cargo tauri android build`）において顕在化した問題は、大きく **`luajit-src` 系統**と **`embed-resource` 系統**の 2 つに分かれます。

| 階層 / リポジトリ | 役割・問題の本質 | 上流の現状（2026-12-29 調査） | 対応・起票方針 |
| :--- | :--- | :--- | :--- |
| **`LuaJIT/LuaJIT`** | 最上流 `luajit2/src/Makefile` | Windows ホストのクロスビルドは公式非サポート（[#954](https://github.com/LuaJIT/LuaJIT/issues/954)）、`TARGET_TESTUNWIND` は `WONTFIX`（[#1241](https://github.com/LuaJIT/LuaJIT/issues/1241)） | **起票不要**（本家では今後も直らない） |
| **`mlua-rs/luajit-src-rs`** | Rust ビルドスクリプト（`src/lib.rs`） | `main` (`15ffcae`) で未修正・重複 Issue なし。`.exe` 欠落・フラグなし `TARGET_AR` の `rcus` 欠落・`-fPIC` の `XCFLAGS` 漏れは 100% 当クレート自身の責務 | **出すならここが本命**（A 層＋`-fPIC` 移行が最有力） |
| **`nabijaczleweli/rust-embed-resource`** | Windows リソース埋込（`src/windows_msvc.rs`） | 同一根因の [#85](https://github.com/nabijaczleweli/rust-embed-resource/issues/85) が OPEN・9 か月以上未応答、`master` (`84389de`) でも未修正 | **当面起票不要**（`android-noop-rc` で回避維持、出すとしても `#85` 補足程度） |
| **`ekicyou/pasta`** | `pasta_shiori/build.rs` 呼び出し側 | `embed-resource` のドキュメント通り「非 Windows では何もしない」前提で呼んだだけの被害者側 | **起票不要** |

---

## 2. `luajit-src` 系統の切り分け（4 現象・2 層構造）

Windows ホスト（`x86_64-pc-windows-msvc` + Android NDK + LLVM `clang` + GNU `make`、MinGW なし）から Android 向けにビルドするシナリオで連続して踏む 4 現象は、責任境界の異なる 2 層に分かれます。

| 層 | 現象 | 原因の所在 | 発生条件 | 上流での評価 |
| :--- | :--- | :--- | :--- | :--- |
| **A: `luajit-src` 自身の明確なバグ** | ① `llvm-strip` / `llvm-ar` 探索時の `.exe`（`EXE_SUFFIX`）欠落 | `luajit-src` (`src/lib.rs:199-227`) | Windows ホストからのクロスビルド全般（MinGW 有無を問わず発生） | **非常に高い**（明白なバグ・最小修正） |
| **A: `luajit-src` 自身の明確なバグ** | ② `TARGET_AR` に `rcus` がない場合の `unknown option j` | `luajit-src` (`src/lib.rs:199-211`) と `cc` / `cargo-mobile2` 環境変数規約の衝突 | `TARGET_AR` に単体バイナリパスが設定される環境（**Linux CI `ubuntu-latest` でも実再現確認済み**） | **非常に高い**（Windows / Linux 共通で再現・実害が明確） |
| **A〜B 境界: `luajit-src` 側のフラグ配置ミス** | ③a `XCFLAGS=-fPIC` が `HOST_ACFLAGS` へ漏れ、MSVC ターゲット `HOST_CC` を壊す | `luajit-src` (`src/lib.rs:229`)。本家 LuaJIT [#1177](https://github.com/LuaJIT/LuaJIT/issues/1177) の通り `-fPIC` 注入は `luajit-src` 固有 | Windows MSVC ホストの `clang` 等で `host/minilua.o` をビルド時 | **高い**（`TARGET_CFLAGS` へ移すのが Makefile の正道） |
| **B: 上流 LuaJIT `Makefile` の Unix/MinGW 前提との摩擦** | ③b `MINILUA_LIBS=-lm` が MSVC `clang` で通らない | 上流 `luajit2/src/Makefile`（`src/lib.rs` から `MINILUA_LIBS=""` で上書き可） | MinGW `gcc` を使わず MSVC `clang` を `HOST_CC` にする場合 | **要相談**（上流 CI で MSVC ホストを継続保証しにくいため断られる可能性あり） |
| **B: 上流 LuaJIT `Makefile` の Unix/MinGW 前提との摩擦** | ④ `TERM` 設定時の `HOST_SYS` 誤判定（`uname -s` 失敗）と `TARGET_TESTUNWIND` 失敗による `lj_err.c:492` エラー | 上流 `luajit2/src/Makefile:157, 341`（`src/lib.rs` 側で補完可能） | Windows ホスト上で `x86_64-linux-android` 等をビルドする場合 | **要注意**（Mike Pall [#954](https://github.com/LuaJIT/LuaJIT/issues/954) の注意通り、`armv7-linux-androideabi` 等の `.eh_frame` 非出力 ABI へ一律 `E` を強制すると壊れる恐れあり） |

### 2.1 `LuaJIT/LuaJIT` 本家の一次見解（2026-12-29 確認）

- [#954 (CLOSED)](https://github.com/LuaJIT/LuaJIT/issues/954): Windows → Android `x86_64` の `Broken build system -- only use the provided Makefiles!` に対し、Mike Pall が「First, cross-compilation is not supported for Windows hosts -- you're on your own.」と明言。`src/Makefile` の `TARGET_TESTUNWIND` が POSIX シェル＋`grep` 前提で失敗する点と、x64 ターゲット（Android 含む）では `-DLUAJIT_UNWIND_EXTERNAL` が必須である点も回答。
- [#1241 (CLOSED / `wontfix`)](https://github.com/LuaJIT/LuaJIT/issues/1241): `TARGET_TESTUNWIND` の `grep` 判定行の改善提案を Mike Pall が `WONTFIX` でクローズ。
- [#1177 (CLOSED)](https://github.com/LuaJIT/LuaJIT/issues/1177): 本家 `Makefile` は `libluajit.a` への `-fPIC` を既定にしない方針。
- [#1397 (CLOSED)](https://github.com/LuaJIT/LuaJIT/issues/1397): Windows での `/dev/null` 非互換は `#1355` のリバート（`#1411`）で対応しており、Windows 非 POSIX シェル向け `Makefile` 拡張の方針はない。
- **設計への帰結**: `luajit2` サブモジュール（`Makefile`）を独自改変するのではなく、`luajit-src` の `src/lib.rs` 側の環境変数レイヤーで吸収するのが本家追従を壊さない設計となる。

---

## 3. `embed-resource 3.0.12` 系統の切り分け (`pasta.lib: unknown file type`)

### 3.1 現象と根本原因

Windows MSVC ホストから Android（`aarch64-linux-android`）向けに `pasta_shiori 0.7.5`（`crate-type = ["cdylib", "rlib"]`）をビルドすると、リンク時に以下で失敗します。

```text
ld.lld: error: .../target/aarch64-linux-android/release/build/pasta_shiori/.../out/pasta.lib: unknown file type
clang: error: linker command failed with exit code 1
```

- **一次原因（`embed-resource 3.0.12` の明確なバグ）**:
  - `embed-resource` はドキュメント上で「非 Windows ターゲットでは何もしない（`CompilationResult::NotWindows` を返す）」と明記しているにもかかわらず、`src/windows_msvc.rs:24-27` の `ResourceCompiler::is_supported()` が `CARGO_CFG_TARGET_OS` / `TARGET` を確認せず無条件で `None`（サポート対象）を返している。
  - その結果、Windows MSVC ホストでビルドされた `build.rs` が Android ターゲットであっても `rc.exe` を実行し、Windows COFF 形式の `pasta.lib` を `cargo:rustc-link-arg-cdylib=...` へ渡してしまう。
- **Linux CI で再現しない理由**:
  - Linux ホストでは `src/non_windows.rs` が使われ、`Compiler::probe()` が `TARGET` 末尾を確認して非 Windows ターゲットでは `NotWindows` を返すため。
- **落とし穴（`.cargo/config.open.toml` に `RC_*` を置いてはいけない理由）**:
  - `src/non_windows.rs:41-44` は `TARGET` 判定より先に `RC_<target>` の有無を見てコンパイラ判定へ入るため、Windows 回避用の `RC_aarch64_linux_android` 等を共有 `.cargo/config.open.toml` へ書くと Linux CI が逆に壊れる。

### 3.2 `nabijaczleweli/rust-embed-resource` の既存 Issue / `master` 調査結果

- **同一根因の既存 OPEN Issue**: [#85 (OPEN, 2026-03-25, コメント 0 件)](https://github.com/nabijaczleweli/rust-embed-resource/issues/85) — `problem with [cfg] vs CARGO_CFG_TARGET_ENV when choosing *::ResourceCompiler implementation`（Windows MSVC ホスト → `i686-pc-windows-gnu` の文脈。非 Windows ターゲットの報告はまだなし）。
- **最新 `master` (`84389de`, 2026-11-21)**: `src/windows_msvc.rs` の `is_supported()` がターゲット OS を見ない点は未修正。なお `#96` 対応で `cargo:rustc-link-arg*=` 経由の出力名が `.lib` → `.res` へ変更されているが、COFF 出力自体は変わらず、本リポジトリの [android-noop-rc.mjs](../../../../scripts/android-noop-rc.mjs) は `/fo` 引数先へ直接空アーカイブを書くため `.res` 化後もそのまま動作する。

---

## 4. 先行実装比較：`ukagaka-irono/pono-droid` のアプローチ

`ukagaka-irono/pono-droid`（`shiori-yaya/build.gradle.kts` の `prepareRustShioriSources`、`shiori-yaya/src/main/rust/pasta/Cargo.toml`、`shiori-yaya/src/main/cpp/CMakeLists.txt`）は、両問題を以下の構成で構造的に回避しています。

- **`luajit-src` 回避＋LuaJIT FFI 封じ**: `mlua` の feature を `luajit52` から PUC Lua 5.4（`lua54`, `vendored`, `serialize`）へ差し替え、CMake の `CFLAGS` に `-DLUA_UCID`（UTF-8 識別子許可）を付与。LuaJIT 固有差分は `runtime_config.rs`（`std_jit` / `std_ffi` / `std_bit` → `StdLib::NONE`）および `searcher.rs`（`package.loaders` → `package.searchers`）へのビルド前パッチで吸収。
- **`embed-resource` 回避**: `pasta_shiori/Cargo.toml` の `crate-type` を `["cdylib", "rlib"]` から `["staticlib"]` に差し替え、`compile_for_cdylib()` による `cargo:rustc-link-arg-cdylib=...` を無効化したうえで CMake から `jni_pasta.cpp` とリンクして `libpasta.so` を生成。
- **`nam` への示唆**: 当面は `crates.io` の `pasta_shiori` を無改変利用しつつ回避ラッパーで運用し、将来的に Android での LuaJIT ビルド保守や FFI サンドボックス隔離を強化したくなった際の有力な設計選択肢として参照する。

---

## 5. 上流修正の下流伝播と `nam` 側回避策の撤去条件

実際の依存バージョン指定を確認した結果、両系統とも中間クレートのリリース待ちなしに最下流の `nam` まで直接伝播します。

- `mlua-sys 0.14.0`: `luajit-src = ">= 210.7.0, < 210.8.0"` → `luajit-src 210.7.6` が出れば `cargo update -p luajit-src` で即反映。
- `pasta_shiori 0.7.5`: `embed-resource = "3"` → `embed-resource 3.0.13` が出れば `cargo update -p embed-resource` で即反映。

| 上流に反映された修正 | `nam` 側で撤去できるワークアラウンド |
| :--- | :--- |
| **`luajit-src` A 層**（`.exe` + `TARGET_AR` の `rcus`） | Linux CI（[ci.yml](../../../../.github/workflows/ci.yml) / [release.yml](../../../../.github/workflows/release.yml)）の `llvm-ar` ラッパー＋一時 `.cargo/config.local.toml` 生成、および Windows 側 `TARGET_STRIP` / `GNUMAKEFLAGS` |
| **`luajit-src` B 層**（`-fPIC` 移行 + MSVC 補完） | [scripts/luajit-host-cc.mjs](../../../../scripts/luajit-host-cc.mjs) および [scripts/run-cargo-with-env.mjs](../../../../scripts/run-cargo-with-env.mjs) の `HOST_CC` / `HOST_SYS` / `HOST_MSYS` / `TARGET_TESTUNWIND` |
| **`embed-resource`**（`windows_msvc` の `TARGET_OS` 判定） | [scripts/android-noop-rc.cmd](../../../../scripts/android-noop-rc.cmd) / [scripts/android-noop-rc.mjs](../../../../scripts/android-noop-rc.mjs) および `run-cargo-with-env.mjs` の `RC_*` 注入 |

※ 本リポジトリの `Cargo.toml` へ `[patch.crates-io]` で個人フォークを常設する運用は、`crates.io` 公開や依存監査と相性が悪いため採用せず、上流リリースまでは現行ラッパー方式を維持します。

---

## 6. フォーク試作ブランチとクリーン実ビルド実証（2026-12-29）

PR / Issue 提出前の事前実証として、2 リポジトリをフォークし計 3 ブランチを作成・プッシュ済みです。

1. **`nanaisisi/rust-embed-resource`**
   - ブランチ: [`fix/windows-msvc-target-os-check`](https://github.com/nanaisisi/rust-embed-resource/tree/fix/windows-msvc-target-os-check)（`7080a3e`）
   - `src/windows_msvc.rs` の `is_supported()` で `CARGO_CFG_TARGET_OS`（フォールバック `TARGET`）を判定し、非 Windows ターゲットでは `CompilationResult::NotWindows` を返す修正＋単体テスト 2 件（unit 3 / doctest 5 通過）。
2. **`nanaisisi/luajit-src-rs`**
   - ブランチ A（A 層のみ）: [`fix/windows-host-exe-suffix-and-target-ar`](https://github.com/nanaisisi/luajit-src-rs/tree/fix/windows-host-exe-suffix-and-target-ar)（`b102051`）
     - `find_tool_in_bindir`（`EXE_SUFFIX` 対応＋パス正規化）および `format_target_ar`（フラグなし `TARGET_AR` への `rcus` 自動付与）＋単体テスト 2 件。
   - ブランチ B（B 層、A 層上に積上げ）: [`fix/windows-msvc-host-android-cross`](https://github.com/nanaisisi/luajit-src-rs/tree/fix/windows-msvc-host-android-cross)（`457a02d`）
     - `-fPIC` を `XCFLAGS` から `TARGET_CFLAGS` へ移動、Windows ホスト向けに未設定時のみ `HOST_SYS` / `HOST_MSYS` / `MINILUA_LIBS=""` / `HOST_CFLAGS` / `HOST_CC=clang`（`gcc` 不在時） / `TARGET_TESTUNWIND=E`（Android 時）を補完＋単体テスト 1 件追加（計 3 件通過）。
3. **実ビルド実証結果**:
   - 独立した検証プロジェクトで両フォークを `[patch.crates-io]` 指定し、`TARGET_STRIP` / `GNUMAKEFLAGS` / `HOST_CC` / `HOST_SYS` / `TARGET_TESTUNWIND` / `RC_*` を一切設定しない素の Windows ホスト環境（あえて `TARGET_AR=<plain llvm-ar.exe>` を渡した状態）で `pasta_shiori 0.7.5` の `aarch64-linux-android` リリースビルドが一発完走することを確認。

---

## 7. 参考：上流 Issue 下書き案（未提出）

### 7.1 `mlua-rs/luajit-src-rs` 向け（A 層＋`-fPIC` 中心の参考下書き）

- **Target**: https://github.com/mlua-rs/luajit-src-rs/issues/new
- **Suggested title**: `build_unix(): missing .exe lookup for llvm-strip/llvm-ar on Windows hosts, TARGET_AR without rcus, and XCFLAGS -fPIC leaking into HOST_CC`

````markdown
## Summary

Cross-compiling `luajit-src` (`210.7.5+63c8f1a`, via `mlua-sys v0.14.0`) for Android (`x86_64-linux-android` / `aarch64-linux-android`) using `cargo tauri android build` / Android NDK fails in `build_unix()` (`src/lib.rs`) at the following points:

1. **Missing `EXE_SUFFIX` lookup on Windows hosts**: `bindir.join("llvm-strip")` / `bindir.join("llvm-ar")` omits `std::env::consts::EXE_SUFFIX`, so Windows NDK binaries (`llvm-strip.exe`, `llvm-ar.exe`) are not found (`cannot find strip`).
2. **`TARGET_AR` without `rcus` breaks `make -e` (both Windows and Linux hosts)**: Android build tools such as `cargo tauri android` / `cargo-mobile2` export `TARGET_AR` as a plain binary path (following `cc` crate conventions). Because `src/lib.rs` only appends `" rcus"` when `TARGET_AR` is unset, `make -e` runs `llvm-ar libluajit.a ...` and fails with `unknown option j`. This also reproduces on Linux (`ubuntu-latest`).
3. **`XCFLAGS=-fPIC` leaks into `HOST_ACFLAGS`**: `src/lib.rs` sets `XCFLAGS=-fPIC`, which `luajit2/src/Makefile` shares with `HOST_ACFLAGS`. Moving `-fPIC` to `TARGET_CFLAGS` keeps host builds clean (e.g., Windows MSVC-target `clang`, which rejects `-fPIC`).

(Additionally, on Windows hosts without MinGW, `HOST_SYS`, `MINILUA_LIBS=-lm`, and `TARGET_TESTUNWIND` fail under `luajit2/src/Makefile` because upstream LuaJIT does not support Windows-host cross-compilation — see LuaJIT#954 / LuaJIT#1241. Would `luajit-src` be open to optional Windows-host defaults, or should we keep the fix focused on items 1–3?)

## Environment

- **Host OS**: Windows 11 (`x86_64-pc-windows-msvc`) and Linux (`ubuntu-latest` for item 2)
- **Target**: `aarch64-linux-android` / `x86_64-linux-android` (Android API 24)
- **Android NDK**: `r29` (`toolchains/llvm/prebuilt/{windows,linux}-x86_64/bin/`)
- **Crate versions**: `luajit-src 210.7.5+63c8f1a`, `mlua-sys 0.14.0`

## Proposed Fixes

1. Check `bindir` with `std::env::consts::EXE_SUFFIX` for `ar` / `llvm-ar` / `strip` / `llvm-strip`.
2. If `TARGET_AR` is already set in the environment as a plain binary path without flags, append `" rcus"` before passing `TARGET_AR` to `make -e`.
3. Pass `-fPIC` via `TARGET_CFLAGS` instead of `XCFLAGS`.
````

### 7.2 `nabijaczleweli/rust-embed-resource` 向け（`#85` 補足用参考下書き）

- **Target**: https://github.com/nabijaczleweli/rust-embed-resource/issues/85

````markdown
### Additional Case (Non-Windows Target from Windows MSVC Host)

Related to #85: when cross-compiling a crate that calls `embed_resource::compile*()` from a **Windows MSVC host** (`x86_64-pc-windows-msvc`) to a **non-Windows target** (for example `aarch64-linux-android` via `cargo tauri android build`), `embed-resource 3.0.12` (and current `master` `84389de`) runs `rc.exe` unconditionally and passes a Windows COFF `.lib`/`.res` to `ld.lld`, causing the link to fail with `unknown file type`.

In `src/windows_msvc.rs`, `ResourceCompiler::is_supported()` currently returns `None` unconditionally without inspecting `CARGO_CFG_TARGET_OS` or `TARGET`. Checking `CARGO_CFG_TARGET_OS != "windows"` (falling back to `TARGET`) and returning `Some(Cow::Borrowed(""))` (`CompilationResult::NotWindows`) resolves this cleanly.
````
