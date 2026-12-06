# Gist 公開記事 構成ファイル (`article-structure`)

* **対象企画**: 伺か・伺的 [第2会場] Advent Calendar 2026
* **記事タイトル**: `Webview型Android向けのベースウェアをGoogle Geminiと作っている話。`
* **公開区分**: **アドベントカレンダー公開日まで非公開（エンバーゴ対象 / Secret Gist 管理）**

本ファイルは、上記 Advent Calendar 2026 向けに Gist で公開予定の記事の全体構成（章立て・各節の狙い・参照元内部文書・埋め込み図表および外部画像の配置計画）を定義するマスター構成ファイルです。

> 関連資料: [管理体制](./gist-management-policy.md) / [使用する構成図](./architecture-diagrams.md) / 画像種別ファイル群（[01-android](./images/01-android-overlay-captures.md) / [02-windows](./images/02-windows-desktop-captures.md) / [03-custom-ui](./images/03-custom-ui-and-tools-captures.md) / [04-diagrams](./images/04-architecture-and-diagram-exports.md) / [05-history](./images/05-history-and-metrics-visuals.md)）

---

## 0. 導入（リード文・Advent Calendar 挨拶と前提共有）

* **伝えること**:
  * 「伺か・伺的 [第2会場] Advent Calendar 2026」参加記事としての導入挨拶。
  * **WebView 型（Tauri 2）の Android 向け「伺か」ベースウェア**（Nanai Android Mascot）を、**Google Gemini（Jules / Android Studio / Antigravity 等）をはじめとする AI によるコード生成（バイブコーディング＋仕様駆動）**で作っている話であること。
  * 主目的は Android でゴーストを動作させることであり、Windows / Android 双方で SSP 風の挙動を目指していること。
* **挿入予定アセット**:
  * 外部画像: `IMG-AND-01`（Android システムオーバーレイ動作の代表キャプチャ、参照: [01-android-overlay-captures.md](./images/01-android-overlay-captures.md)）

---

## 1. `# ソフトウェアとその開発について`

### 1.1 `## 本ベースウェアの非SSP特徴（AIの翻案を改変）。`

* **基本方針**: 厳選済みの [custom-features-summary.md](../../../nam-spec/custom-features-summary.md) の 4 分類を骨格として維持し、Android 常駐機能は「前提（特徴なし）」と位置づけたうえで、実行基盤・UI・設定/CLI の独自性を簡潔に紹介する。
  1. プラットフォーム拡張・Android 常駐機能（Android アプリ画面、Android システムオーバーレイ）
  2. 実行エンジン・互換性補完・拡張基盤（Rust WASM フロントエンド、JS プラグイン拡張［廃止検討中］、SHIORI / SAORI / プラグイン代替）
  3. UI・操作性の独自機能（コマンドパレット）
  4. 設定管理・相互運用・CLI（TOML 設定 & 設定スロット管理、SSP 設定相互変換 & ZIP バックアップ、一般的な標準 CLI ヘルプ挙動）
* **挿入予定アセット**:
  * 構成図: `DIAG-01` 全体 3 層ハイブリッド構成図（[architecture-diagrams.md](./architecture-diagrams.md)）
  * 外部画像: `IMG-UI-01` コマンドパレット、`IMG-UI-02` TOML 設定スロット／SSP 変換 UI（[03-custom-ui-and-tools-captures.md](./images/03-custom-ui-and-tools-captures.md)）

### 1.2 設計上の疑問と技術的実態（ブラウザ / Electron / DOM 方式の振り返り）

* **扱う問い**:
  * 「極論、ブラウザ完結の方が良いのでは？」「Electron はコストが高すぎるのでは？」
  * 「静的 HTML を参照するより script で DOM を改変しているふしがある。React（仮想 DOM）対 実 DOM をどう考えるか？」
* **補強に使う内部文書ネタ**（参照: [codebase-insights-catalog.md](../../../developer/core/codebase-insights-catalog.md) / [frontend-and-ipc-bridge.md](../../../developer/core/frontend-and-ipc-bridge.md)）:
  * **なぜブラウザ完結ではないか**: Android `TYPE_APPLICATION_OVERLAY` 常駐、Shift_JIS 透過 `OverlayVfs`、Windows 32-bit SHIORI DLL 隔離実行（`shiori-host32` + `isolate_ipc_stdout()`）、FMO/SSTP、Windows DWM タスクバー連結プレビューや `.ico`/`.cur`/`.ani` デコードはブラウザ単体では成立しない。
  * **なぜ実 DOM 直接操作か**: `character.html`（24 行）・`balloon.html`（28 行）のような最小スケルトン HTML＋完全フレームワークレス Vanilla TS で、ドラッグ追従は `requestAnimationFrame` コアレス＋差分スキップが低遅延で有利。一方、`character.ts`（59 KB）や `modal-settings-handlers.ts`（44.8 KB）へ手続きコードが集中するトレードオフがある。
