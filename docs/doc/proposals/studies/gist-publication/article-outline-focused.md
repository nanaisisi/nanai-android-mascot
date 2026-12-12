# Gist 実公開用・厳選アウトライン (`article-outline-focused`)

* **対象企画**: 伺か・伺的 [第2会場] Advent Calendar 2026（公開日まで非公開）
* **記事タイトル**: `Webview型Android向けのベースウェアをGoogle Geminiと作っている話。`
* **位置づけ**: 背景・現状/目標・候補ネタを広く収めたマスター構成ファイル（[article-structure.md](./article-structure.md)）から、**実際の 1 記事として読みやすく完結する内容・図表・画像だけに絞り込んだ実公開用の構成ファイル**です。

> マスター構成（背景・全候補）: [article-structure.md](./article-structure.md) / 管理体制: [gist-management-policy.md](./gist-management-policy.md)

---

## 1. 絞り込み方針（本編で優先する軸）

1. **1 本のストーリーに絞る**: 「WebView 型（Tauri 2）の Android 向けベースウェアの特徴・迷い」と「Google Gemini 系の AI とここ数年どう作ってきたか」の 2 軸から逸れる深掘り実装話は本編から外す。
2. **必須アセットを最小限にする**: 撮影・作成負荷を抑え、構成図は **2 本**、外部画像は **必須 3 枚**（＋任意 1〜2 枚）を基準とする。
3. **現状と目標を混ぜない**: `v0.2.2` 時点の実装事実（`dpi` パッチ廃止済み・ネットワーク更新未対応含む）と、`v0.3.0` 以降の目標を文章上で明示的に分ける。

---

## 2. 実際の記事構成（本編アウトライン）

### 導入（リード文）
* **目安**: 150〜250 字
* **書くこと**: Advent Calendar 2026 第2会場の挨拶、AI によるコード生成（バイブコーディング＋仕様駆動）で Android 向け SSP 風ベースウェアを作っていること、`v0.2.2` が現在地であること。
* **必須画像**: `IMG-AND-01`（Android 実機で他アプリ上にオーバーレイ表示した代表 1 枚、参照: [01-android-overlay-captures.md](./images/01-android-overlay-captures.md)）

### `# ソフトウェアとその開発について`

#### `## 本ベースウェアの非SSP特徴（AIの翻案を改変）。`
* **目安**: 300〜500 字（箇条書き中心）
* **書くこと**: [custom-features-summary.md](../../../nam-spec/custom-features-summary.md) の厳選 4 分類をそのまま軸にする（Android 常駐は前提として簡潔に、WASM / JS プラグイン / SHIORI 代替、コマンドパレット、TOML スロット & SSP 相互変換 & 標準 CLI ヘルプ）。
* **必須構成図**: `DIAG-01` 全体構成図（WebView × Rust × OS 連携、[architecture-diagrams.md](./architecture-diagrams.md)）
* **必須画像**: `IMG-UI-01` コマンドパレット（または `IMG-UI-02` 設定スロット／SSP 変換 UI、参照: [03-custom-ui-and-tools-captures.md](./images/03-custom-ui-and-tools-captures.md)）

#### `## WebView・DOM・Web型プラグイン周りの雑感と現在地`
* **目安**: 400〜700 字
* **書くこと**:
  * **ブラウザ完結 vs Tauri 2（vs Electron）**: ブラウザ単体では Android システムオーバーレイ常駐・ローカル VFS・Windows 32-bit DLL 実行などが成立しないため、OS WebView の Tauri 2 を選んでいる現在地。
  * **静的 HTML＋直接 DOM 操作 vs 仮想 DOM**: 軽量スケルトン HTML＋Vanilla TS でオーバーレイ追従は低遅延な一方、手続きコード肥大化とのトレードオフがあること。
  * **Web 型（JS）プラグイン拡張の今後**: 簡素化のため廃止する選択肢と、継続・再設計するなら **Firefox Mobile（WebExtensions）** や **VS Code（Contribution Points・コマンドパレット統合）** を参考にする方向性。
* **任意画像**: `IMG-WIN-01` ドラッグ追随 `#coord-popup` & スナップ（[02-windows-desktop-captures.md](./images/02-windows-desktop-captures.md)）

### `# ここ数年ぐらいの話`

#### `## きっかけと初期の迷走（2025年春〜2026年夏）`
* **目安**: 400〜600 字
* **書くこと**: 既存 Android ベースウェアの非対応をきっかけにした制作動機（私的表現は公開前チェック）、Tauri 2 への着目、初回コミット（`2025-04-20`）・当初名「Ararat」・Dioxus 迷走と休止、`2026-05-04` の履歴整理、2026年夏の他 GUI 経験（GPUI / Bevy / Windows-reactor）。

#### `## 再開と Google Gemini たちとの開発（2026年10月〜11月）`
* **目安**: 600〜900 字
* **書くこと**:
  * `2026-10-24` の再開と `ukadoc` サブモジュール化による仕様駆動開発への移行。
  * Google Gemini 系ツール遍歴（Google Jules の Gemini 3.8 15 並列 → Android Studio の半日リセット枠と旧世代モデル → Google Antigravity の Gemini 4 Hydrogen / Argon / Neon・`/swarm`）と併用ツール（Copilot / Opencode Free / Hermes Agents 等）の率直な印象。
  * 再開後に 2,609 コミットが集中した開発を支える自動品質ゲート（`biome`, `cargo-coupling`, `deslop-please`, `verify:spec`）。
  * 11月の転機：`pono_droid` の認知・紹介と、GitHub Issues・ラベル・MCP による課題管理への移行。
* **必須構成図**: `DIAG-04` 開発タイムライン & 仕様駆動・品質ゲート図（[architecture-diagrams.md](./architecture-diagrams.md)）
* **必須画像（または任意）**: `IMG-HIS-01` コミット推移グラフ（[05-history-and-metrics-visuals.md](./images/05-history-and-metrics-visuals.md)）

#### `## リリース（現状）と v0.3.0 に向けた目標`
* **目安**: 250〜400 字
* **書くこと**:
  * **現状（到達点）**: `12/4` `v0.1.0`（署名対応修正版・`v0.1.1`）、`12/5` `v0.2.0`〜`v0.2.2`（SSP 互換設定強化・多言語対応・オーバーレイ不具合修正完了）。あわせてゴーストのネットワーク更新は現状未対応であることも簡潔に明記。
  * **目標（これから）**: `v0.3.0` での GitHub Issues 代表的問題の修正と機能改善。

---

## 3. 本編から意図的に外した話題（別記事・補足資料回し）

以下のディープな実装トピックは [codebase-insights-catalog.md](../../../developer/core/codebase-insights-catalog.md) および [architecture-diagrams.md](./architecture-diagrams.md) に保持し、本編を冗長にしないため原則として省略（必要なら 1〜2 行の言及または続編記事へ分離）します。

* `shiori-host32` の `isolate_ipc_stdout()`（Win32 `DuplicateHandle` / `_dup2` ハック）および `DIAG-02`
* `android_overlay_ipc.rs`（802 行）＋`tauri-helper.ts` の詳細シーケンスおよび `DIAG-03`
* `win_icon.rs`（`.ico`/`.cur`/`.ani` 自前バイナリデコーダ）、`taskbar_preview.rs`（DWM 連結サムネイル空白詰めアルゴリズム）、`OverlayVfs` の内部実装
* 既存 14 ベースウェアの個別比較詳細（`pono_droid` のみ本編で言及）
