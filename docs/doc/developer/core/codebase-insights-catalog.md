# コードベース実態・実装トピック網羅カタログ (`codebase-insights-catalog`)

本ドキュメントは、Nanai Android Mascot (`nam`) のソースコード・設定・スクリプト・設計文書を直接精査して掘り出した、**技術的工夫・泥臭い互換ハック・アーキテクチャの重心・設計と実装のギャップ・歴史的位置づけ**を網羅的に記録した開発者向けネタ帳（インサイト集）です。

> 関連目次: [docs/doc/developer/core/index.md](./index.md) / 関連資料: [project-characteristics.md](./project-characteristics.md) / [product-capabilities-and-ecosystem.md](./product-capabilities-and-ecosystem.md)

---

## 1. 低レイヤー互換ハックと OS 固有の作り込み

### 1.1 `shiori-host32` の `stdout` パイプ隔離ハック（`printf` 汚染対策）

* **箇所**: [crates/nam-shiori-host/src/ffi.rs](../../../../crates/nam-shiori-host/src/ffi.rs) / [main.rs](../../../../crates/nam-shiori-host/src/main.rs)
* **実態**: 64-bit 本体と 32-bit 既存 SHIORI DLL を `stdin`/`stdout` 上のバイナリフレーム（`status: i32` + `len: u32` + `payload`）で通信させる際、`satori.dll` 等の DLL が内部で `printf` / `std::cout` を行うとフレームが即破壊される。
* **工夫**: 起動時に Win32 の `DuplicateHandle` と CRT の `_open_osfhandle` / `_dup2` を使って IPC 用 `stdout` ハンドルを別ファイル記述子へ退避し、プロセス側の `STD_OUTPUT_HANDLE` と FD 1 を `NUL` へ強制リダイレクトする `isolate_ipc_stdout()` を実装している。あわせて `GlobalAlloc` / `GlobalFree`（`HGLOBAL` ABI）および `SetDllDirectoryW` も直接呼び出している。

### 1.2 Windows `.ico` / `.cur` / `.ani` 自前バイナリデコーダ & APNG 変換（638 行）

* **箇所**: [src-tauri/src/common/win_icon.rs](../../../../src-tauri/src/common/win_icon.rs)
* **実態**: WebView がそのまま扱えない Windows 独自カーソル資産（ホットスポット座標 `hotspot_x/y` や `jiffies = 1/60 秒` 単位のフレーム遅延を持つ `.cur` / アニメーションカーソル `.ani`、および `.ico`）を Rust で自前バイナリデコードし、アルファ透過対応の RGBA 画像・APNG / Data URL アセットへ変換してフロントエンドへ渡している。

### 1.3 Windows DWM タスクバー「連結プレビュー」と空白詰めアルゴリズム（932 行）

* **箇所**: [src-tauri/src/commands/window/taskbar_preview.rs](../../../../src-tauri/src/commands/window/taskbar_preview.rs)
* **実態**: キャラクターをスコープ別独立ウィンドウに分離しつつ、代表ウィンドウ `subchar_window_0` の DWM カスタムサムネイルへ全スコープを連結描画する。
* **工夫**: キャラクター同士が離れて配置されるとサムネイル内で極小化するため、`compact_rects_for_thumbnail()` によってキャラ間の過剰な空白を最大 `max_gap` px に詰め、未配置スコープも左隣へ寄せて再配置する専用アルゴリズムを実装している。

### 1.4 Windows JumpList・トレイ連動と座標不変条件

* **箇所**: [src-tauri/src/jumplist.rs](../../../../src-tauri/src/jumplist.rs) / `src-tauri/src/tray/`
* **実態**: システムトレイとゴーストライフサイクルを結合しつつ JumpList まで実装。ウィンドウ配置はタスクバー除外の `work_area()` 基準・HiDPI 換算・X/Y 独立スナップ（`Initial` / `Monitor` / `Character`）・バルーン Y 軸厳格クランプ＋キャラ自由配置の規約を適用している（過去の `dpi` クレート独自パッチは廃止済み）。

---

## 2. Android オーバーレイとモバイル適応のリアルな仕組み

### 2.1 `TYPE_APPLICATION_OVERLAY` 向け 802 行の手動 IPC ディスパッチャ

* **箇所**: [src-tauri/src/invoke/android_overlay_ipc.rs](../../../../src-tauri/src/invoke/android_overlay_ipc.rs) / [ui/ts/core/tauri-helper.ts](../../../../ui/ts/core/tauri-helper.ts)
* **実態**: Android のシステムオーバーレイ WebView では通常の Tauri IPC がそのまま機能しないため、TS 側（784 行）に `__NANAI_OVERLAY_IPC__` / `__NANAI_OVERLAY_IPC_RESOLVE__` / `__NANAI_OVERLAY_EVENT_DISPATCH__` と 20 件のイベントバッファ（`MAX_BUFFERED_OVERLAY_EVENTS`）を実装し、Rust 側（802 行）に `OnceLock<tauri::AppHandle>` と手動 `match cmd` ディスパッチャ（`ghostPath` / `ghost_path` の両受け含む）を置いている。

