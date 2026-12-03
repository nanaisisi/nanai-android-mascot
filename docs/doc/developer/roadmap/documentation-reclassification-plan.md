# ドキュメント再分類・整理 作業計画

本文書では、`docs/` 配下に散在している開発者向け文書・仕様書・検討書・計画書を、**確定度とセンシティブ度（影響範囲・破壊的変更リスク）に応じて再分類し、テーマ別トピックから迷わず辿れる構造へ整理するための作業方式** を定義します。位置づけは [implementation-roadmap.md](./implementation-roadmap.md) の **Phase 1（先行実施）** に該当します。

---

## 1. 現状の課題と再分類の基本方針

### 1.1 現状の課題

- `doc/developer/`・`doc/nam-spec/`・`doc/design/`・`doc/architecture/` にまたがり、**実装済みの確定仕様**、**未決定の検討書**、**破壊的変更を伴うセンシティブな設計案**、**古い計画アーカイブ** が同じ階層・同じ見た目で並んでいる。
- [docs/README.md](../../../README.md) に未登録の新規文書が増えており、テーマ（配布・更新・TOML設定・ウィンドウ等）単位で関連文書を横断しづらい。

### 1.2 基本方針（2 段階アプローチ）

物理ディレクトリの大幅な移動をいきなり行うと、`scripts/verify_spec_compliance.py`、`AGENTS.md`、既存仕様書内の相対リンクが一斉に切れるリスクがある。そのため、以下の **2 段階方式** を採る。

1. **段階 A（論理再分類・ハブ整備）**: 既存ファイルパスを原則維持したまま、各文書へのステータスバナー付与、[docs/README.md](../../../README.md) 刷新、およびテーマ別トピックハブによる整理を行う。
2. **段階 B（最小限の物理整理）**: 論理分類で明確に浮いた文書やアーカイブのみ、影響リンクと `verify:spec` 対象を一括更新しながら段階的に移動する。

---

## 2. 再分類の軸（性質区分 × テーマ別トピック）

### 2.1 性質・成熟度による 5 区分

| 区分                                          | 対象となる文書                                                                                                                                                         | 扱い・表示ルール                                                                                           |
| :-------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| 1. ユーザー向けガイド                         | `doc/user/` 配下（`installation.md`, `user-guide.md`, `troubleshooting.md`）                                                                                           | エンドユーザー視点の現行手順のみを記載し、内部検討は混ぜない                                               |
| 2. 現行実装の記録 / 暫定仕様                  | 現行の実装・設定・運用をまとめた文書（`app-updater.md`, `distribution-strategy.md`, `packaging-and-release.md`, `toml-configuration.md`, `build-configuration.md` 等） | 現行の記録（As-Is）や暫定方針として扱い、公式仕様や修正に合わせて随時更新する                              |
| 3. 通常検討書・ドラフト                       | 局所的・非破壊的な検討書（`windows-install-and-data-directory-study.md`, `license-display-study.md` 等）                                                               | 冒頭に「ステータス: 検討案（未決定）」を明記し、合意・実装後に区分 2 へ整理する                            |
| 4. 要慎重検討（一部に破壊的論調を含む検討案） | 破壊的変更・互換性判断・OS/ネイティブ境界刷新の論調を含む検討書（後述 3 章）                                                                                           | 通常の段階的改善と混同されないよう、別枠ハブ・注意バナーで切り分けて管理する                               |
| 5. アーカイブ・旧計画                         | `TODO.md`, `implementation_plan.artifact.md`, `pending-issues-and-roadmap.md` 等                                                                                       | 冒頭に現行ロードマップ（[implementation-roadmap.md](./implementation-roadmap.md)）への誘導バナーを付与する |

### 2.2 テーマ別トピックハブ・目次 (`index.md`) 整備

既存の仕様群（`doc/ssp-spec/`・`doc/nam-spec/` 配下のディレクトリ単位の `index.md`）の流儀に合わせ、各テーマや主要ディレクトリごとに **目次ファイル（`index.md`）** と横断ハブを設けて関連文書を束ねる。

- **目次の配置方針**:
  - 長大な仕様・検討書を分割しているディレクトリや、関連文書が多いトピックには `index.md` を置き、概要・ステータス（確定 / 検討中 / センシティブ）・配下ファイル一覧・関連リンクを記載する。
  - [docs/README.md](../../../README.md) からは各テーマ別トピックの `index.md`（またはハブセクション）へ 1 クリックで到達できるようにする。
- **トピック構成**:

