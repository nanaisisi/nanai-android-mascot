# Windows / Android 実装差異・適合マトリクス (`windows-android-parity/`)

Nanai Android Mascot (`nam`) における **Windows（デスクトップ）実装** と **Android（モバイル）実装** の差異を、実装ディレクトリおよび仕様ディレクトリ単位で整理・追跡するためのドキュメント群です。

上位のプラットフォーム準拠概要は [platform-compliance.md](../platform-compliance.md)、Android 統合オーバーレイの詳細設計は [android-unified-overlay.md](../../../nam-spec/android-unified-overlay.md) および [android-overlay-and-service-spec/index.md](../../../nam-spec/platform/android-overlay-and-service-spec/index.md) を参照してください。

---

## 1. ドキュメント構成（領域別）

| ドキュメント | 対象領域 | 主な対象ディレクトリ |
| :--- | :--- | :--- |
| [window-and-overlay.md](./window-and-overlay.md) | ウィンドウ管理・透過・クリックスルー・マルチウィンドウ・オーバーレイ | `src-tauri/src/commands/window/`, `src-tauri/src/commands/android.rs`, `crates/tauri-plugin-android-overlay/`, `src-tauri/gen/android/` |
| [shiori-runtime-and-ffi.md](./shiori-runtime-and-ffi.md) | SHIORI / SAORI / MAKOTO / 動的ライブラリ・プロセス分離・FMO | `src-tauri/src/shiori/`, `src-tauri/src/commands/shiori_lifecycle/`, `crates/nam-shiori-vm/`, `crates/nam-shiori-host/` |
| [property-and-os-state.md](./property-and-os-state.md) | プロパティシステム (`system.*`)・環境変数・OS 状態取得 | `src-tauri/src/shiori/property/`, `crates/nam-wasm/src/sakura/sakura_script/env.rs`, `ui/ts/ghost/command-handler/` |
| [system-integration-and-lifecycle.md](./system-integration-and-lifecycle.md) | トレイ・通知・JumpList・CLI・MCP・インストール展開・自動更新・パス | `src-tauri/src/tray/`, `src-tauri/src/setup/`, `src-tauri/src/commands/install/`, `src-tauri/src/commands/update/`, `src-tauri/src/common/paths.rs` |
| [ui-interaction-and-bridge.md](./ui-interaction-and-bridge.md) | フロントエンド UI 操作・タッチ/マウス・Android ブリッジ・モーダル | `ui/ts/ui/touch/`, `ui/ts/surface/interaction/drag/`, `ui/ts/core/`, `ui/ts/ui/modal/` |
| [spec-directory-matrix.md](./spec-directory-matrix.md) | `docs/spec/` 仕様ディレクトリ単位の Windows / Android 差異一覧 | `docs/spec/ukadoc-spec/`, `docs/spec/ukadoc-ssp/` |

---

## 2. 差異分類の凡例（3 層プラットフォーム分離対応）

本ディレクトリ群では、将来的な Linux / macOS 対応（`cfg(desktop)` 共通化）も見据え、実装差異と `docs/spec/**/*.md` の `- **プラットフォーム**:` メタデータ（規定: [strict-code-verification-system.md](../../../developer/release-and-ops/strict-code-verification-system.md)）を次の 6 区分で一貫分類します。

| 区分 | `docs/spec/` 側ラベル | 意味 |
| :--- | :--- | :--- |
| **共通実装（Parity）** | `全OS共通`（既定） | プラットフォーム非依存の Rust コア・WASM・TS により全 OS 同一仕様で動作する領域 |
| **代替実装（Adapted）** | `OS代替仕様` | OS 構造の違いに合わせ、Android 固有 API（オーバーレイ・ForegroundService・タッチ操作・Intent・ネイティブ音声 API 等）で同等の体験を提供する領域 |
| **部分対応（Partial）** | `全OS共通` / `OS代替仕様` | Android 側で基本経路は動作するが、一部機能や細部挙動に未実装・フォールバック・権限/API 制約がある領域 |
| **デスクトップ専用（Desktop-only）** | `Desktop専用` | `cfg(desktop)`（Windows および将来の Linux/macOS）を対象とし、Android では OS 構造・UI 制約上非該当または別機能で代替する領域（マルチウィンドウ・マルチモニター・直接 D&D・ホバー/カーソル・キーボードショートカット・CLI・MCP・外部アプリ設定・ごみ箱・自己アップデーター等） |
| **Win32 専用（Win32-only）** | `Win32専用` | Win32 PE `.dll`・`makoto.dll`・共有メモリ FMO/Named Mutex・`.cab` (`expand.exe`)・JumpList・DWM タスクバープレビュー・レジストリ直読など、Windows 固有 API に依存し非 Windows（Android / Linux / macOS）で原理的に非対応の領域 |
| **未実装 / 要実機検証** | 各区分 + 検証注記 | Android 側コマンド・Kotlin ブリッジは存在するが実機検証が未完了、または将来対応待ちの領域 |

