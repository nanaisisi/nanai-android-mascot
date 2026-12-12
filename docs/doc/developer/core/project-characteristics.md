# プロジェクト技術構成・実装実態まとめ (`project-characteristics`)

本ドキュメントは、Nanai Android Mascot (`nam`) のリポジトリ構成・コード規模・モジュール分割・外部連携・検証基盤を、実装コードおよび設定ファイルの実態に基づいて客観的に整理した開発者向けリファレンスです。

> 関連目次: [docs/doc/developer/core/index.md](./index.md) / [docs/doc/developer/index.md](../index.md)

---

## 1. コードベース規模と技術スタック

リポジトリ内の主要ソースファイル構成および使用技術は以下の通りです。

| 領域 | 言語 / ランタイム | ファイル規模 | 主な配置先 |
| :--- | :--- | :--- | :--- |
| バックエンド・コア | Rust (`edition = "2024"`, Tauri `2.13.0`) | 558 ファイル | `src-tauri/src/`, `crates/` |
| フロントエンド | TypeScript (Vite `8.3.5`, フレームワークレス) | 252 ファイル | `ui/ts/`, `ui/windows/`, `crates/nam-engine/ts/` |
| Android ネイティブ | Kotlin (JNI / Android Overlay Service) | 26 ファイル | `crates/tauri-plugin-android-overlay/android/` |
| テストスイート | TypeScript (`vitest`) / Rust | 260 ファイル（`tests/`） | `tests/`, 各クレート内テスト |

---

## 2. クレート構成と責務分離

[Cargo.toml](../../../../Cargo.toml) のワークスペースは 7 クレートで構成され、さらに 32-bit Windows DLL 互換用の独立プロセスを含みます。

### 2.1 コア・エンジン層（`crates/`）

* **`nam-engine`**: ゴースト実行ライフサイクル、イベントループ、状態管理の中核。
* **`nam-shiori-vm`**: SHIORI 実行基盤。サブモジュールとして取り込まれた C++ 実装（`cpp/kawari`, `cpp/satoriya-shiori`, `cpp/yaya-shiori`）および組み込みランタイムと連携。
* **`nam-surface`**: `surfaces.txt` 解析、サーフェス定義・アニメーション・合成計算。
* **`nam-vfs`**: 仮想ファイルシステム。`encoding_rs` による Shift_JIS / UTF-8 透過読み込みおよび VFS 解決。
* **`nam-wasm`**: `wasm-bindgen` / `tsify` / `serde-wasm-bindgen` を用いてコア計算を WebAssembly 化し、`ui/ts/core/wasm/pkg` へ出力。

### 2.2 プラットフォーム・ホスト層

* **`src-tauri`**: Tauri 2 アプリ本体。`commands`, `common`, `fmo`, `ghost`, `invoke`, `setup`, `shiori`, `sstp`, `tray`, `ui_adapter` の各モジュールを持ち、`tauri-specta` によって TypeScript 型バインディング（`ui/bindings.ts`）を自動生成。
* **`crates/tauri-plugin-android-overlay`**: `jni` / `ndk-context` および Kotlin 実装（26 ファイル）により、Android システムオーバーレイ上でのキャラクター・バルーン描画とタッチ制御を提供。
* **`crates/shiori-host32`**: 64-bit 本体プロセスから 32-bit Windows 向け既存 SHIORI DLL を隔離実行するための独立ホストプロセス。

---

## 3. フロントエンド実装構造（`ui/`）

[package.json](../../../../package.json) における `dependencies` は `@tauri-apps/api` と公式 Tauri プラグイン群のみで構成されており、UI フレームワークや仮想 DOM ライブラリは使用していません。

* **ウィンドウ別 HTML エントリ**:
  * [character.html](../../../../ui/character.html)（24 行）、[balloon.html](../../../../ui/balloon.html)（28 行）など、用途ごとに最小限のスケルトン HTML と ID 要素（`#subchar-img`, `#coord-popup`, `#balloon-text` 等）を配置。
  * その他、`index.html`, `inputbox.html`, `loading-banner.html`, `menu-iframe.html`, `submenu-iframe.html`, `test-menu.html`, `windows/desktop-features.html`, `windows/multi-window.html` を個別の画面・ウィンドウ単位で保持。
* **モジュール分割（`ui/ts/`）**:
  * `core`（WASM 連携・基盤）、`generated`（生成型）、`ghost`（ゴースト・バルーン制御）、`i18n`（多言語）、`surface`（サーフェス描画）、`ui`（メニュー・入力・設定 UI）の 6 領域に分割。
  * 各 HTML から対応する ES モジュールを読み込み、DOM 要素を直接更新する設計。

---

## 4. 仕様統合と自動検証基盤

### 4.1 外部仕様・一次ソース統合（Git サブモジュール）

* 仕様リファレンス: `docs/ukadoc-spec`, `docs/ukadoc-ssp`
* SHIORI 一次実装: `cpp/kawari`（`v9.3.4`）, `cpp/satoriya-shiori`, `cpp/yaya-shiori`

### 4.2 品質・整合性検証スクリプト（`package.json`）

* **静的解析・型検査**: `tsc --noEmit`、`@biomejs/biome`、`markuplint`
* **Rust 構造・負債検査**: `lint:coupling`（`cargo-coupling`）、`lint:deslop`（`deslop-please`）
* **テスト・準拠検証**: `vitest`（`test`, `verify:ui`, `verify:conformance`）、`test:rust`、`coverage:rust`
* **仕様トレーサビリティ監査**: `verify:spec`（[verify_spec_compliance.py](../../../../scripts/verify_spec_compliance.py)）により、仕様書リンク整合性とソース・テスト間の実装カバレッジを検証。

---

## 5. ドキュメント系統の現在地

* **`docs/doc/`**: `user/`, `developer/`, `nam-spec/`, `ssp-spec/`, `proposals/`, `archive/`, `topics/`, `compliance/` に分類された現行ドキュメント群。
* **`specs/`**: `specs/001-issue-triage-roadmap/` 等、機能単位の計画・トリアージ仕様群。
* **`docs/spec/`**: 旧来の仕様ドキュメント配置が残存している領域。
