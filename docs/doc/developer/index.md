# 開発者向けドキュメント目次 (`doc/developer/`)

`docs/doc/developer/` 配下の開発ガイド・計画書・技術仕様・レビュー記録のディレクトリ目次です。テーマ別の横断目次は [topics/index.md](../topics/index.md) を参照してください。

---

## 1. 開発ロードマップ・作業計画

| 文書 | 区分 | 概要 |
| :--- | :--- | :--- |
| [implementation-roadmap.md](./implementation-roadmap.md) | 現行計画 | Phase 1〜6 の全体開発ロードマップ |
| [documentation-reclassification-plan.md](./documentation-reclassification-plan.md) | 現行計画 (Phase 1) | ドキュメント再分類・トピック整理の作業計画 |
| [near-term-implementation-plan.md](./near-term-implementation-plan.md) | 現行計画 (Phase 2) | 当面の細かい実装手順（`#283`, `#282`, `#270` 等） |
| [deferred-implementation-plan.md](./deferred-implementation-plan.md) | 現行計画 (Phase 3〜6) | 後回し・長期・要慎重検討トラックの段階計画 |

---

## 2. 配布・ビルド・設定・運用

| 文書 | 区分 | 概要 |
| :--- | :--- | :--- |
| [app-updater.md](./app-updater.md) | 現行記録 / 仕様 | `tauri-plugin-updater` による本体自動アップデーター・署名・分類 |
| [code-continuity-and-upgrade-policy.md](./code-continuity-and-upgrade-policy.md) | 現行方針 / 運用 | アップデート時の後方互換性・データ移行・コード継続性方針 |
| [distribution-strategy.md](./distribution-strategy.md) | 現行方針 | 配布形態（ストア vs 直接配布）、形式×経路、アセット保護方針 |
| [packaging-and-release.md](./packaging-and-release.md) | 現行記録 / 仕様 | Windows / Android パッケージングおよび `release.yml` フロー |
| [build-configuration.md](./build-configuration.md) | 現行記録 / 仕様 | Vite / Cargo Features / ビルド・検証コマンドリファレンス |
| [toml-configuration.md](./toml-configuration.md) | 現行記録 / 仕様 | `config.initial.toml` / `config.local.toml` の構造と永続化棲み分け |
| [code-continuity-and-upgrade-policy.md](./code-continuity-and-upgrade-policy.md) | 現行方針 / 運用 | コードの継続性とアップデート互換性方針（データ・IPC・署名鍵保護） |
| [strict-code-verification-system.md](./strict-code-verification-system.md) | 現行記録 / 仕様 | リンター・検証ゲート運用仕様 |
| [coverage-tarpaulin.md](./coverage-tarpaulin.md) | 開発手順 | Rust カバレッジ計測ガイド（Tarpaulin） |
| [specs/dpi-patch-spec.md](./specs/dpi-patch-spec.md) | 既知パッチ記録 | `Cargo.toml` の `dpi` クレート改変仕様（`#251`） |

---

## 3. アーキテクチャ・ウィンドウ・ライフサイクル実装

| 文書 | 区分 | 概要 |
| :--- | :--- | :--- |
| [architecture.md](./architecture.md) | 現行記録 / 設計 | システム全体アーキテクチャ（Frontend / Tauri / Rust） |
| [project-spec.md](./project-spec.md) | 現行記録 / 設計 | プロジェクト全体仕様概要 |
| [data-model.md](./data-model.md) | 現行記録 / 設計 | 主要データモデル定義 |
| [implementation-guide.md](./implementation-guide.md) | 開発ガイド | 実装ガイドライン |
| [ipc-patterns-evaluation.md](./ipc-patterns-evaluation.md) | 技術評価 | Tauri IPC パターン評価 |
| [ghost-boot-and-switch-unified-lifecycle-spec.md](./ghost-boot-and-switch-unified-lifecycle-spec.md) | 現行記録 / 仕様 | ゴースト起動・切り替え統合ライフサイクル仕様 |
| [window-and-ghost-preloading-architecture.md](./window-and-ghost-preloading-architecture.md) | 現行記録 / 設計 | ウィンドウ・ゴースト先行キャッシュ設計 |
| [window-display-and-interaction-status-summary.md](./window-display-and-interaction-status-summary.md) | 状況整理 | ウィンドウ表示・インタラクション実装状況サマリー |
| [character-interaction-area-coupling-spec.md](./character-interaction-area-coupling-spec.md) | 現行記録 / 仕様 | キャラクター当たり判定・インタラクション結合仕様 |
| [balloon-dpi-scaling-spec.md](./balloon-dpi-scaling-spec.md) | 現行記録 / 仕様 | バルーン DPI スケーリング仕様 |
| [doc-balloon-ssp-specs.md](./doc-balloon-ssp-specs.md) | 仕様メモ | バルーン SSP 仕様関連メモ |
| [menu-sizing-specification.md](./menu-sizing-specification.md) | 現行記録 / 仕様 | メニューサイズ算出仕様 |
| [ssp-menu-exact-spec.md](./ssp-menu-exact-spec.md) | 現行記録 / 仕様 | SSP 互換メニュー構造仕様 |
| [ssp-menu-compliance-review.md](./ssp-menu-compliance-review.md) | レビュー記録 | SSP メニュー準拠レビュー |
| [ssp-tray-ghost-lifecycle-binding.md](./ssp-tray-ghost-lifecycle-binding.md) | 現行記録 / 仕様 | システムトレイとゴーストライフサイクル連携 |
| [ssp-windows-taskbar-jumplist-spec.md](./ssp-windows-taskbar-jumplist-spec.md) | 現行記録 / 仕様 | Windows タスクバー JumpList 仕様 |
| [system-tray-troubleshooting-and-architecture.md](./system-tray-troubleshooting-and-architecture.md) | 現行記録 / 運用 | システムトレイ構成・トラブルシューティング |
| [tray-origin-ssp-comparison.md](./tray-origin-ssp-comparison.md) | 比較記録 | トレイ起点挙動の SSP 比較 |

---

## 4. 移行レビュー・アーカイブ・履歴

| 文書 | 区分 | 概要 |
| :--- | :--- | :--- |
| [rust-migration-review.md](./rust-migration-review.md) | レビュー記録 | Rust 移行に関するレビュー |
| [migration_plan_ts_to_wasm.md](./migration_plan_ts_to_wasm.md) | 移行記録 | TS → WASM 移行計画メモ |
| [TODO.md](./TODO.md) | アーカイブ | 初期開発時の TODO 記録 |
| [implementation_plan.artifact.md](./implementation_plan.artifact.md) | アーカイブ | バルーン `descript-txt` 適合の個別計画記録 |
