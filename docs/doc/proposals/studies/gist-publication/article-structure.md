# Gist 公開記事 構成ファイル (`article-structure`)

* **対象企画**: 伺か・伺的 [第2会場] Advent Calendar 2026
* **記事タイトル**: `Webview型Android向けのベースウェアをGoogle Geminiと作っている話。`
* **公開区分**: **アドベントカレンダー公開日まで非公開（エンバーゴ対象 / Secret Gist 管理）**

本ファイルは、上記 Advent Calendar 2026 向けに Gist で公開予定の記事の全体構成（章立て・各節の狙い・参照元内部文書・埋め込み図表および外部画像の配置計画）を定義するマスター構成ファイルです。

> 関連資料: [実公開用・厳選アウトライン](./article-outline-focused.md) / [管理体制](./gist-management-policy.md) / [使用する構成図](./architecture-diagrams.md) / [撮影・書き出し手順](./capture-and-export-guide.md) / 画像種別ファイル群（[01-android](./images/01-android-overlay-captures.md) / [02-windows](./images/02-windows-desktop-captures.md) / [03-custom-ui](./images/03-custom-ui-and-tools-captures.md) / [04-diagrams](./images/04-architecture-and-diagram-exports.md) / [05-history](./images/05-history-and-metrics-visuals.md)）

---

## 全体サマリー：現状（As-Is）と目標（To-Be）の切り分け

本構成では、**現行原稿・実装の現在地（現状）**と、**Advent Calendar 公開時およびアプリ次期版で目指す姿（目標）**を混同しないよう、以下の軸で切り分けます。

| 対象軸 | 現状（As-Is / 2026-12-06 時点） | 目標（To-Be / 公開・次期目標） |
| :--- | :--- | :--- |
| **記事原稿の完成度** | 開発動機・独自機能メモ・AI ツール遍歴・素朴な疑問（ブラウザ/Electron/DOM）が並んだ初稿段階 | 読者（伺かユーザー・開発者）が「WebView 型 Android ベースウェア × Google Gemini 開発」の全体像と面白さを追える構成図・画像付き完成記事 |
| **ソフトウェア実装** | `v0.2.2` リリース済み（Windows/Android 対応、オーバーレイ修正完了、`verify:spec` 44.37% 実装、ネットワーク更新不可、`dpi` パッチ廃止済み） | `v0.3.0` に向けた OPEN Issue 27 件のトリアージ推進、Web 型プラグイン拡張の方向性判断（廃止、または Firefox Mobile / VS Code を参考にした再設計）、UI 保守性の改善 |
| **アセット・運用** | 構成図 9 本（Mermaid）と外部画像種別台帳 5 本を定義済み、実機・画面スクショは未撮影 | 他アプリ背景・AVD 併用で壁紙非露出の画像を揃え、Secret Gist プレビューを経て公開日に Public Gist 公開 |

---

## 0. 導入（リード文・Advent Calendar 挨拶と前提共有）

* **現状（As-Is）**:
  * 「AI によるコード生成で Android 向け SSP 風ベースウェアを作っている」という簡潔な前置きのみ。
* **目標（To-Be）**:
  * 「伺か・伺的 [第2会場] Advent Calendar 2026」参加記事としての導入挨拶を添え、タイトルの 2 軸（**WebView 型 Android ベースウェア** × **Google Gemini と作っている話**）と、現在地（`v0.2.2` 公開済み・`v0.3.0` 開発中）を冒頭で明示する。
* **挿入予定アセット**:
  * 外部画像: `IMG-AND-01`（Android システムオーバーレイ動作の代表キャプチャ、参照: [01-android-overlay-captures.md](./images/01-android-overlay-captures.md)）

---

## 1. `# ソフトウェアとその開発について`

### 1.1 `## 本ベースウェアの非SSP特徴（AIの翻案を改変）。`

* **現状（As-Is）**:
  * 厳選済みの [custom-features-summary.md](../../../nam-spec/custom-features-summary.md) に基づく 4 分類（Android 常駐［前提・特徴なし］／WASM・JS プラグイン［廃止検討中］・SHIORI 代替／コマンドパレット／TOML スロット・SSP 設定変換・標準 CLI ヘルプ）を箇条書きで掲載。
