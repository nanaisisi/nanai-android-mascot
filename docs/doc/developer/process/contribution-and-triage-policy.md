# 貢献・トリアージ運用ポリシー (`contribution-and-triage-policy`)

[目次へ戻る](./index.md)

本ドキュメントは、Nanai Android Mascot (`nam`) における外部からの Issue・Pull Request・フィードバックの受け入れ基準、トリアージ運用、および外部 AI 生成 PR に関する品質ポリシーを定めます。セットアップ手順やコーディング規約は [CONTRIBUTING.md](../../../../CONTRIBUTING.md) を参照してください。

---

## 1. 運営体制と期待値（SLA 非保証・ベストエフォート方針）

- 本プロジェクトは個人メンテナー（`@nanaisisi`）を中心に、AI 協調開発を活用して運営しています。
- 外部からの Issue・PR・改善提案・権利表記フィードバックは歓迎しますが、**応答期限・修正・マージを保証する SLA は設けていません**（ベストエフォート対応）。
- 方向性・保守負荷・プラットフォーム制約により、提案や PR を見送る場合があります。大きな変更やアーキテクチャ変更は、実装前に Issue または Discussions で方針をすり合わせることを推奨します。

---

## 2. Pull Request の受け入れ基準

外部・内部を問わず、PR は原則として次の基準でレビュー・判断します。

1. **スコープの明確さ（1 PR = 1 関心事）**: 無関係な整形・リファクタリング・複数機能の抱き合わせを避け、レビュー可能な粒度に保ちます。
2. **仕様ファーストと既存標準の踏襲**: ウィンドウ制御・SSP 互換・Android オーバーレイ仕様の変更は、対応する仕様書（`docs/doc/ssp-spec/`・`docs/doc/nam-spec/`）と整合させます。
3. **検証通過**: 変更領域に対応する CI およびローカルチェック（特に `docs/` 変更時は `npm run verify:spec`、`scripts/compliance/` 変更時は `python -m unittest discover -s tests/spec`）が通過していること。
4. **Windows / Android 差異と実機未検証の明示**: プラットフォーム分岐を変更した場合、[windows-android-parity/index.md](../../compliance/ssp-platform/windows-android-parity/index.md) との整合を確認し、実機未検証箇所は隠さず PR 本文へ明記します。
5. **上流サブモジュールおよび権利の保護**: 上流サブモジュール（`docs/ukadoc-spec/`, `docs/ukadoc-ssp/`, `cpp/*`）を直接改変せず、第三者著作物（外部配布ゴースト等）を混入していないこと。

---

## 3. 外部 AI 生成 Issue / PR の品質ポリシー

AI ツール（GitHub Copilot・Antigravity・Claude Code 等）を用いた貢献自体は歓迎しますが、レビュー負荷の増大と品質低下を防ぐため、次の要件を満たすことを求めます。

1. **エージェント署名の必須**: [AGENTS.md](../../../../AGENTS.md) の規約に従い、AI が生成した Issue / PR には本文冒頭・末尾へ署名し、コミットには `Co-authored-by:` トレーラーを付与する。
2. **投稿者自身による確認・説明責任**: 投稿者自身が変更の意図・仕様根拠・動作確認結果を理解し、レビュー質問へ回答できる状態であること。
3. **未検証ドライブバイ PR の扱い**: テスト未実行・仕様未確認のまま大量ファイルを自動生成した PR や、根拠のない一括書き換え PR は、レビューせずクローズ対象とします。

---

## 4. Issue / Draft PR / Discussions の使い分けとトリアージ運用

### 4.1 Issue 化の境界（実装途中は非 Issue 原則）

Issue 一覧の肥大化と二重管理を防ぐため、状態に応じて管理先を分離します。

| 状態 | 管理先 | 運用方針 |
| :--- | :--- | :--- |
| 未着手のバグ・要望・外部報告・長期トラック | **GitHub Issue** | すぐ着手しない公開バックログおよび外部受付窓口に限定する |
| 今まさに実装中 / 1 セッションで完結する作業 | **非 Issue（ローカルブランチ / コミット / Draft PR）** | 作業着手時の新規 Issue 起票は不要。複数日にまたがる実装途中を可視化したい場合のみ **Draft PR** で差分ごと追跡する |
| 仕様判断前のアイデア・雑談・検討 (`Consider ...`) | **Discussions（またはローカルメモ）** | 実装方針が固まった段階で Issue 化、またはそのまま実装して PR にする |

- 既存 Issue に紐づく実装が完了した場合は、PR マージ連動（`Closes #N`）またはオーナー確認後にクローズします。

### 4.2 自動ラベリング（`.github/labeler.yml`）

PR 作成・更新時、`.github/workflows/labeler.yml` により変更パスに応じた既存ラベル（`documentation`, `rust`, `rust wasm`, `backcnd`, `typescript`, `frontend`, `css`, `html`, `kotlin`, `os android`, `os windows 11`, `dependencies`）が自動付与されます（フォーク PR の安全性確保のため、コードをチェックアウトせずメタデータのみで動作します）。

### 4.3 手動トリアージ時の優先判断基準

| 優先区分 | 対象例 | 対応方針 |
| :--- | :--- | :--- |
| **最優先** | セキュリティ脆弱性（`SECURITY.md` 経由）、著作権・ライセンス表記の明確な不備、データ損失・起動不能バグ | 速やかに状況確認・隔離・修正を優先 |
| **高** | Windows / Android の主要利用経路バグ、CI・`verify:spec` 破損、テスト付き小規模修正 PR | 通常のリリースサイクル内でレビュー・統合 |
| **通常** | UKADOC / SSP 仕様適合の段階拡充（`L2 -> L3`）、組み込み SAORI 拡充、Android 実機報告、ドキュメント改善 | ロードマップ・優先度文書に合わせて順次対応 |
| **対象外 / 保留** | ベースウェア責務外、OS 制約による非対応、本プロジェクト方針外の独自機能要望 | `wontfix` または `docs/spec/` 側で `➖ 対象外`＋除外理由を記録し判断根拠を残す |

---

## 5. 権利・ライセンス指摘への対応フロー

1. `.github/ISSUE_TEMPLATE/license_and_governance.yml` または通常 Issue で受け付ける。
2. 該当ファイル（[THIRD-PARTY-NOTICES.md](../../../../THIRD-PARTY-NOTICES.md)・[docs/credits-and-license.md](../../../credits-and-license.md)・`deny.toml`・該当ソースヘッダ等）と一次ライセンス文面を照合する。
3. 修正が必要な場合は `npm run generate:licenses` 等の再生成手順を含めて修正し、関連 Issue に対応内容を明記してクローズする。
