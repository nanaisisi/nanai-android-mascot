# 開発者向けドキュメント目次 (`doc/developer/`)

`docs/doc/developer/` 配下の開発ガイド・ロードマップ・運用・設計ドキュメントの目次です。ルート直下にはファイルを置かず、目的別のサブディレクトリへ整理しています。全体目次は [docs/doc/index.md](../index.md) を参照してください。

---

## サブディレクトリ一覧

| ディレクトリ              | 役割・対象範囲                                                                                           | 目次                                                                 |
| :------------------------ | :------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------- |
| `roadmap/`                | Phase 1〜6 の全体開発ロードマップ、近接実装計画、後回しトラック、文書再分類計画                          | [roadmap/index.md](./roadmap/index.md)                               |
| `release-and-ops/`        | 本体アップデーター、コード継続性方針、配布戦略、ビルド/リリース、TOML 設定、リンター/カバレッジ運用      | [release-and-ops/index.md](./release-and-ops/index.md)               |
| `core/`                   | システム全体アーキテクチャ、プロジェクト仕様概要、データモデル、実装ガイド、IPC パターン評価             | [core/index.md](./core/index.md)                                     |
| `window-and-shell/`       | ゴースト起動・切り替え統合ライフサイクル、先行キャッシュ、当たり判定結合、タスクバー・システムトレイ仕様 | [window-and-shell/index.md](./window-and-shell/index.md)             |
| `balloon-and-menu/`       | バルーン DPI スケーリング、SSP バルーン仕様、メニューサイズ算出・構造仕様・準拠レビュー                  | [balloon-and-menu/index.md](./balloon-and-menu/index.md)             |
| `architecture/`           | SHIORI 実行基盤・動的モジュールロード方針・複数キャラ前提の SHIORI 設計                                  | [architecture/index.md](./architecture/index.md)                     |
| `design-ui/`              | UI・ウィンドウ設計、標準 UI・拡張メニュー仕様、CSS サイジング仕様、モックアップ仕様                      | [design-ui/index.md](./design-ui/index.md)                           |
| `design-cache-and-async/` | キャッシュ・非同期・IPC 安定化、Web/WASM/Rust 統合、Android マルチランタイム・クレート整理               | [design-cache-and-async/index.md](./design-cache-and-async/index.md) |
| `planning/`               | 仕様実装・動作保証通貫計画（保証レベル L0〜L4）、ローディング状態表示計画                                | [planning/index.md](./planning/index.md)                             |
| `process/`                | AI 駆動開発の手法、開発アプローチ・技術選定                                                              | [process/index.md](./process/index.md)                               |
| `specs/`                  | 既知パッチ記録（`patches/dpi` クレート改変仕様 `#251` 等）                                               | [specs/index.md](./specs/index.md)                                   |

---

> - 未決定の検討書・調査研究・要慎重検討案は [proposals/index.md](../proposals/index.md) を参照してください。
> - 役割を終えた過去の計画・履歴・旧移行記録は [archive/index.md](../archive/index.md) へ退避しています。
