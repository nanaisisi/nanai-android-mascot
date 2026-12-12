# 外部画像種別ファイル 04: 構成図の書き出し画像 (`04-architecture-and-diagram-exports`)

本ファイルは、[architecture-diagrams.md](../architecture-diagrams.md) に定義した Mermaid 構成図を、**モバイル閲覧や Gist 外への転載向けに SVG / PNG として事前レンダリングした画像** の管理台帳です。画像データ本体は本リポジトリ（`nanai-android-mascot`）の外（Gist 側または別配置先）に置きます。

> 親構成: [article-structure.md](../article-structure.md) / 構成図ソース: [architecture-diagrams.md](../architecture-diagrams.md) / 書き出し手順: [capture-and-export-guide.md](../capture-and-export-guide.md)

---

## 1. 種別ガイドライン

* **運用方針**: GitHub Gist 本文では原則 Mermaid コードブロックを直接記述するが、長大な図がモバイル幅で潰れる場合や他プラットフォームへ展開する場合のフォールバック／差し替え用として書き出し画像を外部管理する。
* **推奨フォーマット**: SVG（ベクター優先）または高解像度 PNG（幅 1600px、ライト/ダーク両背景で視認できる背景色付き）。
* **同期ルール**: [architecture-diagrams.md](../architecture-diagrams.md) の Mermaid ソースを変更した場合は、対応する書き出し画像も再生成して URL の版数を上げる。

---

## 2. 書き出し画像一覧（本リポジトリ外データ参照）

| 画像 ID | 元構成図 ID | 差し込み先セクション | 内容 | 形式 | 配置先パス / URL（本リポジトリ外） | 状態 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `IMG-DIAG-01` | `DIAG-01` | 1.1 非 SSP 特徴 | 全体構成図（WebView × Rust × OS 連携・書き出し版） | SVG / PNG | `TBD (external host)` | 未生成 |
| `IMG-DIAG-02` | `DIAG-02` | 1.2 技術的実態 | Windows 32-bit SHIORI DLL 隔離 & `stdout` 退避シーケンス | SVG / PNG | `TBD (external host)` | 未生成 |
| `IMG-DIAG-03` | `DIAG-03` | 1.2 技術的実態 | Android オーバーレイ独自 IPC ブリッジ構成図 | SVG / PNG | `TBD (external host)` | 未生成 |
| `IMG-DIAG-04` | `DIAG-04` | 2.1 / 2.2 開発経緯 | 開発タイムライン & 仕様駆動・品質ゲート図 | SVG / PNG | `TBD (external host)` | 未生成 |