* **挿入予定アセット**:
  * 構成図: `DIAG-02` Windows 32-bit DLL 隔離図、`DIAG-03` Android オーバーレイ IPC ブリッジ図（[architecture-diagrams.md](./architecture-diagrams.md)）
  * 外部画像: `IMG-WIN-01` ドラッグ追随 `#coord-popup` & スナップ、`IMG-WIN-02` DWM 連結タスクバープレビュー（[02-windows-desktop-captures.md](./images/02-windows-desktop-captures.md)）

### 1.3 実装の裏側で効いている地味な互換・品質基盤（任意抜粋枠）

* **補強ネタ候補**（読者の興味に合わせて 2〜3 個だけ厳選）:
  * 32-bit DLL の `printf` でバイナリ IPC が壊れるのを防ぐ `DuplicateHandle` + `_dup2` の `NUL` リダイレクトハック
  * `.cur`/`.ani` 自前バイナリデコーダと APNG 変換（`win_icon.rs`）
  * 動的書き換えが必要な SSP 右クリックメニュー（`vanish.caption` 等）とスコープ分岐
  * `onTrimMemory` 連動キャッシュ解放と Android 通知へのトレイ画像転用
  * なお、記述時は「`dpi` 独自パッチは廃止済み」「ゴーストのネットワーク更新は現状未対応」の事実制約を厳守する。

---

## 2. `# ここ数年ぐらいの話`

### 2.1 開発のきっかけと初期の迷走（2025年春〜2026年夏）

* **扱う内容**:
  * 家族（身内）が愛用していた既存 Android ベースウェア（「Androidの伺か」）の最新機種非対応を契機とした開発開始（※公開前に個人情報・表現粒度を点検）。
  * Tauri 2 安定版（2024年10月2日）への着目と、初回コミット（Git 記録上 `2025-04-20`、当初名「Ararat」、Dioxus での迷走と休止）。
  * `2026-05-04` の個人情報整理に伴う Git 履歴再編（Author Date は 2025年4〜5月を保持しつつ Committer Date 更新）。
  * 2026年夏の他 GUI 経験（GPUI / Bevy / Windows-reactor 等）による GUI 勘所の習得。
* **挿入予定アセット**:
  * 構成図: `DIAG-04` 開発タイムライン & 仕様駆動・AI 品質ゲート図（[architecture-diagrams.md](./architecture-diagrams.md)）

### 2.2 開発再開・仕様駆動化と AI ツール遍歴（2026年10月24日〜11月）

* **扱う内容**:
  * `2026-10-24` の開発再開と、`ukadoc` リニューアル版（`docs/ukadoc-spec`, `docs/ukadoc-ssp`）および C++ SHIORI 一次実装（`kawari`, `satoriya-shiori`, `yaya-shiori`）のサブモジュール統合。
  * 総コミット 2,670 件中 2,609 件（約 97.7%）が再開後に集中した高密度開発の実態と、それを支えた品質ゲート（`.coupling.toml` の DDD 3 層結合度検査、`.deslop-please.allow` のラチェット負債管理、`verify:spec` の 2,515 項目トレーサビリティ監査）。
  * 使用した AI ツール群（特に Google Gemini 系の変遷：Google Jules の Gemini 3.8 最大 15 並列、Android Studio の Gemini Flash 3.6 / Flash Lite 3.5 / Pro 3.1、Google Antigravity の Gemini 4 Hydrogen / Argon / Neon と `/swarm`・Orchestrator、および併用した GitHub Copilot / Opencode Free / Hermes Agents 等）の率直な使用感。
  * 2026年11月の転機：既存 Android ベースウェア `pono_droid` の認知・紹介、14 ベースウェア系譜の中での本作の立ち位置、GitHub Issues＋ラベル強化＋MCP 導入。
* **挿入予定アセット**:
  * 外部画像: `IMG-HIS-01` コミット密度・推移グラフ、`IMG-HIS-02` `verify:spec` 監査サマリー、`IMG-HIS-03` 既存ベースウェア比較マップ（[05-history-and-metrics-visuals.md](./images/05-history-and-metrics-visuals.md)）

### 2.3 リリース経緯と `v0.3.0` に向けたこれから（2026年12月〜）

* **扱う内容**:
  * `2026-12-04`: `v0.1.0`（および Android 署名対応修正版・`v0.1.1`）。
  * `2026-12-05`: `v0.2.0`（不具合修正、SSP 互換設定強化、多言語対応、macOS 互換 ID 変更）、`v0.2.1`（オーバーレイ修正失敗）→ `v0.2.2`（修正完了）。
  * 次期目標 `v0.3.0`: GitHub Issues（全 27 件のトリアージ結果、参照: [spec.md](../../../../../specs/001-issue-triage-roadmap/spec.md)）の代表的な問題修正と機能改善。
* **挿入予定アセット**:
  * 外部画像: `IMG-UI-03` アプリ内仕様準拠テストランナー／開発者パレット（[03-custom-ui-and-tools-captures.md](./images/03-custom-ui-and-tools-captures.md)）
