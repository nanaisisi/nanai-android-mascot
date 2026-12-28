# リリースノート書式・運用仕様 (Release Notes Format & Operations)

本文書では、Nanai Android Mascot の GitHub Releases におけるリリースノート書式、自動生成スクリプトの仕様、および手動ハイライトの運用手順を定めます。CI ビルド・配布フロー全体は [packaging-and-release.md](./packaging-and-release.md)、自動アップデーターのマニフェスト仕様は [app-updater.md](./app-updater.md) を参照してください。

## 1. 設計方針

本プロジェクトは AI 駆動開発（GitHub Copilot / Antigravity 等の支援）を前提としており、通常の開発コミットには `Add ...` や `Fix` などの簡潔な手動コミットメッセージが多く含まれます。そのため、リリースノートは以下のハイブリッド方針を採用しています。

- **AI 生成リリースノートの方向性を踏襲**: `v0.1.0` / `v0.2.0` で採用してきた「人間・ユーザー向けの日本語概要 ＋ 機能領域別の構造化サマリー ＋ 既知の制限・未検証事項 ＋ AI 関与の明記」という構成を標準とします。
- **コミット分類を主役にしない**: 手動コミットメッセージを機械分類して前面に並べるのではなく、ユーザー向けの配布物案内・注意書きを前半に配置し、コミット履歴は折りたたみ（GitHub Release 本文の ``<details>``）に退避します。
- **AI によるハイライト生成と自動集計の分離**: 変更点の要約は AI が差分・PR・仕様書から `RELEASE_HIGHLIGHTS.md` として生成・差し込みし、チェックサムや監査（Audit）などの機械的・定量的な情報は CI スクリプトで確実に生成します。
- **二重出力の防止**: [release.yml](../../../../.github/workflows/release.yml) では `generate_release_notes: false` を設定し、[generate-release-notes.mjs](../../../../scripts/generate-release-notes.mjs) が生成する単一の出力へ一本化します。

---

## 2. 関連ファイル一覧

| 役割 | ファイル | 備考 |
| :--- | :--- | :--- |
| 生成スクリプト | [generate-release-notes.mjs](../../../../scripts/generate-release-notes.mjs) | Release 本文と `latest.json` 用 `notes` を生成 |
| リリースワークフロー | [release.yml](../../../../.github/workflows/release.yml) | タグ push 時に `npm audit` / `cargo audit` / `cargo deny` 実行後に呼び出し |
| 単体テスト | [generate-release-notes.test.ts](../../../../tests/scripts/generate-release-notes.test.ts) | 書式・分類・SHA-256・Audit JSON パース・前回タグからのコミット数集計の検証 |
| PR ラベル分類設定 | [release.yml (.github)](../../../../.github/release.yml) | GitHub 標準リリースノート参照用のラベル定義 |
| バージョン間コミット数集計 | [version-commit-history.md](./version-commit-history.md) | 初回〜各タグおよび `HEAD` までのバージョン間コミット数スナップショット |

---

## 3. 全体構造と各部詳細

[generate-release-notes.mjs](../../../../scripts/generate-release-notes.mjs) の `buildReleaseNotesMarkdown` は、以下の順序でセクションを出力します。

| 順序 | セクション | 出力条件 | 内容と役割 |
| :--- | :--- | :--- | :--- |
| 1 | タイトル・リード文 (`## Release <tag>`) | 常時 | 対象タグと製品概要（1〜2文） |
| 2 | 注意喚起 Callout | `isPrerelease` または `v0.` 系 | 開発版・未署名（SmartScreen 等）・フィードバック募集（`> [!WARNING]` / `> [!IMPORTANT]`） |
| 3 | 比較リンク (`Full Changelog`) | `previousTag` あり | GitHub のタグ間比較 URL |
| 4 | 主な変更点 (`### 主な変更点 (Highlights)`) | `--highlights-file` あり | AI 生成の日本語要約（機能領域別の解説） |
| 5 | 既知の制限 (`### 既知の制限・注意点`) | `isPrerelease` または `v0.` 系 | Windows 未署名、Android R8/実機 QA、仕様互換性の参照先 |
| 6 | 配布物とチェックサム (`### 配布物とチェックサム`) | 常時 | 用途分類（`Type`）・ファイル名・サイズ・SHA-256 一覧 |
| 7 | 変更履歴 (`### 変更履歴 (Commit Log)`) | 常時 | 前回リリースからのコミット数サマリー（全件・マージ除く・マージ）＋ `--no-merges` で取得したコミット一覧（既定は折りたたみ） |
| 8 | 品質・監査情報 (`### Release Audit`) | 常時 | 仕様準拠・依存脆弱性・アーキテクチャ結合度・権利表記・署名状態 |
| 9 | AI 関与注記 | 常時 | 自動生成スクリプトおよび AI 支援による構成である旨のフッター注記 |

