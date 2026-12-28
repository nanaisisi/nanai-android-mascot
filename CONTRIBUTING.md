# 貢献ガイド - Nanai Android Mascot

このプロジェクトへの貢献をお考えいただき、ありがとうございます。Nanai Android Mascot は AI 主導開発を採用したプロジェクトですが、人間のみ・AI 協調を問わずコミュニティからの貢献を歓迎します。

> **AI 関与について**: このドキュメントは GitHub Copilot / Antigravity の支援により作成・更新されました。キャラクター設定・仕様はオーナーユーザーと AI の協議により決定されています。

本プロジェクトに参加される方は、[行動規範](CODE_OF_CONDUCT.md) を遵守してください。セキュリティ上の脆弱性については公開 Issue ではなく、[セキュリティポリシー](SECURITY.md) に従ってご報告ください。トリアージ方針・PR 受け入れ基準・外部 AI 生成 PR ポリシーの詳細は [貢献・トリアージ運用ポリシー](docs/doc/developer/process/contribution-and-triage-policy.md) を参照してください。

## 貢献の種類

### 著作権・ライセンス・権利表記および管理体制に関するご意見・ご指摘（特に歓迎）

- 本体・組み込み SHIORI エンジン・サードパーティ依存・伺か関連仕様書の著作権表示やライセンス遵守に関する確認・改善案など、投げていただけると楽しく読めるので歓迎します（確認・対応できるかはお約束できません）。
- [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) / [docs/credits-and-license.md](docs/credits-and-license.md) / アプリ内ライセンス表示の不備・改善点の指摘
- リポジトリ構成・ドキュメント整理・開発運用などの **管理体制** に関するご意見・ご提案（こちらも確認・対応できるかはお約束できませんが、楽しく拝読します）

### 最初に手をつけやすい貢献メニュー（Good First Contributions）

すべての開発ツールを揃えなくても参加できる領域を用意しています。

| 貢献メニュー | 必要なツール | 参照先 |
| :--- | :--- | :--- |
| 仕様適合の個別検証（`L2` 自動検出 → `L3` 適合確認済への昇格） | Git + Python 3（テスト追加時は Node.js / Rust） | [docs/spec/SUMMARY.md](docs/spec/SUMMARY.md) / [strict-code-verification-system.md](docs/doc/developer/release-and-ops/strict-code-verification-system.md) |
| 仕様対応除外（`➖ 対象外`）の棚卸し・ドキュメント誤字修正・翻訳 | Git + Python 3 | [docs/spec/DIRECTORY_SUMMARY.md](docs/spec/DIRECTORY_SUMMARY.md) |
| Android 実機動作確認レポート（オーバーレイ・通知・省電力挙動） | Android 実機のみ（ビルド環境不要） | [windows-android-parity/index.md](docs/doc/compliance/ssp-platform/windows-android-parity/index.md) |
| 組み込み SAORI (`internal_*`) 実装・テスト拡充 | Rust | `crates/nam-engine/src/saori/` |
| ライセンス・権利表記・管理体制の確認と改善提案 | GitHub Issue のみ | [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) / [docs/credits-and-license.md](docs/credits-and-license.md) |

### バグ報告・機能提案・コード貢献

- 再現可能なバグの報告（OS、アプリバージョン、使用ゴースト名等を明記）
- 仕様書（`docs/`）の改善・翻訳、バグ修正、新機能実装、テスト拡充、パフォーマンス改善

## 権利保護・サブモジュール編集境界（重要）

### 1. 第三者著作物の無断転載・添付の禁止

- 外部で配布されているゴースト・シェル・バルーン・辞書・画像・音声ファイル一式を **Issue・PR・テストデータとして添付・コミットしないでください**。
- バグ再現には、ゴースト名・バージョン・手順の記載、または付属モック（`assets/ghost/mock_nanai`）および自作の最小再現構成を使用してください。

### 2. 上流サブモジュールの編集境界

本リポジトリには外部上流リポジトリを参照する Git サブモジュールが含まれています。上流管理下のディレクトリは本リポジトリへの PR で直接改変せず、仕様監査・差異記録は本リポジトリ側の `docs/spec/`・`docs/doc/` に行ってください。

