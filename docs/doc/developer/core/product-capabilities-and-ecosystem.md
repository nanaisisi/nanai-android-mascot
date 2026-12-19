# プロダクト機能領域・エコシステム全体像 (`product-capabilities-and-ecosystem`)

本ドキュメントは、コアランタイムや IPC 境界に留まらず、Nanai Android Mascot (`nam`) が備えている OS シェル統合、周辺プロトコル、付属アプリ群、UI/UX 設計、パフォーマンス戦略、設定相互運用、および運用ガバナンスの幅広い特徴を横断的にまとめた開発者向けリファレンスです。

> 目次: [docs/doc/developer/core/index.md](./index.md) / 関連: [project-characteristics.md](./project-characteristics.md) / [frontend-and-ipc-bridge.md](./frontend-and-ipc-bridge.md) / [runtime-compat-and-governance.md](./runtime-compat-and-governance.md)

---

## 1. OS シェル深部統合と幾何制御（Windows 側）

* **Windows シェル機能との結合**:
  * システムトレイとゴーストのライフサイクル連動に加え、タスクバープレビュー（[taskbar_preview.rs](../../../../src-tauri/src/commands/window/taskbar_preview.rs)）および JumpList（[jumplist.rs](../../../../src-tauri/src/jumplist.rs)）を実装しています。
* **座標不変条件と幾何制御**:
  * OS タスクバーを除いた `work_area()` 基準の HiDPI 換算、X/Y 独立スナップ（`Initial` / `Monitor` / `Character`）、タイトルバーレス座標ポップアップ、バルーン Y 軸厳格クランプ＋キャラクター自由配置という幾何規約を一貫運用しています（過去の `dpi` クレート独自パッチは廃止済み）。

---

## 2. 伺かエコシステム周辺プロトコルの実用網羅

* **アーカイブ・配布・更新サイクル**:
  * `.nar` / ZIP の構造検査・リソース解決・展開・パッケージング（[zip_inspector.rs](../../../../src-tauri/src/commands/install/archive/inspection/analyzer/zip_inspector.rs), [packaging.rs](../../../../src-tauri/src/commands/install/archive/packaging.rs)）。
  * `updates2.dau` 関連処理（[dau.rs](../../../../src-tauri/src/commands/update/dau.rs), [generation.rs](../../../../src-tauri/src/commands/update/generation.rs)）や本体アップデーター基盤（[app_updater.rs](../../../../src-tauri/src/commands/update/app_updater.rs)）のコードは存在するものの、ゴーストのネットワーク更新機能自体は現状利用できません。
* **外部アプリ連携**:
  * FMO（`src-tauri/src/fmo/`）、SSTP（`src-tauri/src/sstp/`）、ディープリンク、WebSocket、シングルインスタンス制御を統合しています。

---

## 3. ベースウェア付属の周辺アプリケーション群

単なるマスコット表示器に留まらず、日常運用とゴースト管理を支える周辺画面を内包しています。

| 機能 | 主な実装箇所 |
| :--- | :--- |
| カレンダー・スケジュール管理 | [calendar.rs](../../../../src-tauri/src/commands/calendar.rs) |
| ゴースト / プラグインエクスプローラー | [modal-explorer.ts](../../../../ui/ts/ui/modal/modal-explorer.ts) |
| 着せ替え（Dressup）UI | [menu-balloon-dressup-renderer.ts](../../../../ui/ts/ui/renderers/menu-balloon-dressup-renderer.ts) |
| コミュニケーションボックス | [modal-dialog-communication.ts](../../../../ui/ts/ui/renderers/modal-dialog-communication.ts) |
| 独立入力ボックス / ローディングバナー | [inputbox_window.rs](../../../../src-tauri/src/commands/window/inputbox_window.rs) / [loading_banner_window.rs](../../../../src-tauri/src/commands/window/loading_banner_window.rs) |

---

## 4. クラシック SSP 再現 × モダン UI・自己診断機能

* **SSP メニューの厳密再現**:
  * ネイティブメニュー（[menu_native.rs](../../../../src-tauri/src/commands/window/menu_native.rs)）と HTML/iframe サブメニュー（`menu-iframe.html`, `submenu-iframe.html`, [sidebar-extension.ts](../../../../ui/ts/ui/renderers/sidebar-extension.ts)）により、SSP 特有のテーマ・サイドバー・DPI サイジングを再現しています。
