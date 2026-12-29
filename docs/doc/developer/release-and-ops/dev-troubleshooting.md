# 開発時バグ・トラブル集 (Developer Troubleshooting)

本ドキュメントは、`nanai-android-mascot` の開発・ビルド・テスト・デバッグ時に発生しやすい既知のバグ、環境制約、ハマりどころ、およびその原因と対処法をまとめた開発者向けリファレンスです。

> ユーザー向けの利用時トラブルシューティングは [user/troubleshooting.md](../../user/troubleshooting.md) を参照してください。

---

## 1. ビルド・テスト・環境構築

### 1.1 Windows で `cargo test` が `0xc0000139` で起動失敗する

- **現象**:
  Windows 環境でワークスペース全体や `src-tauri` に対して `cargo test` を実行すると、テストバイナリ起動時にエラーコード `0xc0000139`（DLL エントリポイント制約）で失敗する。
- **原因**:
  Tauri / WebView2 等のネイティブ依存を含む `src-tauri` テストバイナリが、Windows 環境の DLL エントリポイント制約により直接起動できないため。
- **対処**:
  - 通常のテスト検証には `npm run test:rust`（[run-rust-tests.mjs](../../../../scripts/run-rust-tests.mjs)）を使用する。内部で純 Rust の 5 クレート（`nam-vfs`, `nam-surface`, `nam-wasm`, `nam-shiori-vm`, `nam-engine`）のみ `cargo test` を実行し、`src-tauri` は `cargo check --tests` で検証する構成になっている。
  - `src-tauri` の手動検証は以下のコマンドで行う。

  ```powershell
  cargo check --tests --manifest-path src-tauri/Cargo.toml
  cargo fmt --check --manifest-path src-tauri/Cargo.toml
  ```

### 1.2 Windows `dev` ビルド起動時に `dpi::PhysicalSize::to_logical` でパニックする (`scale_factor = 0.0`)

- **現象**:
  Windows x64 の `dev` ビルド起動時に `assertion failed: validate_scale_factor(scale_factor)` でクラッシュする。
- **原因**:
  ローカルの `.cargo/config.local.toml`（[.cargo/config.toml](../../../../.cargo/config.toml) 経由で任意読込）等で自クレート側を `codegen-backend = "cranelift"`、依存クレート側を `codegen-backend = "llvm"` として混在させると、Windows x64 の Rust ABI（`LogicalSize<f32>` 戻り値や `f64` 引数レジスタ規約）が不整合になり、境界で `scale_factor = 0.0` が渡るため。
- **対処**:
  - `codegen-backend` 指定を外して既定の `"llvm"` を使用するか、`[profile.dev]` および `[profile.dev.package."*"]` の `codegen-backend` を `"llvm"` に統一する（[.cargo/config.local.example.toml](../../../../.cargo/config.local.example.toml) 参照、`patches/dpi` は撤去済み）。
  - Windows 環境で `cranelift` を試す場合でも、依存クレートだけ `llvm` にする混在構成は避ける。
  - 詳細は [dpi-patch-spec.md](../specs/dpi-patch-spec.md) を参照。

### 1.3 `sccache` (`rustc-wrapper`) が Android ビルド等で干渉する

- **現象**:
  ローカルの `.cargo/config.local.toml` で `[build] rustc-wrapper = "sccache"` が有効になっている環境で、Android クロスコンパイルや特定コマンドがラッパー起因で失敗する。
- **対処**:
  - `npm run android:build` のように [run-cargo-with-env.mjs](../../../../scripts/run-cargo-with-env.mjs) 経由で `--clear-wrapper` を指定するか、`--config build.rustc-wrapper=""` を付与して実行する。
  - 手元で Nushell を利用している場合は、`with-env` で一時的に環境変数を上書きして実行する方法も有効です。

  ```nu
  with-env { RUSTC_WRAPPER: "" } { cargo tauri android build }
  ```

- **補足（Cargo 設定の分離構成）**:
  オープンな共有設定は [.cargo/config.open.toml](../../../../.cargo/config.open.toml)（[.cargo/config.toml](../../../../.cargo/config.toml) の `include` 経由）、個人向けの高速化設定（`sccache`・`mold-link.exe`・nightly フラグ等）は Git 管理外の `.cargo/config.local.toml`（テンプレート: [.cargo/config.local.example.toml](../../../../.cargo/config.local.example.toml)）へ分離しています。なお、HTTP/3 通信は `quinn` + `h3` 直接利用へ移行済みのため `--cfg reqwest_unstable` の指定は不要です。