| パス | 位置づけ | 本リポジトリ PR での扱い |
| :--- | :--- | :--- |
| `docs/ukadoc-spec/`, `docs/ukadoc-ssp/` | 公式 UKADOC / SSP 仕様書（上流サブモジュール） | 直接編集不可（参照専用。監査結果は `docs/spec/` へ記録） |
| `cpp/yaya-shiori/`, `cpp/satoriya-shiori/`, `cpp/kawari/` | 外部 SHIORI エンジン（上流サブモジュール） | 直接編集不可（原則として上流へ貢献） |
| `docs/spec/`, `docs/doc/`, `crates/`, `src-tauri/`, `ui/`, `tests/` | 本リポジトリ本体 | PR による変更対象 |

## 開発環境の準備（目的別最小セットアップ）

すべてをインストールする必要はありません。貢献内容に応じて最小構成を選んでください。

### A. ドキュメント・仕様監査のみ（最小構成）

- 必要ツール: [Git](https://git-scm.com/), [Python 3](https://www.python.org/)（3.12+ 推奨）, [Node.js](https://nodejs.org/)（`npm run verify:spec` 実行用。`npm install` 不要）

```bash
git clone https://github.com/nanaisisi/nanai-android-mascot.git
cd nanai-android-mascot
git submodule update --init docs/ukadoc-spec docs/ukadoc-ssp

# 仕様適合・リンク・公式 Web URL（完全オフライン検証）および単体テスト
npm run verify:spec
python -m unittest discover -s tests/spec -v
```

### B. フロントエンド・WASM・UI テストのみ

- 必要ツール: Git, Node.js (LTS), [Rust](https://www.rust-lang.org/)（`wasm32-unknown-unknown` ターゲット）, [wasm-pack](https://rustwasm.github.io/wasm-pack/)

```bash
npm install
npm run typecheck
npm test
npx @biomejs/biome check
```

### C. Windows / Android 本体フル開発

- 追加ツール:
  - Windows 32bit SHIORI DLL 対応時: Rust ターゲット `i686-pc-windows-msvc`
  - Android ビルド時のみ: Android SDK / NDK（[Android Studio](https://developer.android.com/studio)）および Rust ターゲット `aarch64-linux-android`
- 任意（ローカルビルド高速化）: `sccache` や高速リンカー（`mold` / `lld`）を使う場合は [`.cargo/config.local.example.toml`](.cargo/config.local.example.toml) を `.cargo/config.local.toml`（Git 管理外）へコピーして調整できます。Android ビルド時はラッパー干渉を避けるため `npm run android:build` の利用を推奨します。

```bash
git submodule update --init
npm install
cargo tauri dev
```

## AI 主導開発・仕様駆動での貢献方法

本プロジェクトは [AGENTS.md](AGENTS.md) に基づき、仕様書ファーストおよび人間と AI の協調による開発を行っています。

- **仕様書ファースト**: ウィンドウ位置制御・スナップ・ショートカット・SSP 互換動作・Android オーバーレイ仕様などを変更する場合は、実装前に `docs/doc/ssp-spec/` または `docs/doc/nam-spec/` 配下の該当仕様書を確認・更新してください。
- **Windows / Android 差異の明記**: プラットフォーム固有の分岐（`#[cfg(target_os = ...)]` 等）を追加・変更した場合は、[windows-android-parity/index.md](docs/doc/compliance/ssp-platform/windows-android-parity/index.md) を確認・更新し、実機未検証の部分は明確に区別してください。
- **人間の役割**: 方針決定、仕様・品質基準の確認、動作確認、レビューおよび統合判断。
- **AI コーディングアシスタントの活用**: GitHub Copilot や Antigravity 等を用いた実装・テスト生成・ドキュメント更新を歓迎します。ただし、投稿者自身が差分・仕様整合・動作確認に責任を持てる範囲で提出してください（詳細は [貢献・トリアージ運用ポリシー](docs/doc/developer/process/contribution-and-triage-policy.md) を参照）。
- **AI 生成操作の署名**: AI エージェントが Issue・Pull Request・コメント・レビュー・Discussions・Release Notes・Git コミット等を作成・投稿する場合は、[AGENTS.md](AGENTS.md) の「Agent Attribution for Git & GitHub Operations」に従い、リリース用 PR を除く Issue / PR には本文の冒頭と末尾の両方に、コメント・レビュー・Discussions・Release Notes・リリース用 PR には本文末尾にエージェント署名を付与し、Git コミットには `Co-authored-by:` トレーラーを付与してください（タイトルへの `[AI]` プレフィックス付与は不要です）。

## コーディング規約

### Rust

- フォーマット: `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- Lint / 構造チェック: `cargo clippy` および `npm run lint:rust`（`deslop-please` / `cargo-coupling`）
- 命名規則: 関数・モジュールは `snake_case`、構造体・列挙型は `PascalCase`、定数は `UPPER_SNAKE_CASE`
- 公開 API には doc コメント（`///`）を記述し、複雑な処理には「なぜそうするか」のコメントを添えてください（日本語可）。

### TypeScript / フロントエンド

- フロントエンドは TypeScript（`ui/ts/`）および HTML / CSS で構成されています。
- フォーマット・Lint: `npx @biomejs/biome check`
- 型チェック: `npm run typecheck`
- 命名規則: 変数・関数は `camelCase`、クラス・型は `PascalCase`、定数は `UPPER_SNAKE_CASE`

### ドキュメント（Markdown）

- リポジトリ内の Markdown ファイルでは**リポジトリ内相対パスのみ**を使用してください（絶対パスや `file://` スキームは禁止）。
- Markdown の表セル内での `<br>` タグおよび装飾用のインライン HTML タグは使用しないでください。
- `docs/spec/` 内の公式 UKADOC リンクは `https://ukatech.shillest.net/ukadoc-{spec,ssp}/*.html` 形式を使用し、`npm run verify:spec` でオフライン検証を通過させてください。

## プルリクエスト手順

### 1. ブランチの作成

```bash
git checkout -b feature/機能名
# または
git checkout -b fix/問題の説明
git checkout -b docs/更新内容
```

### 2. 実装と検証

変更内容に応じて、以下のコマンドで検証を行ってください。

```bash
# TypeScript 型チェック・単体テスト・Biome チェック
npm run typecheck
npm test
npx @biomejs/biome check

# Rust フォーマット・テストコンパイル・構造リンター
cargo fmt --check --manifest-path src-tauri/Cargo.toml
cargo check --tests --manifest-path src-tauri/Cargo.toml
npm run test:rust
npm run lint:rust

# 仕様書（docs/）または scripts/compliance/ を更新した場合
npm run verify:spec
python -m unittest discover -s tests/spec -v
```

> **Windows 環境での注意**: 環境によっては `cargo test` バイナリの直接実行が DLL エントリポイント制約（`0xc0000139`）で失敗する場合があります。その場合は `cargo check --tests --manifest-path src-tauri/Cargo.toml` や `npm run test:rust` を利用してください。

### 3. コミットとプルリクエスト

- 1 PR = 1 関心事を心がけ、変更の概要・検証結果・Windows/Android 影響・関連 Issue を PR テンプレートに沿って記載してください。
- コミットメッセージは変更内容が分かるよう簡潔に記述してください（日本語可。例: `feat: 新機能の追加`, `fix: バグの修正`, `docs: ドキュメントの更新`）。AI エージェントが作成・協調したコミットには、末尾に `Co-authored-by:` トレーラーを付与してください。

## よくある質問

### Q: AI ツールを使用する必要がありますか？

A: 必須ではありません。人間のみによる通常のコード・ドキュメント貢献も歓迎します。

### Q: 日本語と英語のどちらを使用すべきですか？

A: 日本語を基本としますが、国際的な貢献者のために英語での Issue・PR・コメントも歓迎します。

### Q: Android 実機を持っていなくても貢献できますか？

A: はい。ドキュメント・仕様適合確認・Windows デスクトップ機能・共通 Rust/WASM コア・UI テストなど、Android 実機なしで取り組める領域が多数あります。Android に影響する変更は PR 上で「Android 実機未検証」と明記していただければ問題ありません。

## 連絡先

- GitHub Issues: 技術的な質問、バグ報告、仕様・ライセンスフィードバック
- Discussions: 一般的な議論、提案
- プロジェクトメンテナー: `@nanaisisi`

---

_このプロジェクトは AI 主導開発の実践例として、継続的に改善していきます。皆様の貢献をお待ちしています。_  
_最終更新: 2026 年 12 月 28 日_