- **トピック 1: 開発ロードマップ・進捗管理**: `implementation-roadmap.md`, `near-term-implementation-plan.md`, `deferred-implementation-plan.md`, `documentation-reclassification-plan.md`
- **トピック 2: 配布・更新・インストール・設定**: `app-updater.md`, `distribution-strategy.md`, `packaging-and-release.md`, `toml-configuration.md`, `windows-install-and-data-directory-study.md`
- **トピック 3: ウィンドウ・スナップ・Android オーバーレイ**: `window-design.md`, `window-snap.md`, `android-overlay-and-service-spec.md`, `android-unified-overlay.md`（センシティブ検討書は別枠リンクとして分離）
- **トピック 4: SHIORI・さくらスクリプト・サーフェス・VFS**: `shiori-integration.md`, `sakura-script-and-balloon-spec.md`, `surfaces-and-collision-spec.md`, `encoding-and-vfs-spec.md`, `plugin-and-shiori-fallback-spec.md`
- **トピック 5: UI・操作・メニュー・ライセンス**: `ui-and-menu-spec.md`, `ssp-menu-exact-spec.md`, `license-display-study.md`
- **トピック 6: アーキテクチャ・ビルド・品質検証**: `architecture.md`, `build-configuration.md`, `strict-code-verification-system.md`, `dpi-patch-spec.md`

---

## 3. センシティブ文書の分離ルール

以下の文書群は、**実装時に既存機能への破壊的変更、仕様切り捨て判断、または OS 固有の重大リスクを伴うため「センシティブ区分」として独立管理** する。

- **対象文書**:
  - キャッシュ統廃合: [cache-system-reassessment.md](../../proposals/sensitive/cache-system-reassessment.md)
  - ネイティブ/WASM 境界刷新: [native-architecture-study.md](../../proposals/sensitive/native-architecture-study.md), [ts-to-wasm-migration-plan.md](../../proposals/sensitive/ts-to-wasm-migration-plan.md)
  - 外部クレート化・ABI 分離: [external-crate-sharing-study.md](../../proposals/sensitive/external-crate-sharing-study.md)
  - SSP 拡張の取捨選択: [ssp-extension-triage.md](../../proposals/sensitive/ssp-extension-triage.md)
  - NAM 独自操作システム: [custom-operation-system-study.md](../../proposals/sensitive/custom-operation-system-study.md)
  - Android オーバーレイ全面刷新・復帰導線: [android-window-architecture.md](../../proposals/sensitive/android-window-architecture.md), [android-native-overlay-study.md](../../proposals/sensitive/android-native-overlay-study.md), [android-overlay-return-to-app-study.md](../../proposals/sensitive/android-overlay-return-to-app-study.md)
- **分離ルール**:
  1. [docs/README.md](../../../README.md) やトピックハブ上では **「要慎重検討（センシティブ・未確定）」セクションとして通常仕様と別枠に配置** する。
  2. 各ファイルの冒頭に共通の注意バナー（「要事前合意・破壊的変更リスクあり・実装着手前に PoC 必須」）を記載する。
  3. 物理移動を行う場合は `doc/sensitive/`（または `doc/design/sensitive/`）等の専用領域へ隔離し、通常仕様ディレクトリ（`doc/nam-spec/` 等）から分離する。

---

## 4. 具体的な作業ステップ

1. **Step 1: 全文書の棚卸しと 5 区分タグ付け** _(完了)_
   - `doc/` 配下の全 Markdown をリストアップし、上記 5 区分と主担当トピックを割り当てた。
2. **Step 2: ステータスバナーとアーカイブ誘導の統一** _(完了)_
   - 要慎重検討の論調を含む 9 文書への共通注意バナー、および旧計画アーカイブ 3 文書への現行ロードマップ誘導バナーを付与した。
3. **Step 3: テーマ別トピックハブ・`index.md` 目次の作成と `docs/README.md` 刷新** _(段階 A 完了)_
   - [topics/index.md](../../topics/index.md)、[developer/index.md](../index.md)、[design-ui/index.md](../design-ui/index.md) を作成し、[docs/README.md](../../../README.md) の入口刷新・リンク切れ修正を実施した。
4. **Step 4: 物理整理（段階 B — 完了）**
   - 要慎重検討文書 9 件を `doc/sensitive/` へ、旧計画・履歴・旧 Rust/WASM 移行シリーズ 20 件を `doc/archive/` へ物理移動し、全相対リンクを更新した。
5. **Step 5: 自動検証と完了確認** _(完了)_
   - `npm run verify:spec` を実行し、`Broken .md Links: 0`・`Corrupted Table Rows: 0`・`Unlisted Leaf Specs: 0` を確認する。
   - リポジトリ内 Markdown ルール（相対パスのみ使用、テーブル内 `<br>` 禁止、インライン HTML 禁止）への準拠を確認する。