### 1.4 WASM パッケージ未ビルド／古い状態での Vite・Vitest 失敗

- **現象**:
  `vite` や `vitest` を直接起動した際、`ui/ts/core/wasm/pkg` が未生成または古い状態でモジュール解決エラーや仕様不整合が発生する。
- **対処**:
  - `npm run dev` / `npm test` / `npm run build` を使用するか、事前に `npm run build:wasm` を実行する。

### 1.5 Git サブモジュール未初期化・競合 (`uninitialized` / `conflict`)

- **現象**:
  `cpp/` 配下（`kawari`, `satoriya-shiori`, `yaya-shiori`）や `docs/ukadoc-spec` / `docs/ukadoc-ssp` が未初期化（`-`）または競合（`U`）状態になり、C++ SHIORI 関連のテストや `npm run verify:spec` が正しく動作しない。
- **対処**:
  - `npm run verify:submodules`（[check-submodules.mjs](../../../../scripts/check-submodules.mjs)）で各サブモジュールの状態（`clean` / `modified (+)` / `uninitialized (-)` / `conflict (U)`）を確認する。
  - 未初期化の場合は `git submodule update --init --recursive` で取得する。更新後は `docs/ukadoc-*` なら `npm run verify:spec`、`cpp/*` なら `npm run test:rust` を実行する。

### 1.6 Windows ホストからの Android クロスビルド失敗 (`pasta.lib: unknown file type` / `luajit-src`)

- **現象**:
  1. Windows ホストから `aarch64-linux-android` 等の Android ビルドを行うと、`pasta_shiori` のリンク時に `ld.lld: error: .../pasta_shiori/.../out/pasta.lib: unknown file type` で失敗する。
  2. `luajit-src`（`pasta_shiori` → `mlua-sys` 経由）のビルド時に `TARGET_AR`（`llvm-ar` への `rcus` 不足）、`TARGET_STRIP`（`.exe` 拡張子欠落）、`HOST_CC`（MSVC `clang` への `-fPIC` / `-lm` 転送）、または `TARGET_TESTUNWIND` 判定失敗でエラーになる。
  3. ビルドに成功しても、Android 実機（`arm64-v8a` 等）の起動時に `java.lang.UnsatisfiedLinkError: dlopen failed: cannot locate symbol "__clear_cache"` でクラッシュする。
- **原因**:
  1. `pasta_shiori 0.7.5` の `build.rs` が呼び出す `embed-resource 3.0.12` は、Windows MSVC ホスト上で `windows_msvc::ResourceCompiler::is_supported()` がターゲット OS（`TARGET`）を確認せず無条件で `rc.exe` を実行するため、Windows COFF 形式の `pasta.lib` が Android の `libpasta.so` へリンク引数として渡される。
  2. `luajit-src` の `Makefile` が Unix ホスト前提の引数・シェル判定を行う一方、`cargo tauri android build` が `TARGET_AR` にフラグなしの `llvm-ar` を注入するため。
  3. LuaJIT の ARM64 JIT コード生成（`lj_mcode.c`）が `__builtin___clear_cache`（`__clear_cache`）を参照する一方、Rust の `.so` リンクは `-nodefaultlibs` で NDK の `libclang_rt.builtins-<arch>-android.a` を自動リンクしないため未解決シンボルとして残る。
