# コードの継続性とアップデート互換性方針 (Code Continuity & Upgrade Policy)

本文書では、Nanai Android Mascot の継続的なアップデート（`tauri-plugin-updater` による自動更新、ポータブル版・Scoop・Android 更新）および長期的な機能開発（Phase 3〜6）において、**既存ユーザーのデータ・設定・外部資産（ゴースト／バルーン）を壊さず、かつ開発チームが安全にコードベースを進化させ続けるための設計原則と運用ルール**を定義します。

関連する配布・設定・品質ゲートの詳細は以下を参照してください。

- 本体自動アップデーター: [app-updater.md](./app-updater.md)
- パッケージング・リリース: [packaging-and-release.md](./packaging-and-release.md)
- クレートバージョン管理: [crate-versioning.md](./crate-versioning.md)
- TOML 設定・永続化データ棲み分け: [toml-configuration.md](./toml-configuration.md)
- リンター・検証ゲート: [strict-code-verification-system.md](./strict-code-verification-system.md)
- 全体ロードマップ・後回し段階: [implementation-roadmap.md](../roadmap/implementation-roadmap.md), [deferred-implementation-plan.md](../roadmap/deferred-implementation-plan.md)

---

## 1. 基本原則

1. **ユーザーデータとアプリ本体の分離**: アプリ本体の更新・再インストールによって、ユーザーが導入したゴースト・バルーンや設定・履歴が失われない構造を維持する。
2. **加算的変更と後方互換（Additive-first）**: 設定スキーマ・保存データ・IPC 契約は原則として「新項目追加＋既定値フォールバック」で拡張し、既存キーや必須フィールドの破壊的削除・意味変更を避ける。
3. **仕様先行と段階的移行（Specification-First）**: 外部仕様（UKADOC / SSP）やアーキテクチャ境界に変更を加える場合は、先に `docs/` 配下の仕様書を更新し、検証ゲートを通過させたうえで実装する。
4. **構造負債の封じ込め**: 機能追加やリファクタリングのたびに静的解析・結合度ゲート（`lint:rust` / `biome` / `typecheck`）を通し、保守不能な密結合や循環依存を持ち越さない。

---

## 2. 永続化データ・設定の継続性

### 2.1 現在の永続化ストアと保護対象

アップデートを跨いで維持・引き継ぎが必要なデータは以下の通りです（詳細は [toml-configuration.md](./toml-configuration.md) を参照）。

| 永続化対象             | 保存形式・場所                              | 継続性上の役割・注意点                                                                    |
| :--------------------- | :------------------------------------------ | :---------------------------------------------------------------------------------------- |
| `config.initial.toml`  | TOML（アプリ同梱ベース設定）                | 全環境共通の既定値テンプレート。更新時はアプリ側で上書きされる前提                        |
| `config.local.toml`    | TOML（`UserDataRoot` または開発ルート）     | ユーザーごとの上書き設定・直近ゴースト履歴（`[state]`）。更新で上書きしない               |
| `data_root.txt`        | テキスト（`app_data_dir()` 直下）           | 別ドライブ等のカスタム `UserDataRoot` 参照先。移行・更新後も参照を維持する                |
| `schedules.json`       | JSON（`UserDataRoot` 配下）                 | カレンダー・スケジュール情報。スキーマ変更時は既存項目の欠損補完が必要                    |
| WebView `localStorage` | JSON（`nanai-android-mascot-settings` 等）  | UI 設定（ダークモード、`autoUpdateCheck` 等）。WebView プロファイル変更の影響を受けやすい |
| 導入アセット           | `UserDataRoot` 配下（ゴースト・バルーン等） | ユーザーが追加した外部コンテンツ。`mock_nanai` 等の同梱アセット更新と混在・消失させない   |

### 2.2 設定・データ変更時の互換ルール

