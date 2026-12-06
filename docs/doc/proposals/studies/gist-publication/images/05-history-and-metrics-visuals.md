# 外部画像種別ファイル 05: 開発経緯・定量メトリクスビジュアル (`05-history-and-metrics-visuals`)

本ファイルは、`# ここ数年ぐらいの話` およびプロジェクト全体像の裏付けとして使用する **コミット推移・仕様監査メトリクス・既存ベースウェア比較マップ・コード重心チャート** の画像管理台帳です。画像データ本体は本リポジトリ（`nanai-android-mascot`）の外（Gist 側または別配置先）に置きます。

> 親構成: [article-structure.md](../article-structure.md) / 元データ参照: [codebase-insights-catalog.md](../../../../developer/core/codebase-insights-catalog.md) / [baseware-comparison-plan.md](../../../research/baseware-comparison-plan.md)

---

## 1. 種別ガイドライン

* **生成対象**: グラフ・比較マトリクス・監査サマリー可視化画像。テキストだけでは伝わりにくい開発密度（2026-10-24 以降の急増）や、既存 14 ベースウェアの中でのポジションを直感的に伝える目的で使用する。
* **推奨フォーマット**: PNG または SVG（幅 1200px〜1600px、コントラスト明瞭な配色）。
* **事実整合性ルール**:
  * 図内に記載するコミット数・仕様項目数・バージョン番号は、必ず基準日（例: `2026-12-06` 時点）を明記する。
  * 他ベースウェア名や URL を図示する場合は、正確性と敬意を保った事実ベースの分類に限定する。

---

## 2. ビジュアルアセット一覧（本リポジトリ外データ参照）

| 画像 ID | 差し込み先セクション | 可視化内容・狙い | 元データソース | 形式 | 配置先パス / URL（本リポジトリ外） | 状態 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `IMG-HIS-01` | 2.2 開発再開・AI ツール遍歴 | 2025-04〜2026-12 のコミット推移グラフ（全 2,670 件中 10/24 以降 2,609 件の集中を可視化） | `git log` 統計 | PNG / SVG | `TBD (external host)` | 未生成 |
| `IMG-HIS-02` | 2.2 仕様駆動化と品質ゲート | `verify:spec` レイヤー到達率（2,515 項目・44.37% 実装・L0〜L4 分布）のサマリー図 | `scripts/verify_spec_compliance.py` | PNG / SVG | `TBD (external host)` | 未生成 |
| `IMG-HIS-03` | 2.2 `pono_droid` と立ち位置 | 既存 14 ベースウェア（Windows / Linux / macOS / Android / iOS / Web）のポジショニングマップ | `baseware-comparison-plan.md` | PNG / SVG | `TBD (external host)` | 未生成 |
| `IMG-HIS-04` | 1.2 設計上の疑問（DOM・肥大化） | ソースファイルサイズ Top 15 による「TS 制御 vs OS 互換エッジケース」重心チャート | `codebase-insights-catalog.md` | PNG / SVG | `TBD (external host)` | 未生成 |
