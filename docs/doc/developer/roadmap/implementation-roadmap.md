# 全体実装ロードマップ（大まかな実装段階）

本文書では、Nanai Android Mascot の開発全体を俯瞰した大まかな実装段階（マクロフェーズ）を定義します。直近で先行実施するドキュメント整理は [documentation-reclassification-plan.md](./documentation-reclassification-plan.md)、当面の実装手順は [near-term-implementation-plan.md](./near-term-implementation-plan.md)、Phase 3 以降の後回し段階は [deferred-implementation-plan.md](./deferred-implementation-plan.md) を参照してください。

---

## 1. 全体の実装段階

| 段階    | 名称                                         | 進捗状況             | 主な目的・スコープ                                                                                                                                                               | 詳細・関連ドキュメント                                                                                                                                                                             |
| :------ | :------------------------------------------- | :------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase 1 | ドキュメント整理・トピックハブ構築（先行）   | 完了                 | 散在した仕様・検討書の再分類、センシティブ文書の分離、`index.md` 目次作成、`docs/README.md` 刷新                                                                                 | [documentation-reclassification-plan.md](./documentation-reclassification-plan.md), [README.md](../../../README.md)                                                                                |
| Phase 2 | 当面のもろもろの実装                         | 実装完了（QA 待ち）  | 配布・アップデーター・マルチドライブ・ライセンス表示・状態保存（`#283`, `#282`, `#270`）、`.nar` 拡張子関連付け（SSP 優先）・エイリアス登録など直近の基盤仕上げ                  | [near-term-implementation-plan.md](./near-term-implementation-plan.md)                                                                                                                             |
| Phase 3 | リンター対応・構造整理                       | 完了                 | `deslop-please` 許容リスト削減、`cargo-coupling` 品質維持、循環依存解消、未使用コード整理、`#251` パッチ解消目標                                                                 | [deferred-implementation-plan.md](./deferred-implementation-plan.md), [strict-code-verification-system.md](../release-and-ops/strict-code-verification-system.md)                                  |
| Phase 4 | 実機検証・品質保証 (QA)                      | 未着手 / 検証待ち    | Windows 実動作、Android 実機／エミュレータ（オーバーレイ・ForegroundService・R8 難読化・SD カード移動・SAF）の検証                                                               | [deferred-implementation-plan.md](./deferred-implementation-plan.md), [packaging-and-release.md](../release-and-ops/packaging-and-release.md)                                                      |
| Phase 5 | 配布・公開・将来的なストア対応               | 将来検討             | GitHub Secrets 運用、ユーザー向けガイド更新、将来的な商用署名・ストア対応                                                                                                        | [deferred-implementation-plan.md](./deferred-implementation-plan.md), [distribution-strategy.md](../release-and-ops/distribution-strategy.md), [app-updater.md](../release-and-ops/app-updater.md) |
| Phase 6 | 規格対応・多言語化の推進（長期・数か月単位） | 継続中（v0.2.0 一部）| UKADOC / SSP 互換仕様の未実装・不具合解消（`Add input boxes` 優先実装・カレンダー強化、`#284`, `#250`, `#248`, `#244`）および多言語対応（i18n・UI リソース外部化）を継続的に消化 | [deferred-implementation-plan.md](./deferred-implementation-plan.md), [spec-implementation-and-assurance-plan.md](../planning/spec-implementation-and-assurance-plan.md)                           |

---

## 2. 進め方の基本方針

1. **まず Phase 1（ドキュメント整理・再分類）** を先行させ、現行仕様・検討書・センシティブ文書・旧計画の境界と目次を整える。
2. 続いて **Phase 2（当面の実装）→ Phase 3（リンター・構造整理）→ Phase 4（実機検証）** の順で基盤と品質を固める。
3. 機能実装で負債を増やさないよう、Phase 2 の各ステップ完了時にも `npm run lint:rust` / `npx @biomejs/biome check` / `npm run verify:spec` を随時実行する。
4. **Phase 6（規格対応の推進）は数か月単位の長期タスク** として位置づけ、基盤整理と配布サイクルが安定した後に継続的なイテレーションで消化する。
