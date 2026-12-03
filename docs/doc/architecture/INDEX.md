# アーキテクチャ設計目次 (`doc/architecture/`)

`docs/doc/architecture/` 配下の現行アーキテクチャ設計ドキュメントです。

- 全体のシステム構成図は [developer/architecture.md](../developer/architecture.md) を参照してください。
- 破壊的変更を伴う未決定の検討案は [sensitive/index.md](../sensitive/index.md) へ分離しています。
- 過去の Rust / WASM 移行シリーズ（概案・各論 1〜9・総論）は [archive/index.md](../archive/index.md) へ退避しています。

---

## 現行ドキュメント一覧

| 文書 | 区分 | 概要 |
| :--- | :--- | :--- |
| [shiori-runtime-and-dynamic-module-policy.md](./shiori-runtime-and-dynamic-module-policy.md) | 現行方針 / 設計 | SHIORI 実行環境・動的モジュール配信・ロード方針 |
| [shiori-support-design.md](./shiori-support-design.md) | 設計仕様 | 単一ゴースト・複数キャラクター前提での SHIORI 実行アーキテクチャ |
