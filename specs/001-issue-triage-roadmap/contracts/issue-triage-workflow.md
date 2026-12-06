# Contract: GitHub Issue Triage & Lifecycle Workflow

**Feature**: `001-issue-triage-roadmap` | **Date**: 2026-12-06 | **Spec**: [spec.md](../spec.md)

## 1. Triage Buckets & Operational Rules

### Bucket 1: 実行済み（検証・クローズ候補） — 7 件

対象: `#248`, `#285`, `#296`, `#321`, `#322`, `#325`, `#326`

- **クローズ前条件**:
  1. [quickstart.md](../quickstart.md) の該当確認項目を実施し、期待動作を満たすことを確認する。
  2. クローズコメントには「確認した動作」「関連コミット（またはバージョン）」を記録する。
  3. Android 実機検証が必要な `#321` は、**Android リリースビルド実機での動作確認が完了するまでクローズしてはならない**（デスクトップ検証のみでクローズ禁止）。
- **差分発見時のルール**:
  - 主要機能は動作するが軽微な残課題が見つかった場合は、元の大きな Issue を曖昧に開き続けず、再現条件と対象を絞った具体的な差分 Issue へ切り出すか、元 Issue のコメントへ残課題を明記して `planned` へ戻す。

### Bucket 2: 実行予定 — 9 件

対象:
- Wave 1: `#315`, `#327`, `#328`, `#317`, `#316`
- Wave 2: `#311`
- Wave 3: `#295`, `#319`, `#324`

- **着手前ゲート**:
  1. Constitution Principle I に従い、該当仕様書（`docs/doc/ssp-spec/` または `docs/doc/nam-spec/`）を更新する。
  2. `npm run verify:spec` を通過させる。
  3. 実装・自動テスト追加後、Windows 品質ゲート（`cargo check --tests`, `cargo fmt --check`, `npm run lint:rust`, `npx @biomejs/biome check`, `npm run typecheck`, `npm test`）をすべて通過させてから `done_candidate` へ移す。

### Bucket 3: 長期待機 — 11 件

対象:
- 観察処分: `#244`
- 署名基盤: `#305`（親）, `#306`
- 配布基盤: `#300`（親）, `#302`, `#299`, `#301`, `#304`
- ベストエフォート（「動けばよい」方針）: `#308`, `#284`
- 継続互換エピック: `#250`

- **待機・昇格ルール**:
  - 通常の実装計画（Wave 1〜3）には含めない。
  - `#244`, `#308`, `#284`, `#250` で具体的な実害・再現ケースが報告された場合は、本体を直接作業タスクにせず、**最小再現条件付きの子 Issue** を起票して `planned` へ編入する。
  - 親 Issue（`#300`, `#305`）は、紐づく子チャネル（`#299`/`#301`/`#302`/`#304` および `#306`）が完了または明示的に対象外確定するまでクローズしない。

## 2. Re-Triage Cadence

- リリース（マイナー/パッチ版）ごと、または Wave 完了ごとに OPEN Issue 一覧を再照合し、状態遷移（`planned` → `done_candidate` → `closed`、および再開トリガー充足による `long_term_wait` → `planned`）を同期する。