### 2.2 Kotlin「26 ファイル」の正体と極薄ネイティブ層戦略

* **箇所**: [AndroidOverlayPlugin.kt](../../../../crates/tauri-plugin-android-overlay/android/src/main/java/com/nanai_android_mascot/plugin/overlay/AndroidOverlayPlugin.kt)
* **実態**: `crates/tauri-plugin-android-overlay/android/` 配下は計 26 個の `.kt` ファイルがあるが、独自ロジックの本体は `AndroidOverlayPlugin.kt`（362 行）に集約されており、残りの大半（`Plugin.kt`, `Invoke.kt`, `JSObject.kt`, `PermissionHelper.kt` 等）は Tauri プラグイン側の基盤クラス群。Android ネイティブ側を極力薄く保ち、大半のロジックを Rust / WASM / TS へ寄せる構造になっている。

### 2.3 `onTrimMemory` 連動キャッシュ解放とゴーストトレイ画像の転用

* **箇所**: [src-tauri/src/commands/android.rs](../../../../src-tauri/src/commands/android.rs)
* **実態**: モバイルのメモリ圧迫通知（`onTrimMemory`）を受ける `trim_memory_command` で `nam_surface::GLOBAL_SURFACE_CACHE` と `nam_vfs::clear_vfs_cache()` を一括解放する。さらに `update_android_notification_tray_icon`（`#295`）では、デスクトップ用ゴーストのトレイ画像を Android 常駐通知やアプリ内メニューボタンへ再利用している。

### 2.4 マウス文化のタッチ翻訳と Android 単一ウィンドウ統合表示

* **箇所**: [touch-gesture-recognizer.ts](../../../../ui/ts/ui/touch/touch-gesture-recognizer.ts) / [android-unified-overlay.md](../../nam-spec/android-unified-overlay.md)
* **実態**: つつき・なで・ドラッグ・長押しを扱う専用タッチジェスチャー認識器群と Android ブリッジを独立設計。複数キャラ・バルーンを 1 枚のオーバーレイへ統合表示する opt-in モードも備えている。

---

## 3. コアエンジン・VFS・WASM・プロトコル実装

### 3.1 Docker/OverlayFS 的な非破壊レイヤー VFS（`OverlayVfs`）

* **箇所**: [crates/nam-vfs/src/overlay.rs](../../../../crates/nam-vfs/src/overlay.rs)
* **実態**: VFS は単なる Shift_JIS（CP932）/ UTF-8 自動判別ローダーではなく、複数レイヤーを優先順（インデックス 0 から探索）に重ね合わせる `OverlayVfs` を実装している。これによりカスタムスキンや拡張パッチを基本ゴーストアセットの上に非破壊で重ねられる設計になっている。

### 3.2 `nam-wasm` の `wasm-bindgen` + C-ABI 二面エクスポート

* **箇所**: [crates/nam-wasm/src/lib.rs](../../../../crates/nam-wasm/src/lib.rs)
* **実態**: さくらスクリプト解析、SERIKO アニメーション、サーフェス合成、当たり判定、バルーンレイアウト、SHIORI/SSTP/FMO・更新/インストールプロトコルの純粋計算を `crates/nam-wasm` へ集約。`wasm-bindgen` に加え、`wasm_alloc` / `wasm_free` および上位・下位 32-bit へポインタと長さを詰めて `u64` で返す C-ABI 関数（`wasm_parse_sakura_script_json` 等）を併用している。

### 3.3 SHIORI 二段互換と一次 C++ 実装のサブモジュール統合

* **箇所**: [crates/nam-shiori-vm/src/lib.rs](../../../../crates/nam-shiori-vm/src/lib.rs) / `.gitmodules`
* **実態**: Windows では `shiori-host32` で 32-bit DLL を実行し、非 DLL 環境では `nam-shiori-vm`（`dynamic_loader` とインメモリ仮想 FS ベースの `ShioriGuestState`）および `cpp/kawari`（`v9.3.4`）・`cpp/satoriya-shiori`・`cpp/yaya-shiori` のサブモジュール実装・組み込みフォールバックで動作を継続する。

### 3.4 伺か周辺プロトコルの実装範囲と現状の制約