- **重要**: `Desktop専用` および `Win32専用` は「全 OS で実装しない仕様（`➖ 対象外`）」とは明確に区別します。個別仕様ファイルでは通常の対応状況（`✅` / `⚠️` / `❌`）を維持したまま `- **プラットフォーム**: Desktop専用` / `Win32専用` を付記し、Windows/Desktop 側の進捗と Android/非 Windows 側の非対応境界を同時に追跡します。

---

## 3. 領域別サマリ

| 領域 | Windows 実装 | Android 実装 | 差異区分 | 主なギャップ・注意点 |
| :--- | :--- | :--- | :--- | :--- |
| **ウィンドウ・描画** | キャラ別・バルーン別・メニュー別のマルチウィンドウ + Win32 透過/クリックスルー | 単一 Activity + `NanaiForegroundService` による `TYPE_APPLICATION_OVERLAY` 統合オーバーレイ | 代替実装 | マルチモニター・タスクバープレビュー・OS ボーダーは Android 非該当。オーバーレイ連続性・タッチスルーは実機検証継続 |
| **SHIORI / SAORI / MAKOTO** | Win32 DLL（32/64bit 分離ホスト `nam-shiori-host`）+ 組み込み VM / 組み込み SAORI | 組み込み VM（YAYA/SATORI/KAWARI）+ 組み込み SAORI + `.so` 動的ロード経路。Win32 DLL / `makoto.dll` 非対応 | 部分対応 | Win32 専用バイナリ DLL 依存ゴーストおよび `makoto.dll` は Android で実行不可 |
| **FMO / Mutex / SSTP** | Win32 共有メモリ (`Sakura`) / Named Mutex + ローカル SSTP | 共有メモリ FMO・Named Mutex 非対応（フォールバック状態管理）。アプリ内 SSTP 経路のみ | Windows 専用 / 部分対応 | 他ベースウェア（SSP 等）との OS レベル FMO 相互参照は Windows 限定 |
| **プロパティ・OS 情報** | Win32 API / WMI / レジストリによる詳細取得（CPU・メモリ・テーマ・DND 等） | `getprop` (`ro.build.*` 等)・`/proc` 系の簡易取得＋既定値フォールバック | 部分対応 | `system.dnd`・一部レジストリ依存プロパティは Android で既定値返却 |
| **シェル統合・CLI・更新** | トレイ・JumpList・CLI (`--help` 等)・MCP ブリッジ・Tauri Updater・CAB 展開 | フォアグラウンド通知・APK 資産初回展開・ZIP/NAR 展開。JumpList / CLI / MCP / CAB / アプリ内アップデーター非対応 | 代替実装 / Windows 専用 | Android は通知アクション＋アプリ内メニューボタンへ代替。更新は配布チャネル（APK/ストア）依存 |
| **UI 操作・ブリッジ** | マウス（右クリック・ホバー・ホイール・キーボードショートカット・おすわり） | タッチ（タップ・ロングプレス・スワイプ）+ `ui/ts/ui/touch/` ネイティブブリッジ | 代替実装 | ショートカットキー (`Ctrl+Shift+F10/F12`) やタイトルバーレス追随ポップアップはデスクトップ主軸 |

---

## 4. 継続的な運用・検証ルール

- Rust 側の Android 専用コマンド（`src-tauri/src/commands/android.rs`）やプラグイン（`crates/tauri-plugin-android-overlay/`）を変更した場合は、対応する Kotlin 側（`MainActivity.kt` / `NanaiForegroundService.kt`）の実装有無と実機検証状態を本ディレクトリ配下に反映する。
- 新規に `#[cfg(target_os = "windows")]` / `#[cfg(target_os = "android")]` / `#[cfg(desktop)]` / `#[cfg(mobile)]` 分岐を追加した場合は、該当する領域別ドキュメントに差分を追記する。
- ドキュメント更新時は `npm run verify:spec` を実行し、参照しているコードパスおよびリンクに欠落がないことを確認する。
