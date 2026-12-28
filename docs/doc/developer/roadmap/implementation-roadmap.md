# 全体実装ロードマップ（大まかな実装段階）

本文書では、Nanai Android Mascot の開発全体を俯瞰した大まかな実装段階（マクロフェーズ）を定義します。直近のリリース計画・進捗は [v0.3.0-release-plan.md](./v0.3.0-release-plan.md)、Open Issue 棚卸しから抽出したリスクと 4 Wave 対応計画は [issue-exposed-risks.md](../process/issue-exposed-risks.md) および [issue-risk-mitigation-plan.md](../process/issue-risk-mitigation-plan.md)、当面の実装手順は [near-term-implementation-plan.md](./near-term-implementation-plan.md)、Phase 3 以降の後回し段階は [deferred-implementation-plan.md](./deferred-implementation-plan.md) を参照してください。

---

## 1. 全体の実装段階

| 段階    | 名称                                         | 進捗状況                  | 主な目的・スコープ                                                                                                                                                               | 詳細・関連ドキュメント                                                                                                                                                                             |
| :------ | :------------------------------------------- | :------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase 1 | ドキュメント整理・トピックハブ構築（先行）   | 完了                      | 散在した仕様・検討書の再分類、センシティブ文書の分離、`index.md` 目次作成、`docs/README.md` 刷新                                                                                 | [documentation-reclassification-plan.md](./documentation-reclassification-plan.md), [README.md](../../../README.md)                                                                                |
| Phase 2 | 当面のもろもろの実装                         | 実装完了（QA 待ち）       | 配布・アップデーター・マルチドライブ・ライセンス表示・状態保存（`#283`, `#282`, `#270`）、`.nar` 拡張子関連付け（SSP 優先）・エイリアス登録など直近の基盤仕上げ                  | [near-term-implementation-plan.md](./near-term-implementation-plan.md)                                                                                                                             |
| Phase 3 | リンター対応・構造整理                       | 完了                      | `deslop-please` 許容リスト削減、`cargo-coupling` 品質維持、循環依存解消、未使用コード整理、`#251` パッチ解消目標                                                                 | [deferred-implementation-plan.md](./deferred-implementation-plan.md), [strict-code-verification-system.md](../release-and-ops/strict-code-verification-system.md)                                  |
| Phase 4 | 実機検証・品質保証・v0.3.0 安定化 (QA)       | 進行中（Wave 0〜2 推進）  | Open Issue 露呈リスク（R1〜R8）の 4 Wave 対処（Issue/CI ゲート整備、自己更新データ保全・不可逆公開ガード、基幹バグ修正、Windows / Android 実機 QA `#380`/`#381`/`#392`）          | [v0.3.0-release-plan.md](./v0.3.0-release-plan.md), [issue-risk-mitigation-plan.md](../process/issue-risk-mitigation-plan.md), [packaging-and-release.md](../release-and-ops/packaging-and-release.md) |
| Phase 5 | 配布・公開・将来的なストア対応               | 将来検討（段階展開方針）  | GitHub Releases + Scoop 安定化・署名（`#305`/`#306`）→ winget/F-Droid（`#302`/`#304`）→ MS Store/Google Play（`#299`/`#301`）の段階開放                                           | [deferred-implementation-plan.md](./deferred-implementation-plan.md), [distribution-strategy.md](../release-and-ops/distribution-strategy.md), [app-updater.md](../release-and-ops/app-updater.md) |
| Phase 6 | 規格対応・多言語化の推進（長期・数か月単位） | 継続中（Wave 3 / 長期）   | UKADOC / SSP 互換仕様の未実装・一部対応解消、Tier 1 優先の `L2 → L3/L4` 昇格（`#383`/`#393`）、`ukadoc-ssp/functions`（`#384`）、実験機能隔離（R7）、多言語対応拡充を継続消化    | [deferred-implementation-plan.md](./deferred-implementation-plan.md), [v0.3.0-spec-compliance-tasks.md](./v0.3.0-spec-compliance-tasks.md), [spec-implementation-and-assurance-plan.md](../planning/spec-implementation-and-assurance-plan.md) |

---

## 2. 進め方の基本方針

1. **まず Phase 1（ドキュメント整理・再分類）** を先行させ、現行仕様・検討書・センシティブ文書・旧計画の境界と目次を整える（完了）。
2. 続いて **Phase 2（当面の実装）→ Phase 3（リンター・構造整理）→ Phase 4（v0.3.0 安定化・実機検証）** の順で基盤と品質を固める。
3. **Phase 4 では Open Issue 露呈リスク（R1〜R8）に対する 4 Wave 順で進める**（[issue-risk-mitigation-plan.md](../process/issue-risk-mitigation-plan.md)）：
   - **Wave 0（止血・見通し回復）**: 実装済/検討中 Issue の棚卸し、ラベル整備、データ損失リスクの優先枠確保（R5 先行 / R8）。
   - **Wave 1（リリース境界の確立）**: 自己更新データ保全（`#363`/`#362`）、不可逆なクレート名・CLI 仕様の確定（`#376`–`#378`/`#387`）、ライセンス鮮度 CI（`#379`）・権利境界（`#337`/`#355`/`#385`）、CI ソフトフェイルの段階的必須化（R5 / R6 / R8）。
   - **Wave 2（日常体験・両 OS 安定化）**: ゴースト実行系・バルーン/メニュー基幹バグ修正と回帰テスト整備、Windows/Android 実機 QA 完走と差異管理（R2 / R3 / R4）。
   - **Wave 3（適合精度向上と実験隔離）**: Tier 1 優先の `L2 → L3/L4` 昇格・新規仕様即時分別（`#393`）および実験テーマのフラグ/Backlog 隔離（R1 / R7）。
4. 機能実装で負債を増やさないよう、各ステップ完了時にも `npm run lint:rust` / `npx @biomejs/biome check` / `npm run verify:spec` を随時実行する。
5. **Phase 6（規格対応の推進）は数か月単位の長期タスク** として位置づけ、基盤整理と配布サイクルが安定した後に継続的なイテレーションで消化する。