* **目標（To-Be）**:
  * 厳選した 4 分類の骨格は維持しつつ、全体構成図 `DIAG-01` と代表 UI キャプチャ（`IMG-UI-01`, `IMG-UI-02`）を添えて「Android 常駐＋Windows 互換＋SSP 相互運用」の立体像を直感的に伝える。
  * Web 型（JavaScript）プラグイン拡張については、簡素化のための廃止案と並行し、継続・再設計する場合の参照モデルとして **Firefox Mobile（Android 上での WebExtensions 権限・マニフェスト運用）** および **VS Code（宣言的 Contribution Points・遅延起動・コマンドパレット統合）** を挙げる。
* **挿入予定アセット**:
  * 構成図: `DIAG-01` 全体構成図（WebView × Rust × OS 連携、[architecture-diagrams.md](./architecture-diagrams.md)）
  * 外部画像: `IMG-UI-01` コマンドパレット、`IMG-UI-02` TOML 設定スロット／SSP 変換 UI（[03-custom-ui-and-tools-captures.md](./images/03-custom-ui-and-tools-captures.md)）

### 1.2 設計上の疑問と技術的実態（ブラウザ / Electron / DOM 方式の振り返り）

* **現状（As-Is）**:
  * 「極論、ブラウザ完結の方が良いのでは？」「Electron はコスト高？」「静的 HTML を script で改変しているふしがある。React 仮想 DOM 対 実 DOM をどう考えるか？」という率直な疑問・迷いが未整理のまま書かれている。
* **目標（To-Be）**:
  * 率直な疑問のトーンを残しつつ、実コード（[codebase-insights-catalog.md](../../../developer/core/codebase-insights-catalog.md) / [frontend-and-ipc-bridge.md](../../../developer/core/frontend-and-ipc-bridge.md)）から見えた「現状の合理性」と「今後の改善目標」を切り分けて着地させる。
  * **現状の合理性**: Android `TYPE_APPLICATION_OVERLAY` 常駐・Shift_JIS 透過 `OverlayVfs`・32-bit DLL 隔離（`shiori-host32`）・FMO/SSTP・DWM 連結プレビュー・`.ico`/`.cur`/`.ani` デコードはブラウザ単体では不可。最小スケルトン HTML＋Vanilla TS＋`requestAnimationFrame` 直接 DOM 更新はオーバーレイ追従で低遅延。
  * **今後の課題・目標**: `character.ts`（59 KB）や `modal-settings-handlers.ts`（44.8 KB）へ手続きコードが集中する肥大化への対処、および Web 型（JS）プラグイン拡張の整理判断（廃止して SHIORI/SAORI 互換へ集中するか、Firefox Mobile の WebExtensions モデルと VS Code の拡張アーキテクチャ［宣言的メニュー／コマンド統合・分離実行］を参考に再設計するか）。
* **挿入予定アセット**:
  * 構成図: `DIAG-02` Windows 32-bit DLL 隔離図、`DIAG-03` Android オーバーレイ IPC ブリッジ図（[architecture-diagrams.md](./architecture-diagrams.md)）
  * 外部画像: `IMG-WIN-01` ドラッグ追随 `#coord-popup` & スナップ、`IMG-WIN-02` DWM 連結タスクバープレビュー（[02-windows-desktop-captures.md](./images/02-windows-desktop-captures.md)）

### 1.3 実装の裏側で効いている地味な互換・品質基盤（任意抜粋枠）

* **現状（As-Is）**:
  * 現行原稿には未記載。
* **目標（To-Be）**:
  * 伺か技術者・開発者読者向けの読み応えとして、実コードから 2〜3 点だけ抜粋して紹介する（`shiori-host32` の `isolate_ipc_stdout()`、`win_icon.rs` の `.cur`/`.ani` 解析、動的書き換えが必要な SSP 右クリックメニュー、`onTrimMemory` 連動キャッシュ解放など）。
  * 事実境界として「`dpi` 独自パッチは廃止済み」「ゴーストのネットワーク更新は現状未対応」を明示し、実装済みと未対応を混同させない。

---

## 2. `# ここ数年ぐらいの話`

### 2.1 開発のきっかけと初期の迷走（2025年春〜2026年夏）