* **モダン操作系とアプリ内準拠テスト**:
  * ネイティブ `<dialog>` ベースのコマンドパレット（[command-palette.ts](../../../../ui/ts/ui/command-palette.ts)）および開発者パレット（[dev-palette.ts](../../../../ui/ts/ui/dev-palette.ts)）を備えます。
  * さらにアプリ自身の中でバルーン・操作の仕様準拠プローブを実行できる自己診断ランナー（[spec-compliance-runner.ts](../../../../ui/ts/ui/modal/spec-compliance-runner.ts), `ui/ts/ui/compliance/`）を内蔵しています。

---

## 5. モバイル体験翻訳（タッチ操作）と両面多言語化

* **マウス文化のモバイル翻訳**:
  * つつき・なで・ドラッグ・長押しをモバイル操作へ落とし込むため、専用のタッチジェスチャー認識器（[touch-gesture-recognizer.ts](../../../../ui/ts/ui/touch/touch-gesture-recognizer.ts) 群）と Android ブリッジ（[android-bridge.ts](../../../../ui/ts/ui/touch/bridge/android-bridge.ts)）を独立モジュールとして設計しています。
* **両層での多言語対応（i18n）**:
  * バックエンド（`rust-i18n` + `sys-locale`）とフロントエンド（`ui/ts/i18n/`）の双方で多言語化に対応しています。

---

## 6. 起動体感・キャッシュ・非同期のパフォーマンス設計

* **先行プリロード**: バルーンウィンドウおよびゴーストの先行ロード機構（[preload.rs](../../../../src-tauri/src/commands/window/balloon_window/preload.rs), [window-and-ghost-preloading-architecture.md](../window-and-shell/window-and-ghost-preloading-architecture.md)）。
* **ARM / Android 特化設計**: モバイル環境でのメモリ・非同期処理を意識したキャッシュ・マルチランタイム設計（[android-arm-multiruntime-and-cache-architecture.md](../design-cache-and-async/android-arm-multiruntime-and-cache-architecture.md)）。
* **ドラッグ追従のフレーム制御**: `requestAnimationFrame` コアレス、前フレーム比較による DOM 書き換えスキップ、IPC インフライト制御。

---

## 7. 設定ポータビリティと SSP 双方向移行

* **構造化設定とスロット管理**: TOML 形式の設定および設定スロット（プロファイル）の切替・複製・`.bak` 復元に対応しています。
* **SSP との相互変換**: 本家 SSP の `general.txt` / `ghost.txt` / `ssp.txt` との双方向変換および ZIP バックアップ／インポート（[ssp_port.rs](../../../../src-tauri/src/common/config_profiles/ssp_port.rs)）を備え、既存 SSP 環境からの移行・併用を容易にしています。
* **CLI ヘルプモード切替（`--help-mode`）**: 既定の SSP 厳密互換挙動（`ssp`）と、`--help-mode standard` / `NAM_HELP_MODE=standard` による一般的な標準出力 CLI ヘルプ挙動を切り替えて利用できる設計を採用しています（[custom-features-summary.md](../../nam-spec/custom-features-summary.md)）。

---

## 8. 配布・法務（ライセンス）・意思決定の運用基盤

* **CI とライセンス自動化**: `.github/workflows/`（`ci.yml`, `release.yml`, `license.yml`）と `generate:licenses`・アプリ内ライセンス表示（[modal-license.ts](../../../../ui/ts/ui/modal/modal-license.ts)）により、Rust/JS 依存および CC BY 4.0（UKADOC）を含む権利表記を継続的に管理しています。
* **配布・継続性方針**: [release-and-ops/index.md](../release-and-ops/index.md) 配下に配布戦略・ビルド構成・コード継続性ポリシーを整備しています。
* **調査蓄積とリスク隔離**: 他ベースウェア比較やデスクトップマスコット全般の調査を [proposals/research/index.md](../../proposals/research/index.md) へ集約し、破壊的変更を含む案は [proposals/sensitive/index.md](../../proposals/sensitive/index.md) へ隔離して通常仕様との混線を防いでいます。