### 3.1 配布物テーブルの分類ルール (`classifyArtifact`)

ユーザーがダウンロード対象を判別しやすいよう、ファイル名から `Type` 列を自動判定し、以下の優先順でソートします。

1. `Windows (NSIS Installer)` — `*-setup.exe` / 単体 `.exe`
2. `Windows (MSI Installer)` — `*.msi`
3. `Windows (Portable ZIP)` — `*-portable.zip` / `*.zip`
4. `Windows (PowerShell)` — `*.ps1` (`install.ps1`)
5. `Android (APK)` — `*.apk`
6. `Android (AAB)` — `*.aab`
7. `Updater / Signature` — `latest.json`, `*.sig`, `*.idsig`
8. `Other` — 上記以外

### 3.2 コミット履歴・コミット数の扱い

- **前回リリースからのコミット数**: `collectReleaseCommitStats` が `git rev-list --count`（全件および `--no-merges`）により、前回タグ（`previousTag`）から対象タグ（未タグ時は `HEAD`）までのコミット数（全件・マージ除く・マージ）を自動集計し、`### 変更履歴 (Commit Log)` 先頭へ 1 行サマリーとして出力します。全バージョンを通じた推移はリポジトリ内の [version-commit-history.md](./version-commit-history.md) で管理します。
- **コミット一覧**: `git log --no-merges` によりマージコミットを除外します。
- 既定（`groupCommitsByCategory: false`）では、コミット履歴を折りたたみリストとして出力します。
- `categorizeCommit` 関数は Conventional Commits（`feat:`, `fix:` 等）に加えて動詞始まり・ドメインキーワードも判定可能ですが、リリースノート本文では `groupCommitsByCategory: true` を明示指定しない限りカテゴリ見出しを展開しません。

### 3.3 Release Audit セクション

- **Spec Compliance**: `docs/spec/SUMMARY.md` の `**合計**` 行から実装数・対象合計・実装率（`%`）・一部対応・未実装・未確認・対象外・全体合計を抽出します（旧 6 列形式にも後方互換で対応）。
- **Dependency Audit**: CI 上で取得した `npm-audit.json`（`npm audit --package-lock-only --json`）、`cargo-audit.json`（`cargo audit --json`）、および `cargo-deny.json`（`cargo deny --format json check advisories bans licenses sources` の標準エラー出力 NDJSON）を解析し、脆弱性件数・警告数（`unmaintained` / `unsound` / `yanked` / `notice` 等）・`cargo-deny` の各チェック結果（エラー・警告詳細・重複クレート集約・設定ヒント集約）を表示します。監査結果がすべて未取得の場合はフォールバック案内を 1 行表示します。
- **Architecture / Coupling**: `npm run lint:rust`（`cargo-coupling` / `deslop-please`）による検証案内を表示します。
- **Third-Party Notices**: [THIRD-PARTY-NOTICES.md](../../../../THIRD-PARTY-NOTICES.md) の同梱有無を確認します。
- **Updater & Signing**: `latest.json` の生成有無を表示します。

---

## 4. AI によるハイライト作成ガイドライン (`RELEASE_HIGHLIGHTS.md`)

手動コミットメッセージだけではユーザーにとっての変更点が読み取りにくいため、マイナー／メジャーリリース時（または大きな変更を含むパッチ時）は AI により `RELEASE_HIGHLIGHTS.md` を作成します。

### 4.1 文章の比重・ボリューム配分と文体

リリースノート全体が「機械的なチェックサムやコミット一覧に埋もれない」よう、以下の比重とトーンを基準とします。