* **現状（As-Is）**:
  * 記憶ベースの記述（「初コミットは 2025年3月らしい」「古いコミットは全部 2026年5月4日」）と、家族のエピソード・当初名「Ararat」・Dioxus 迷走・他 GUI 経験が時系列前後して記載されている。
* **目標（To-Be）**:
  * Git 事実（初コミット `2025-04-20`、履歴整理 `2026-05-04` は Author Date 保持・Committer Date 更新）へ補正し、個人情報・表現粒度を点検したうえで読みやすい時系列へ整える。
* **挿入予定アセット**:
  * 構成図: `DIAG-04` 開発タイムライン & 仕様駆動・AI 品質ゲート図（[architecture-diagrams.md](./architecture-diagrams.md)）

### 2.2 開発再開・仕様駆動化と AI ツール遍歴（2026年10月24日〜11月）

* **現状（As-Is）**:
  * `2026-10-24` の再開、`ukadoc` サブモジュール化、Google Jules / Opencode Free / Android Studio / Antigravity 等の使用感、`pono_droid` の認知・紹介、GitHub Issues・MCP 導入が列挙されている。
* **目標（To-Be）**:
  * タイトルの「Google Gemini と作っている話」の核として、Gemini 系の進化（Jules Gemini 3.8 15 並列 → Android Studio 旧世代モデル → Antigravity Gemini 4 Hydrogen / Argon / Neon・`/swarm`）と、**AI 大量生成（再開後 2,609 コミット / 全体の 97.7%）を支えた品質ゲート（`.coupling.toml`, `.deslop-please.allow`, `verify:spec`）** を対比して語る。
  * 実装自体を広く参考にしたわけではない（例: `shiori-host32` は開発の流れで実装）が、Web（Ikagaka）・モバイル（Androidの伺か / Ukadroid［割と並行］）・Linux/macOS（ninixw / Ourin［割と並行・参照］）といった他 OS 向け互換ベースウェアが共通して行う **「他 OS での SHIORI 代替読込み」** のアプローチ自体から発想を得ている点を明示する（`DIAG-07`）。
  * 一方で、開発当時に知らなかったもの（Nanidroid / まめフラスコ）や、1次・2次開発期と割と同時期・並行して進められていたもの（pono-droid / Engawa / ninix-kagari リメイク / Utatane / areka［割と並行］）は直接の影響源から切り分け、SSP や先達も含めた総合的な互換ベースウェア群として別図（`DIAG-08`）で俯瞰する（`pono_droid` の認知・紹介経緯含む。1次開発期［2025年春〜夏］と 2次開発期［2026年10月〜］の差も大きく、時期や前後関係の認識は概算で実際とは異なる可能性がある旨も添える）。
* **挿入予定アセット**:
  * 外部画像: `IMG-HIS-01` コミット密度・推移グラフ、`IMG-HIS-02` `verify:spec` 監査サマリー、`IMG-HIS-03` 先達・並行ベースウェア群からの設計発想・参照マップ、`IMG-HIS-04` 互換ベースウェア群の俯瞰図（SSP・先達込み）（[05-history-and-metrics-visuals.md](./images/05-history-and-metrics-visuals.md)）

### 2.3 リリース経緯（現状）と `v0.3.0` 以降の展望（目標）

* **現状（As-Is / 到達点）**:
  * `2026-12-04`: `v0.1.0`（Android 署名修正版含む）・`v0.1.1`。
  * `2026-12-05`: `v0.2.0`（不具合修正、SSP 互換設定強化、多言語対応、macOS 互換 ID 変更）、`v0.2.1`（オーバーレイ修正失敗）→ `v0.2.2`（修正完了）。
* **目標（To-Be / 今後の展望）**:
  * `v0.3.0`: GitHub Issues（全 27 件のトリアージ結果、参照: [spec.md](../../../../../specs/001-issue-triage-roadmap/spec.md)）の代表的な問題修正・機能改善、および実機検証待ち項目（`#321` 等）の消化。
  * 中長期: 公開ドキュメントと実装の整合維持、不要拡張の整理、クロスプラットフォーム安定化。
* **挿入予定アセット**:
  * 外部画像: `IMG-UI-03` アプリ内仕様準拠テストランナー／開発者パレット（[03-custom-ui-and-tools-captures.md](./images/03-custom-ui-and-tools-captures.md)）
