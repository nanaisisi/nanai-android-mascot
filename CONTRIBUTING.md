# 貢献ガイド - Nanai Android Mascot

このプロジェクトへの貢献をお考えいただき、ありがとうございます。Nanai Android Mascot は AI 主導開発を採用したプロジェクトですが、コミュニティからの貢献を歓迎します。

> **AI 関与について**: このドキュメントは GitHub Copilot / Antigravity の支援により作成・更新されました。キャラクター設定・仕様はオーナーユーザーと AI の協議により決定されています。

本プロジェクトに参加される方は、[行動規範](CODE_OF_CONDUCT.md) を遵守してください。セキュリティ上の脆弱性については公開 Issue ではなく、[セキュリティポリシー](SECURITY.md) に従ってご報告ください。

## 貢献の種類

### 著作権・ライセンス・権利表記および管理体制に関するご意見・ご指摘（特に歓迎）

- 本体・組み込み SHIORI エンジン・サードパーティ依存・伺か関連仕様書の著作権表示やライセンス遵守に関する確認・改善案など、投げていただけると楽しく読めるので歓迎します（確認・対応できるかはお約束できません）。
- [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) / [docs/credits-and-license.md](docs/credits-and-license.md) / アプリ内ライセンス表示の不備・改善点の指摘
- リポジトリ構成・ドキュメント整理・開発運用などの **管理体制** に関するご意見・ご提案（こちらも確認・対応できるかはお約束できませんが、楽しく拝読します）

### バグ報告

- 再現可能なバグの報告（OS、アプリバージョン、使用ゴースト等を明記）
- 期待される動作と実際の動作の説明

### 機能提案・ドキュメント改善・コード貢献

- 新機能のアイデアや既存機能の改善提案
- 仕様書（`docs/`）およびドキュメントの誤字脱字修正・明確化・翻訳
- バグ修正、新機能実装、テスト拡充、パフォーマンス改善

## 開発環境の準備

### 必要なツール

- [Rust](https://www.rust-lang.org/)（最新 stable。WASM 用ターゲット `wasm32-unknown-unknown`、Windows 32bit SHIORI DLL 対応時は `i686-pc-windows-msvc` を追加）
- [wasm-pack](https://rustwasm.github.io/wasm-pack/)
- [Node.js](https://nodejs.org/)（LTS 版）
- [Git](https://git-scm.org/)
- Android SDK / NDK（Android 版ビルド時のみ: [Android Studio](https://developer.android.com/studio)）

### プロジェクトのセットアップ

```bash
# リポジトリのクローン
git clone https://github.com/nanaisisi/nanai-android-mascot.git
cd nanai-android-mascot

# サブモジュールの初期化
git submodule update --init

# フロントエンド依存関係のインストール（初回のみ）
npm install

# 開発モードでの起動（WASM ビルド + Vite + Tauri）
cargo tauri dev
```

## AI 主導開発・仕様駆動での貢献方法

本プロジェクトは [AGENTS.md](AGENTS.md) に基づき、仕様書ファーストおよび人間と AI の協調による開発を行っています。

- **仕様書ファースト**: ウィンドウ位置制御・スナップ・ショートカット・SSP 互換動作・Android オーバーレイ仕様などを変更する場合は、実装前に `docs/doc/ssp-spec/` または `docs/doc/nam-spec/` 配下の該当仕様書を確認・更新してください。
- **人間の役割**: 方針決定、仕様・品質基準の確認、レビューおよび統合判断。
- **AI コーディングアシスタントの活用**: GitHub Copilot や Antigravity 等を用いた実装・テスト生成・ドキュメント更新を歓迎します。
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

# 仕様書（docs/）を更新した場合
npm run verify:spec
```

> **Windows 環境での注意**: 環境によっては `cargo test` バイナリの直接実行が DLL エントリポイント制約（`0xc0000139`）で失敗する場合があります。その場合は `cargo check --tests --manifest-path src-tauri/Cargo.toml` や `npm run test:rust` を利用してください。

### 3. コミットとプルリクエスト

- コミットメッセージは変更内容が分かるよう簡潔に記述してください（日本語可。例: `feat: 新機能の追加`, `fix: バグの修正`, `docs: ドキュメントの更新`）。AI エージェントが作成・協調したコミットには、末尾に `Co-authored-by:` トレーラーを付与してください。
- プルリクエストでは、変更の概要・テスト結果・関連 Issue を明記してください。AI エージェントが作成した Issue / PR（リリース用 PR を除く）には、本文の冒頭と末尾の両方にエージェント署名を付与してください（詳細は [AGENTS.md](AGENTS.md) を参照）。

## よくある質問

### Q: AI ツールを使用する必要がありますか？

A: 必須ではありません。人間のみによる通常のコード・ドキュメント貢献も歓迎します。

### Q: 日本語と英語のどちらを使用すべきですか？

A: 日本語を基本としますが、国際的な貢献者のために英語での Issue・PR・コメントも歓迎します。

### Q: どのような貢献が最も価値がありますか？

A: 再現手順付きのバグ報告、ライセンス・権利表記の確認、ドキュメント改善、テストの追加など、品質向上につながる貢献が特に助かります。

## 連絡先

- GitHub Issues: 技術的な質問、バグ報告
- Discussions: 一般的な議論、提案
- プロジェクトメンテナー: `@nanaisisi`

---

_このプロジェクトは AI 主導開発の実践例として、継続的に改善していきます。皆様の貢献をお待ちしています。_  
_最終更新: 2026 年 12 月 19 日_