| リリース種別 | 前半（文章パート: 概要・変更点・制限） | 後半（参照パート: 配布物・履歴・監査） | 記述密度の目安 |
| :--- | :--- | :--- | :--- |
| マイナー / メジャー (`v0.2.0`, `v0.3.0` 等) | 約 60〜70% | 約 30〜40% | 機能領域ごとに見出しを分け、背景・ユーザー影響・未検証事項を丁寧に解説 |
| パッチ (`v0.2.1`, `v0.2.2` 等) | 約 20〜30% | 約 70〜80% | 修正点の簡潔な要約（数行）＋ 配布物・チェックサム・監査を簡潔に提示 |

- **前半（ユーザー向け文章パート）のトーン**: 丁寧な日本語（`です・ます` 調）で、内部モジュール名や設定ファイル名を出す場合も「ユーザーから見て何ができるようになるか／何に注意すべきか」を添えて説明します。
- **後半（開発者向け参照パート）のトーン**: `Commit Log` は折りたたみで本文量を圧迫しないようにし、`Release Audit` と `Artifacts` は簡潔なラベルと数値で視認性を優先します。

### 4.2 情報ソースと要約ルール

- **コミットメッセージだけに頼らない**: `git diff --stat <prevTag>..HEAD`、主要ファイルの差分、マージ済み PR、および更新された `docs/` を確認して変更内容を把握します。
- **機能領域別に構造化する**: `v0.2.0` の構成を踏襲し、「機能追加」「UI / UX 改善」「SHIORI / SSP 互換性」「ビルド・配布・CI」「開発基盤・ドキュメント」などの機能領域見出し（`#### ...`）でグループ化します。
- **未検証・未実装を明確に区別する**: 実機 QA 未実施の項目や既知の制限は、動作保証済みの機能と混ぜず、事実ベースで記載します。
- **書式制約**: `### 主な変更点 (Highlights)` 見出しはスクリプト側が付与するため `RELEASE_HIGHLIGHTS.md` には書かず、`####` 以下の見出しと箇条書きで構成します。また、リポジトリ内の Markdown ルールに合わせてインライン HTML タグやテーブル内改行は使用しません。

### 4.3 `RELEASE_HIGHLIGHTS.md` テンプレート例

```markdown
#### 新機能・SSP 互換性
- **機能名（関連 PR / モジュール）**: ユーザー視点での変更概要

#### UI・操作性の改善
- **改善項目**: 具体的な修正・改善内容

#### ビルド・配布・開発基盤
- **構成変更**: 配布物・ヘルパー・依存・CI に関する変更
```

---

## 5. リリース運用手順

### 5.1 パッチリリース（ハイライト不要の場合）

1. バージョンを更新し、タグ（例: `v0.2.3`）を push します。
2. [release.yml](../../../../.github/workflows/release.yml) が自動実行され、ドラフト状態の GitHub Release が作成されます。
3. ドラフト内容（Artifacts・Audit）を確認して公開します。

### 5.2 AI 要約付きリリース（マイナー / メジャー等）

1. AI に前回タグからの差分（`git log --stat <prevTag>..HEAD` 等）を調査させ、第 4 節のガイドラインに沿ってリポジトリルートへ `RELEASE_HIGHLIGHTS.md` を作成し、あわせて [version-commit-history.md](./version-commit-history.md) を更新します。
2. コミットしてタグを push すると、CI が `--highlights-file RELEASE_HIGHLIGHTS.md` を自動読み込みしてリリースノートへ組み込みます。
3. ドラフト内容を確認・公開した後、次期開発に向けて `RELEASE_HIGHLIGHTS.md` を削除（またはリセット）します。

### 5.3 ローカルでのプレビュー確認

```bash
node scripts/generate-release-notes.mjs --tag v0.2.3 --prev-tag v0.2.2 --out release_notes_preview.md
```

生成スクリプトの単体テストおよびフォーマット確認は以下のコマンドで行います。

```bash
npx vitest run tests/scripts/generate-release-notes.test.ts
npx @biomejs/biome check scripts/generate-release-notes.mjs tests/scripts/generate-release-notes.test.ts
```