- **キーの追加**: 新しい設定項目を追加する場合は `config.initial.toml`（またはフロントエンドのデフォルト定義）に安全な既定値を用意し、既存の `config.local.toml` に該当キーが無くても正常動作するようにする。
- **キーの廃止・リネーム**: 旧キーを即座に削除せず、読み込み時に旧キーから新キーへフォールバック読み替えする期間（または自動変換処理）を設ける。
- **防御的デシリアライズ**: 未知のフィールドは無視し、型不一致や一部破損があってもアプリ全体の起動不能（パニック）に陥らないよう既定値へフォールバックする。
- **データルート分離とポータブルモード**:
  - 通常版ではインストール先（実行バイナリ領域）と `UserDataRoot` を分離し、インストーラー更新によるデータ消失を防ぐ。
  - ポータブル版（`.portable` / `userData/` 同階層配置）および Scoop 配信時は、`persist` 対象ディレクトリと `data_root.txt` の解決順序がアップデートで壊れないことを維持する。

### 2.3 将来のマイグレーション導入指針

- 現在 `config.local.toml` と WebView `localStorage` に分散している設定の統合（[toml-configuration.md](./toml-configuration.md) の課題）や、データ構造の非互換変更を行う場合は、ファイルまたはルートオブジェクトに `schema_version` を導入する。
- マイグレーション実行時は、**変換前に旧ファイルをバックアップ（例: `.bak`）として退避**し、冪等性（複数回走っても壊れないこと）を保証する。

---

## 3. モジュール境界・IPC・バインディングの継続性

Nanai Android Mascot は **Frontend (TypeScript) / WASM (`crates/nam-wasm`) / Backend (Rust + Tauri)** の 3 層で構成されています（[architecture.md](../core/architecture.md) 参照）。

### 3.1 Tauri コマンド・型バインディングの同期

- Rust 側のコマンド（`src-tauri/src/commands/`、`src-tauri/src/invoke/mod.rs`）のシグネチャや DTO を変更した場合は、自動生成される `ui/bindings.ts` を必ず同時に更新する。
- 変更後は `npm run typecheck` および `npx @biomejs/biome check` を実行し、フロントエンド・バックエンド間の型不整合を残さない。

### 3.2 イベントペイロードとプラットフォーム差異の吸収

- `app-updater-progress` をはじめとする Tauri イベントのペイロードは、既存フィールドの削除や型変更を避け、オプショナルフィールドの追加で拡張する。
- デスクトップ専用機能や Android 未実装機能（例: [app_updater.rs](../../../../src-tauri/src/commands/update/app_updater.rs) の Android スタブや `src-tauri/src/commands/window/android.rs`）は、フロントエンドから同一インターフェースで呼び出してもクラッシュしない安全なスタブ／エラー契約を維持する。未実装・実機未検証の部分はコードコメントおよび仕様書で明示し、実装済み挙動と混同しない。

---

## 4. 外部互換性（UKADOC / SSP）とドキュメントの継続性

- **ゴースト資産の互換性維持**: ゴーストやバルーンはサードパーティ資産であるため、アップデートによって既存の `descript.txt`・`surfaces.txt`・さくらスクリプト・SHIORI 呼び出しが壊れるリグレッションを防ぐ。
- **仕様書の先行的更新**: ウィンドウ位置制御・スナップ・ショートカット・SSP 互換・Android オーバーレイ仕様を変更する場合は、実装前に `docs/doc/ssp-spec/` または `docs/doc/nam-spec/` 配下の該当仕様書を確認・更新し、`npm run verify:spec` で整合性を検証する。
- **センシティブ領域の分離管理**: 互換性や基本設計に大きく影響する変更（キャッシュ再編、TS/WASM/Rust 境界刷新、SSP 独自拡張の取捨選択、Android ネイティブオーバーレイ等）は、[deferred-implementation-plan.md](../roadmap/deferred-implementation-plan.md) の別枠トラックとして扱い、事前の合意・PoC・段階的ロールバック可能な設計なしに通常アップデートへ混入させない。

---

## 5. コード品質・依存関係・署名鍵の継続運用

### 5.1 構造品質ゲートと負債返済