- **対処**:
  - Windows ホストでは素の `cargo tauri android build` ではなく、回避環境変数を自動注入する `npm run android:build`（[run-cargo-with-env.mjs](../../../../scripts/run-cargo-with-env.mjs)）を使用する。
    - `embed-resource` 向けには Android 4 ABI の `RC_<target>` へ [android-noop-rc.cmd](../../../../scripts/android-noop-rc.cmd) / [android-noop-rc.mjs](../../../../scripts/android-noop-rc.mjs) を自動設定し、`ld.lld` が無害に受理する空 UNIX アーカイブ（`!<arch>\n`）を出力する。
    - `luajit-src` 向けには `TARGET_STRIP`、`GNUMAKEFLAGS` 経由の `TARGET_AR`、`HOST_CC`（[luajit-host-cc.mjs](../../../../scripts/luajit-host-cc.mjs)）、`HOST_SYS`/`HOST_MSYS`、`TARGET_TESTUNWIND` を自動設定する。
  - `__clear_cache` については、[src-tauri/build.rs](../../../../src-tauri/build.rs) の `link_android_clang_rt_builtins()` が Android ターゲット時にコンパイラの `--print-libgcc-file-name` から `libclang_rt.builtins-<arch>-android.a` を解決して静的リンクする。
  - 過去に失敗した COFF 版 `pasta.lib` がビルドキャッシュに残っている場合は、対象 ABI の `target/<target>/release/build/pasta_shiori`（または `debug/build/pasta_shiori`）を削除してから再実行する。
  - **注意**: `RC_<android_target>` を [.cargo/config.open.toml](../../../../.cargo/config.open.toml) へ書くと、Linux ホスト側の `embed-resource`（`non_windows.rs`）が誤作動するため、Windows ホスト限定ラッパー側でのみ設定すること（詳細は [cargo-config-separation-study.md](../../proposals/studies/cargo-config-separation-study.md) および上流課題・切り分け記録 [android-cross-build-upstream-issues.md](../../proposals/research/android-cross-build-upstream-issues.md) を参照）。

### 1.7 外部同梱ゴースト (`mock_nanai`) 未取得によるテスト・ビルド失敗

- **現象**:
  新規クローン直後に `cargo test -p nam-engine` や `vitest`（`conformance-ghost.test.ts` / `verification-suite.test.ts`）を実行すると、`assets/ghost/mock_nanai/...` が見つからず失敗する。
- **原因**:
  `mock_nanai` は外部リポジトリ（`nanaisisi/nanai-ghost`）へ分離され、`assets/ghost/mock_nanai/` 自体は `.gitignore` 対象となったため。
- **対処**:
  - 事前に `npm run fetch:bundled-ghost`（[fetch-bundled-ghost.mjs](../../../../scripts/fetch-bundled-ghost.mjs)）を実行し、[bundled-ghosts.json](../../../../assets/ghost/bundled-ghosts.json) でピン留めされたリビジョンおよび `satori.dll`（SHA-256 検証付き）を取得する。
  - 状態確認は `npm run check:bundled-ghost`、Android 向け（Windows DLL 除外）は `--skip-shiori`、オフライン環境でローカルの `nanai-ghost` チェックアウトを使う場合は `--local-repo <path>` または環境変数 `NAM_GHOST_REPO_DIR` を指定する。
  - `npm run dev` / `npm run build` では `--ensure` により未取得時のみ自動補完される。

---

## 2. リンター・静的解析・仕様検証ゲート

### 2.1 Rust 構造リンター (`cargo-coupling` / `deslop-please`) で失敗する

- **現象**:
  `npm run lint:rust`（[run-rust-linters.mjs](../../../../scripts/run-rust-linters.mjs)）実行時に、コマンド未検出や品質ゲート違反で終了する。
- **原因と対処**:
  - **ツール未インストール / コンポーネント不足**:
    `cargo install cargo-coupling`、`cargo install deslop-please`、および `rustup component add rust-analyzer rust-src` を実行する。
  - **`cargo-coupling` ゲート違反**:
    [.coupling.toml](../../../../.coupling.toml) に基づく品質ゲート（Grade B+、Critical 0 / High 0 / 循環依存 0）を満たすようモジュール境界・依存を整理する。個別確認は `npm run lint:coupling` / `npm run lint:coupling:report` を用いる。
  - **`deslop-please` 検出**:
    既存負債は `.deslop-please.allow` で管理されているが、正当な理由なく `.deslop-please.allow` へ新規項目を追加せず、対象コードを修正する。個別確認は `npm run lint:deslop` を用いる。

### 2.2 TS / CSS / 自動生成ファイルの Biome エラー

- **現象**:
  - `ui/bindings.ts` を含む TypeScript / CSS / テストファイル変更後にフォーマットや import 順エラーが残る。
  - Windows 環境（`core.autocrlf=true`）で改行コードが CRLF としてチェックアウトされている場合、`npx @biomejs/biome check` で改行コード由来の偽陽性フォーマットエラーが出ることがある。
- **対処**:
  - 変更した対象ファイルに対して `npx @biomejs/biome check <files...>`（または改行コード差分を避けたい場合は `npx @biomejs/biome lint`）を実行する。コミット前の軽量チェックには [pre-commit.mjs](../../../../scripts/pre-commit.mjs)（`node scripts/pre-commit.mjs`、内部で `biome lint` → `typecheck` → `verify:ui` → `vite build` の順に実行）も利用できる。
  - `--write` 等で Biome に自動修正させた場合、意図しない書き換えで挙動が壊れるリスクを避けるため、Biome 実行後に dev ビルド（`npm run dev` や `npm run build`）等でビルド・動作確認まで行うのが安全です。

