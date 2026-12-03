# アーカイブ・旧計画文書目次 (`doc/archive/`)

`docs/doc/archive/` 配下は、役割を終えた旧計画書・履歴書・調査記録・細分化済みの旧 Rust/WASM 移行メモを退避したアーカイブディレクトリです。

> **[現行ドキュメントへの案内]** 現在の全体ロードマップは [implementation-roadmap.md](../developer/implementation-roadmap.md)、直近タスクは [near-term-implementation-plan.md](../developer/near-term-implementation-plan.md) を参照してください。

---

## 1. 旧計画・履歴・調査 (`planning/`)

| 文書 | 区分 | 概要 |
| :--- | :--- | :--- |
| [implementation-plan-and-spec.md](./planning/implementation-plan-and-spec.md) | 旧統合仕様 | Phase 2+ 統合技術仕様書（過去記録） |
| [pending-issues-and-roadmap.md](./planning/pending-issues-and-roadmap.md) | 旧ロードマップ | 過去フェーズの検討事項・ロードマップ記録 |
| [TODO.md](./planning/TODO.md) | 旧 TODO | 初期開発時の TODO 記録 |
| [implementation_plan.artifact.md](./planning/implementation_plan.artifact.md) | 個別計画記録 | バルーン `descript-txt` 適合の個別計画記録 |
| [documentation-proposal.md](./planning/documentation-proposal.md) | 旧文書計画 | 2025年7月の旧ドキュメント整備案 |
| [doc-history.md](./planning/doc-history.md) | 旧変更履歴 | 過去フェーズのドキュメント変更履歴 |
| [migration_plan_ts_to_wasm.md](./planning/migration_plan_ts_to_wasm.md) | 旧移行メモ | TS → WASM 移行計画メモ |
| [rust-migration-review.md](./planning/rust-migration-review.md) | 旧レビュー | Rust 移行に関する過去レビュー記録 |
| [ghost-image-load-issue-investigation.md](./planning/ghost-image-load-issue-investigation.md) | 調査記録 | ゴースト画像読み込み不具合調査記録 |

---

## 2. 旧 Rust / WASM 移行シリーズ (`rust-migration/`)

| 文書 | 位置づけ | 概要 |
| :--- | :--- | :--- |
| [rust-migration-overview.md](./rust-migration/rust-migration-overview.md) | 概案 | 背景・課題・移行アジェンダ |
| [rust-migration-api-extensibility.md](./rust-migration/rust-migration-api-extensibility.md) | 各論 1 | API 活用と拡張性設計 |
| [rust-migration-memory.md](./rust-migration/rust-migration-memory.md) | 各論 2 | WASM メモリ管理と Zero-Copy 戦略 |
| [rust-migration-ecs.md](./rust-migration/rust-migration-ecs.md) | 各論 3 | データ指向エンジン（Areka モデル） |
| [rust-boundary-responsibilities.md](./rust-migration/rust-boundary-responsibilities.md) | 各論 4 | TS ⇔ WASM ⇔ Native Rust の 3 層境界 |
| [rust-wasm-tradeoffs.md](./rust-migration/rust-wasm-tradeoffs.md) | 各論 5/6 | WASM 制約と Native オフロード比較 |
| [rust-paradigms-design.md](./rust-migration/rust-paradigms-design.md) | 各論 7 | 関数型 (FP) / OOP ハイブリッド設計 |
| [asset-caching-strategy.md](./rust-migration/asset-caching-strategy.md) | 各論 8 | アセットプリロード・三層キャッシュ戦略 |
| [wasm-module-architecture.md](./rust-migration/wasm-module-architecture.md) | 各論 9 | WASM バインディングのモジュール分割 |
| [rust-migration-summary.md](./rust-migration/rust-migration-summary.md) | 総論 | 各論統合・移行ロードマップ総括 |
| [rust-migration-and-crate-evaluation.md](./rust-migration/rust-migration-and-crate-evaluation.md) | クレート評価 | Rust 移行に伴う外部クレート比較評価 |