| 対象                  | ツール / コマンド                                               | 継続性における役割                                                                         |
| :-------------------- | :-------------------------------------------------------------- | :----------------------------------------------------------------------------------------- |
| Rust ビルド・整形     | `cargo fmt --check`, `cargo check --tests`                      | コンパイル整合性とテストコードの腐敗防止（Windows 環境制約時は `AGENTS.md` 準拠）          |
| Rust 構造・結合度     | `npm run lint:rust`（`cargo-coupling` / `deslop-please`）       | Grade B+ 以上・Critical/High/Cycle 0 の維持。`.deslop-please.allow` への安易な逃がしを禁止 |
| TS / CSS / 生成コード | `npm run typecheck`, `npx @biomejs/biome check`                 | 型安全性・整形・import 順の一貫性維持                                                      |
| 仕様・準拠テスト      | `npm run verify:spec`, `npm test`, `npm run verify:conformance` | 仕様と実装の乖離防止、ゴースト互換の回帰検知                                               |

長期的なコード継続性の阻害要因として、以下を計画的に解消する（Phase 3: [deferred-implementation-plan.md](../roadmap/deferred-implementation-plan.md)）。

1. `Cargo.toml` の `[patch.crates-io]`（`dpi` クレートパッチ `#251`、[dpi-patch-spec.md](../specs/dpi-patch-spec.md)）の撤去（完了：`.cargo/config.toml` の Cranelift / LLVM 混在解消により公式 `dpi 0.1.2` へ復帰）。
2. `ui/ts/` 配下の循環依存（`module-cycle` 2 件）および不要な `field-leak`（9 件）を解消し、`.deslop-please.allow` を 9 件（`DockManager` 公開 getter 契約 2 件、バレル／ファサード `shallow-module` 6 件、外部サブモジュール `wide-directory` 1 件）の上限ベースラインとして維持。
3. デッドコード警告（`shiori/cpp.rs` 等）の整理。

### 5.2 アップデーター署名鍵の継続性

- `tauri-plugin-updater` は Minisign 形式の公開鍵（`tauri.conf.json` の `plugins.updater.pubkey` / `TAURI_UPDATER_PUBKEY`）と秘密鍵（`TAURI_SIGNING_PRIVATE_KEY`）のペアで更新パッケージを検証する（[app-updater.md](./app-updater.md)）。
- **公開鍵を途中で変更すると、旧バージョンのアプリが新バージョンの更新署名を検証できず自動更新が失敗する**。鍵ペアはリポジトリ横断で厳重に保管し、万一ローテーションする場合は、旧鍵で署名した移行用中間リリースを経由するなどの移行手順を事前に設計する。
- リリース時は `tauri.conf.json`・`package.json`・`src-tauri/Cargo.toml` 間のバージョン整合性、および `release.yml` による `.sig` / `latest.json` 生成を必ず確認する（[packaging-and-release.md](./packaging-and-release.md)）。

---

## 6. アップデートリリース前 チェックリスト

### コード・仕様整合性

- [ ] 仕様変更がある場合、`docs/doc/` の該当仕様書を更新し `npm run verify:spec` が通過している
- [ ] `cargo fmt --check --manifest-path src-tauri/Cargo.toml` および `cargo check --tests --manifest-path src-tauri/Cargo.toml` が通過している
- [ ] `npm run lint:rust` で新規の結合度違反・許容リスト追加が発生していない
- [ ] `npm run typecheck`・`npx @biomejs/biome check`・`npm test` が通過している
- [ ] `.github/workflows/` を変更した場合、`actionlint` が通過している

### データ・更新互換性

- [ ] 新規設定キーや保存項目に対し、既存ユーザー環境で既定値フォールバックが機能する
- [ ] `UserDataRoot` / ポータブルモード（`.portable` / `userData/`）の上書き更新でユーザー設定・ゴースト資産が消失しない
- [ ] サードパーティライセンス表示（`THIRD-PARTY-NOTICES.md` 等）を `npm run generate:licenses` で最新化している
- [ ] バージョン番号・`TAURI_UPDATER_PUBKEY` / `TAURI_SIGNING_PRIVATE_KEY`・`latest.json` の整合性が確認されている