### 2.3 `docs/` 更新時の `verify:spec` 失敗・Markdown ルール違反

- **現象**:
  `docs/` 配下の編集後に `npm run verify:spec` が失敗する、またはリンク切れ・表崩れが発生する。
- **原因と対処**:
  - `docs/` 更新時は必ず `npm run verify:spec` を実行し、リンク切れ・未登録仕様・テーブル破損がないことを確認する。
  - リポジトリ内の Markdown ではリポジトリ内相対パスのみを使用し、テーブル内の `<br>` タグおよびインライン HTML タグを使用しない。

---

## 3. Tauri / Windows ウィンドウ・システムトレイ・IPC

### 3.1 Win32 メッセージキュー飽和 (`Error 0x80070718`) による操作不能・クラッシュ

> **補足**: 本件は通常の操作・開発で頻繁に発生するものではなく、ドラッグ中の無制限 IPC 送信によって過去に顕在化した特殊な異常系トラブルの記録です。通常のフレーム単位コアレスが維持されていれば、IPC 上限自体を過度に気にする必要はありません。

- **現象**:
  キャラクターやバルーンのドラッグ移動中やマウス追従中に、`PostMessage failed ; is the messages queue full? Error code 0x80070718` が発生して UI フリーズやクラッシュにつながる。
- **原因**:
  Windows の Win32 スレッドメッセージキュー上限（既定 10,000 件）に対し、`mousemove` ごとに未制御で `invoke` / `emit` を連打してディスパッチ速度を上回ってしまうため。
- **対処**:
  - ドラッグ中の `#coord-popup` 更新やバルーン追従（`sync_character_balloon`）には、固定周期の `setInterval` や無制限の `mousemove` 送信を使わず、`requestAnimationFrame`（必要時は 16ms フォールバック）によるフレーム単位のコアレスを用いる。
  - 前フレームと座標・スナップ・修飾キー状態が変わっていない場合は `#coord-popup` の DOM 書き換えをスキップし、IPC 呼び出しはインフライト制御を行う。
  - ドラッグ終了・`blur`・`touchcancel` 時には必ずフレームループを解放する。
  - 詳細は [performance-and-ipc-stabilization.md](../design-cache-and-async/performance-and-ipc-stabilization.md) を参照。

### 3.2 タスクトレイにアイコンが表示されない（`.setup()` 上書き / `TrayIcon` 即時 Drop）

- **現象**:
  Windows 環境等で起動してもシステムトレイにアイコンが表示されず、エラーログも出ない。
- **原因**:
  1. `tauri::Builder` に複数の `.setup()` をチェーンすると、**後から呼ばれた `.setup()` が前の `.setup()` を上書き破棄する**仕様があり、トレイ初期化処理が無効化される。
  2. 生成した `TrayIcon` をローカル変数で受け取ると、スコープを抜けた瞬間に `Drop` されて OS トレイから消滅する。
- **対処**:
  - `.setup()` は `src-tauri/src/lib.rs` 内の単一ブロックに集約する。
  - 生成した `TrayIcon` は `app.manage(tray)` や `AppState.tray_icon` に保持し、アプリ終了まで所有権を維持する。
  - 詳細は [system-tray-troubleshooting-and-architecture.md](../window-and-shell/system-tray-troubleshooting-and-architecture.md) を参照。

### 3.3 トレイメニューが画面右上 (`y = 0`) へ跳ね上がる

- **現象**:
  トレイアイコンをクリックした際、メニューがタスクバー付近ではなく画面右上（`y = 0`）に表示される。
- **原因**:
  `show_menu_window` 側で下端超過時にメニュー高さ（720px）を二重に引き算する計算バグにより `y < 0` となり、最後のクランプ（`.max(0)`）で画面最上部に張り付いていた。
- **対処**:
  - トレイポップアップ位置は画面右下基準で直接指定し、メニュー側では単純な境界クランプにとどめる。詳細は [system-tray-troubleshooting-and-architecture.md](../window-and-shell/system-tray-troubleshooting-and-architecture.md) を参照。

### 3.4 HiDPI・ワークスペース基準・スナップ・タスクバー表示の不整合