* **実装済み領域**:
  * **SSTP 1.x**: `SEND` / `EXECUTE` / `GIVE` / `COMMUNICATE` / `NOTIFY`、SSTP/1.4 の `ID`・`Option: nobreak, notranslate`、ブラックリスト・ブレイク通知（[src-tauri/src/sstp/mod.rs](../../../../src-tauri/src/sstp/mod.rs)）。
  * **FMO**: 起動中ゴーストの状態（サーフェス、名前、バルーンテキスト等）の共有管理（[src-tauri/src/fmo/mod.rs](../../../../src-tauri/src/fmo/mod.rs)）。
  * **アーカイブ・設定**: `.nar` / ZIP の検査・展開・パッケージング（`commands/install/archive/`）、TOML 設定スロット管理、SSP 設定（`general.txt` / `ghost.txt` / `ssp.txt`）双方向変換・ZIP バックアップ（[ssp_port.rs](../../../../src-tauri/src/common/config_profiles/ssp_port.rs)）。
* **現状の制約**: `updates2.dau` 関連や本体アップデーター基盤のコードはあるものの、**ゴーストのネットワーク更新機能自体は現状利用できない**。

---

## 4. フロントエンドの実装重心と構造的トレードオフ

### 4.1 大規模ファイル Top 15 が示す「コードの本当の重心」

ソースファイル（テスト・ビルド成果物除外）のサイズ上位から、実装の複雑さが集中している領域が定量的に見える。

| 順位 | サイズ | ファイル | 集中している責務 |
| :--- | :--- | :--- | :--- |
| 1 | 59.0 KB | `ui/ts/surface/character.ts` | キャラウィンドウ描画・ドラッグ・スナップ・透過・IPC 同期 |
| 2 | 44.8 KB | `ui/ts/ui/modal/modal-settings-handlers.ts` | 設定画面イベント処理 |
| 3 | 40.6 KB | `ui/ts/core/events/setup.ts` | フロントエンド全体のイベント配線 |
| 4 | 40.2 KB | `ui/ts/surface/surface-manager.ts` | サーフェス管理・合成制御 |
| 5 | 33.5 KB | `src-tauri/src/commands/window/taskbar_preview.rs` | Windows DWM 連結サムネイル生成 |
| 6 | 32.8 KB | `src-tauri/src/invoke/android_overlay_ipc.rs` | Android オーバーレイ IPC ディスパッチ |
| 7 | 31.0 KB | `ui/ts/ghost/sakura-script.ts` | さくらスクリプト再生制御 |
| 8 | 29.5 KB | `ui/ts/core/app-settings.ts` | アプリ設定・プロファイル状態管理 |
| 9 | 27.9 KB | `src-tauri/src/common/config_profiles/profiles.rs` | TOML スロット永続化・管理 |
| 10 | 26.7 KB | `ui/ts/ui/modal/modal-calendar-handlers.ts` | カレンダー画面操作 |
| 11 | 24.9 KB | `ui/ts/ghost/balloon-window.ts` | バルーンウィンドウ制御 |
| 12 | 23.8 KB | `ui/ts/ui/menu/submenu-renderer.ts` | サブメニュー描画 |
| 13 | 23.4 KB | `src-tauri/src/common/win_icon.rs` | `.ico`/`.cur`/`.ani` バイナリ解析・APNG 変換 |
| 14 | 23.3 KB | `ui/ts/ghost/balloon-window/theme.ts` | バルーンテーマ適用 |
| 15 | 23.2 KB | `ui/ts/ui/templates/settings-templates.ts` | 設定画面 HTML テンプレート生成 |

* **示唆**: 複雑さの 2 大集中地帯は **「フレームワークレス Vanilla TS のイベント・設定・描画手続き」** と **「OS 互換エッジケース（DWM 連結サムネイル、Android オーバーレイ IPC、Windows カーソルバイナリ、SSP プロファイル）」** にある。

### 4.2 静的ではない SSP 右クリックメニューと 2 層メニュー UI

* **箇所**: [ssp-menu-exact-spec.md](../balloon-and-menu/ssp-menu-exact-spec.md) / `ui/menu-iframe.html` / `ui/submenu-iframe.html`
* **実態**: 伺かの右クリックメニューは固定定義にならず、最上部（「おともだち」等）や「アンインストール」（`vanish.caption` で「お別れ」「消去」等へ変動）を SHIORI リソース（`GetResource` / `applyCaptions`）で動的に書き換える必要があり、スコープ 0 とスコープ 1 以上で項目構成自体が変わる。ネイティブメニューと HTML/iframe サブメニューを併用して再現している。

### 4.3 自己診断 UI（アプリ内仕様準拠ランナー）と開発者パレット

* **箇所**: [spec-compliance-runner.ts](../../../../ui/ts/ui/modal/spec-compliance-runner.ts) / [dev-palette.ts](../../../../ui/ts/ui/dev-palette.ts) / [command-palette.ts](../../../../ui/ts/ui/command-palette.ts)
* **実態**: ネイティブ `<dialog>` ベースのコマンドパレットや開発者パレットに加え、アプリ自身の内部でバルーンや操作の仕様準拠プローブを実行・確認できるランナー（`ui/ts/ui/compliance/`）を内蔵している。

