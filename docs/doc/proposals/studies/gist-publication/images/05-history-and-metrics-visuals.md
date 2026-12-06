# 外部画像種別ファイル 05: 開発経緯・定量メトリクスビジュアル (`05-history-and-metrics-visuals`)

本ファイルは、`# ここ数年ぐらいの話` およびプロジェクト全体像の裏付けとして使用する **コミット推移・仕様監査メトリクス・設計発想の軸・コード重心チャート** の画像管理台帳です。画像データ本体は本リポジトリ（`nanai-android-mascot`）の外（Gist 側または別配置先）に置きます。

> 親構成: [article-structure.md](../article-structure.md) / 元データ参照: [codebase-insights-catalog.md](../../../../developer/core/codebase-insights-catalog.md) / [architecture-diagrams.md](../architecture-diagrams.md)

---

## 1. 種別ガイドライン

* **生成対象**: グラフ・発想整理図・監査サマリー可視化画像。テキストだけでは伝わりにくい開発密度（2026-10-24 以降の急増）や、設計の発想軸を直感的に伝える目的で使用する。
* **推奨フォーマット**: PNG または SVG（幅 1200px〜1600px、コントラスト明瞭な配色）。
* **事実整合性ルール**:
  * 図内に記載するコミット数・仕様項目数・バージョン番号は、必ず基準日（例: `2026-12-06` 時点）を明記する。
  * 既存ベースウェア群については「実装全般の参考」ではなく、Web（Ikagaka）・モバイル（Androidの伺か / Ukadroid［割と並行］）・Linux/macOS（ninixw / Ourin［割と並行・参照］）に共通する「他 OS での SHIORI 代替読込み」という発想源として改行列挙で敬意を持って言及する（`DIAG-07`）。
  * 開発当時に知らなかったもの（Nanidroid / まめフラスコ）や割と同時期・並行していたもの（pono-droid / Engawa / ninix-kagari リメイク / Utatane / areka）は、先達も含めた同系互換ベースウェア群の総合俯瞰図（`DIAG-08`）として別図にまとめ、1次開発期と 2次開発期の差も含め時期感・前後関係は概算で実際とは異なる可能性がある旨を注記する。

---

## 2. ビジュアルアセット一覧（本リポジトリ外データ参照）

| 画像 ID | 差し込み先セクション | 可視化内容・狙い | 元データソース | 形式 | 配置先パス / URL（本リポジトリ外） | 状態 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `IMG-HIS-01` | 2.2 開発再開・AI ツール遍歴 | 2025-04〜2026-12 のコミット推移グラフ（全 2,670 件中 10/24 以降 2,609 件の集中を可視化） | `git log` 統計 | PNG / SVG | `TBD (external host)` | 未生成 |
| `IMG-HIS-02` | 2.2 仕様駆動化と品質ゲート | `verify:spec` レイヤー到達率（2,515 項目・44.37% 実装・L0〜L4 分布）のサマリー図 | `scripts/verify_spec_compliance.py` | PNG / SVG | `TBD (external host)` | 未生成 |
| `IMG-HIS-03` | 1.1 / 2.2 先達・並行からの設計発想・参照 | 他 OS での SHIORI 代替読込みという共通発想源（Ikagaka / Androidの伺か / Ukadroid［割と並行］ / ninixw / Ourin［割と並行・参照］）を示すマップ（`DIAG-07`） | `architecture-diagrams.md` | PNG / SVG | `TBD (external host)` | 未生成 |
| `IMG-HIS-04` | 1.1 / 2.2 互換ベースウェア群の俯瞰（SSP・先達込み） | `SSP`・先達も含め、未認知・並行のベースウェア群（Nanidroid / まめフラスコ / pono-droid / Engawa / ninix-kagari / Utatane / areka 等と本作）を総合的に並列俯瞰する図（`DIAG-08`） | `architecture-diagrams.md` | PNG / SVG | `TBD (external host)` | 未生成 |
| `IMG-HIS-05` | 1.2 設計上の疑問（DOM・肥大化） | ソースファイルサイズ Top 10 による「TS 制御 vs OS 互換エッジケース」重心チャート（`DIAG-09`） | `codebase-insights-catalog.md` | PNG / SVG | `TBD (external host)` | 未生成 |