- **現象**:
  タスクバー領域へのはみ出し・めり込み、HiDPI（125% / 150% / 200%）環境での位置ズレ、複数ウィンドウのタスクバー乱立が発生する。
- **対処**:
  - **基準領域**: `monitor.position()` / `monitor.size()` ではなく、タスクバー・Dock を除いた `monitor.work_area()` を使用する。論理・物理座標の変換では `scale_factor()` / `scaleFactor` を一貫して換算する。
  - **バルーン vs シェル**: バルーンは Y 軸を `[work_y, work_y + work_h - height]` に厳格クランプ（X 軸は無制限）、シェル（キャラクター）は X/Y ともに境界クランプしない（初期未設定・リセット時のみ `work_area()` 基準）。
  - **タスクバー表示 (`skip_taskbar`)**: プリロード経路・オンデマンド経路の双方で `scope_id == 0` のみ `skip_taskbar(false)` とし、`scope_id != 0` や補助ウィンドウは `skip_taskbar(true)` に統一する。詳細は [windows-taskbar-and-preview-spec.md](../window-and-shell/windows-taskbar-and-preview-spec.md) を参照。

---

## 4. SHIORI・Android オーバーレイ連携

### 4.1 32-bit SHIORI DLL の標準出力による IPC パイプ破壊

- **現象**:
  64-bit 本体と 32-bit SHIORI ホストが `stdin` / `stdout` 上のバイナリフレームで通信する際、`satori.dll` 等の DLL が `printf` や `std::cout` を行うと IPC フレームが破壊される。
- **対処**:
  - [crates/nam-shiori-host/src/ffi.rs](../../../../crates/nam-shiori-host/src/ffi.rs) の `isolate_ipc_stdout()` により、起動時に IPC 用 `stdout` ハンドルを別 FD へ退避し、`STD_OUTPUT_HANDLE` と FD 1 を `NUL` へ強制リダイレクトする隔離機構を維持する。詳細は [codebase-insights-catalog.md](../core/codebase-insights-catalog.md) を参照。

### 4.2 Android オーバーレイ WebView での通常 IPC 不動作・ネイティブ未実装

- **現象**:
  Android の `TYPE_APPLICATION_OVERLAY` 上の WebView では通常の Tauri IPC がそのまま機能しない。また Rust 側にコマンドを追加しても Android 側のハンドラが未実装（スタブ）の場合がある。
- **対処**:
  - オーバーレイ経由の通信は [android_overlay_ipc.rs](../../../../src-tauri/src/invoke/android_overlay_ipc.rs) および [tauri-helper.ts](../../../../ui/ts/core/tauri-helper.ts) の手動 IPC ディスパッチャ経路を確認する（`ghostPath` / `ghost_path` の命名揺れ吸収を含む）。
  - Rust 側コマンド追加時に Kotlin/Java 側ハンドラが未実装の場合は、未実装箇所と実機未検証である旨を明確に区別して記録・共有する。

### 4.3 Android 設定アプリからのアンインストール後もパッケージ情報が残留する

- **現象**:
  Android 端末の設定アプリからアプリをアンインストールしてアイコンが消えた後も、署名違いの APK（debug ↔ release / CI 署名版など）の再インストール時に干渉・失敗し、`adb uninstall` が必要になる。またオーバーレイ常駐中はタップ保護により設定アプリの確認ボタンが反応しにくいことがある。
- **原因**:
  - マルチユーザー・ワークプロファイル・プライベートスペース等が有効な端末では、設定アプリの通常アンインストールが現在のユーザー（user 0）のみを削除し、別プロファイルや残留データに旧署名パッケージ情報が残るため。
  - 本アプリの Android `applicationId` はアンダースコア区切りの `com.nanai_android_mascot.mascot`（`debug` / `release` 共通）。
- **対処**:
  - 端末側で完全削除する場合は、アプリ情報画面の右上メニュー（`⋮`）から「すべてのユーザー向けにアンインストール」を実行する（表示される場合）。
  - PC 接続時は [qa-android.mjs](../../../../scripts/qa-android.mjs) または `adb` で全ユーザーから完全削除・クリーン再インストールする。

  ```powershell
  # 全ユーザーから完全アンインストール
  node scripts/qa-android.mjs --uninstall
  # または直接: adb uninstall com.nanai_android_mascot.mascot

  # アンインストール後に最新ビルド済み APK をクリーン再インストール
  node scripts/qa-android.mjs --clean-install
  ```
