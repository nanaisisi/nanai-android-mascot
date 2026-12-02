# 全体実装ロードマップ（大まかな実装段階）

本文書では、Nanai Android Mascot の開発全体を俯瞰した大まかな実装段階（マクロフェーズ）を定義します。直近で着手する細かい実装手順は [near-term-implementation-plan.md](./near-term-implementation-plan.md)、Phase 2 以降の後回しとする細かい段階は [deferred-implementation-plan.md](./deferred-implementation-plan.md) を参照してください。

---

## 1. 全体の実装段階

| 段階 | 名称 | 主な目的・スコープ | 詳細・関連ドキュメント |
| :--- | :--- | :--- | :--- |
| Phase 1 | 当面のもろもろの実装 | 配布・アップデーター・マルチドライブ・ライセンス表示など直近の基盤機能を仕上げる | [near-term-implementation-plan.md](./near-term-implementation-plan.md) |
| Phase 2 | リンター対応・構造整理 | `deslop-please` 許容リスト削減、`cargo-coupling` 品質維持、循環依存解消、未使用コード整理、型・フォーマット統一 | [deferred-implementation-plan.md](./deferred-implementation-plan.md), [strict-code-verification-system.md](./strict-code-verification-system.md) |
| Phase 3 | 実機検証・品質保証 (QA) | Windows 実動作、Android 実機／エミュレータ（オーバーレイ・ForegroundService・R8 難読化・SD カード移動・SAF）の検証 | [deferred-implementation-plan.md](./deferred-implementation-plan.md), [packaging-and-release.md](./packaging-and-release.md) |
| Phase 4 | ドキュメント整理・トピックハブ構築 | 散在した仕様・検討書の整理、`docs/README.md` 刷新、テーマ別トピックリンク集の作成、旧計画書のアーカイブ区別 | [deferred-implementation-plan.md](./deferred-implementation-plan.md), [README.md](../../README.md) |
| Phase 5 | 配布・公開・将来的なストア対応 | GitHub Secrets 運用、Scoop 独自バケット構築、ユーザー向けガイド更新、将来的な商用署名・ストア対応 | [deferred-implementation-plan.md](./deferred-implementation-plan.md), [distribution-strategy.md](./distribution-strategy.md), [app-updater.md](./app-updater.md) |
| Phase 6 | 規格対応・独自拡張の推進（長期・数か月単位） | UKADOC / SSP 互換仕様（SHIORI / さくらスクリプト / サーフェス / 外部プロトコル）・NAM 独自操作・Android 高度化の継続的消化 | [deferred-implementation-plan.md](./deferred-implementation-plan.md), [spec-implementation-and-assurance-plan.md](../design/planning/spec-implementation-and-assurance-plan.md) |

---

## 2. 進め方の基本方針

1. **Phase 1（当面の実装）→ Phase 2（リンター・構造整理）→ Phase 3（実機検証）→ Phase 4（ドキュメント整理）** の順で基盤と運用体制を固める。
2. 機能実装で負債（循環依存・肥大化ディレクトリ・未使用コード）を増やさないよう、Phase 1 の各ステップ完了時にも `npm run lint:rust` / `npx @biomejs/biome check` / `npm run verify:spec` を随時実行する。
3. **Phase 6（規格対応実装の推進）は数か月単位の長期タスク** として位置づけ、基盤整理と配布サイクルが安定した後に継続的なイテレーションで消化する。