---

## 5. 開発ガバナンス・品質ゲート・AI 駆動運用の特徴

### 5.1 DDD サブドメイン結合度検査（`.coupling.toml`）とラチェット式負債管理（`.deslop-please.allow`）

* **箇所**: [.coupling.toml](../../../../.coupling.toml) / [.deslop-please.allow](../../../../.deslop-please.allow)
* **実態**:
  * `.coupling.toml` でリポジトリを `core`（`nam-wasm`, `nam-surface`, `nam-shiori-vm`, `nam-vfs`）、`supporting`（`shiori`, `ghost`, `sstp`, `fmo`, `commands`, `nam-engine`）、`generic`（`common`, `tray`, `ui_adapter`）の DDD 3 層に分類し、`cargo-coupling`（Grade B+、Critical/High/循環 0）を品質ゲートとしている。
  * `.deslop-please.allow` には既存負債 9 件（`field-leak` 2 件、`shallow-module` 6 件、`wide-directory` 1 件）のみを許可リストとして固定し、「既存負債の解消は許容するが、新規のスロップ混入は CI 失敗にする」ラチェット方式を採用している。

### 5.2 コードベースと一次仕様を結ぶ自動トレーサビリティ監査（`verify:spec`）

* **箇所**: [scripts/verify_spec_compliance.py](../../../../scripts/verify_spec_compliance.py)
* **実態**: `docs/ukadoc-spec` / `docs/ukadoc-ssp` とソース 1,098 ファイルを突き合わせ、全 2,515 仕様項目の実装率（44.37%・1,116 項目）、レイヤー到達数（`core=964`, `backend=967`, `ui_logic=1112`, `ui_view=557`, `tests=951`）、テスト追跡率（37.81%）、保証レベル分布（`L0=526`, `L1=873`, `L2=1111`, `L3=5`, `L4=0`）、ドキュメントリンク切れ・実装パス実在性まで機械的に計測している。

### 5.3 周辺自動化スクリプト群と CI

* **箇所**: `scripts/` / `.github/workflows/`（`ci.yml`, `release.yml`, `license.yml`）
* **実態**: `build_wasm_shiori.sh`、`generate_surfaces.ps1`、`generate-licenses.mjs`（アプリ内ライセンス表示 [modal-license.ts](../../../../ui/ts/ui/modal/modal-license.ts) と連携）、`generate-release-notes.mjs`、`check-submodules.mjs`、`run-rust-linters.mjs`、`verify-implementation.ts` などの自動化スクリプトが整備されている。

---

## 6. 位置づけ・歴史的系譜・設計と実装のギャップ

### 6.1 既存 14 ベースウェア系譜の中での異色ポジション

* **箇所**: [baseware-comparison-plan.md](../../proposals/research/baseware-comparison-plan.md)
* **実態**: Windows（`SSP`）、Linux（`ninix-kagari`, `ninixw`）、macOS（`Utatane`, `Ourin`）、独自 GUI（`areka`）、Android（`Nanidroid` → `Androidの伺か` → `Ukadroid` → `pono-droid`）、iOS（`まめフラスコ`）、Web（`Engawa`, `Ikagaka`）という系譜の中で、本作は **「Tauri v2 + Rust + WebView + WASM による Windows / Android / Web 横断」** という既存 13 プロジェクトのいずれとも異なるポジションを取っている。

### 6.2 設計仕分けと実装のリアルなズレ（バイブコーディングの痕跡）

* **箇所**: [ssp-extension-triage.md](../../proposals/sensitive/ssp-extension-triage.md) vs [commands/calendar.rs](../../../../src-tauri/src/commands/calendar.rs) / [ai-driven.md](../process/ai-driven.md)
* **実態**:
  * Phase E の仕分け案では音声合成・認識を OS ネイティブへ委譲し、`archiveviewer` / `pictureviewer` / `sspim` / `calendar` を「非対象」としている一方、実コードには `commands/calendar.rs` および `modal-calendar-handlers.ts`（26.7 KB）が存在し、Issue `#296` でもカレンダー刷新が行われている。
  * 公開プロセス文書 [ai-driven.md](../process/ai-driven.md) は「GitHub Copilot 単体と人間の協調」という初期モデルで止まっているが、実際のリポジトリはサブモジュール仕様駆動・構造リンター・SpecKit トリアージ（`specs/001-issue-triage-roadmap/`）へ大きく進化しており、文書と実運用に世代差がある。
  * `docs/doc/` への再分類が完了している一方、旧系統の `docs/spec/` が残存している点や、[custom-features-summary.md](../../nam-spec/custom-features-summary.md) で「整理・廃止検討中」とされた JavaScript プラグイン拡張の最終判断も整理対象として残っている。
