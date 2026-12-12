# クレートのバージョン管理方針 (Crate Versioning Policy)

本文書では、Nanai Android Mascot リポジトリ内に存在する Rust クレート群（Cargo ワークスペースメンバーおよびワークスペース外クレート）のバージョン管理方針、クレート独立 SemVer による積極的なバンプ基準、アプリ配布バージョンとの連携、外部依存クレートの更新サイクル、および運用手順を定義します。

関連するビルド・配布・継続性の詳細は以下を参照してください。

- ビルド設定リファレンス: [build-configuration.md](./build-configuration.md)
- パッケージング・リリース方針: [packaging-and-release.md](./packaging-and-release.md)
- アプリ本体自動アップデーター: [app-updater.md](./app-updater.md)
- コードの継続性とアップデート互換性方針: [code-continuity-and-upgrade-policy.md](./code-continuity-and-upgrade-policy.md)

---

## 1. リポジトリ内のクレート構成と管理単位

本リポジトリには、ルート [Cargo.toml](../../../../Cargo.toml) で管理される **7 つのワークスペースメンバー** と、親ワークスペースから意図的に分離された **1 つの独立クレート** が存在します。

| クレート名 | マニフェスト | ワークスペース | 役割 | バージョン管理単位 |
| :-- | :-- | :-- | :-- | :-- |
| `nanai-android-mascot` | [src-tauri/Cargo.toml](../../../../src-tauri/Cargo.toml) | メンバー | Tauri デスクトップ / Android アプリ本体（バイナリ・ライブラリ） | アプリ配布バージョン（Git タグ `vX.Y.Z` 連動） |
| `nam-engine` | [crates/nam-engine/Cargo.toml](../../../../crates/nam-engine/Cargo.toml) | メンバー | ネイティブ側ベースウェア処理エンジン本体（SHIORI / SSTP / FMO / さくらスクリプト / アニメーション / 更新） | 独立 SemVer（初期開発 `0.y.z`） |
| `nam-wasm` | [crates/nam-wasm/Cargo.toml](../../../../crates/nam-wasm/Cargo.toml) | メンバー | フロントエンド（WebView / TS）向け WASM ロジック（`wasm-pack` 出力対象） | 独立 SemVer（初期開発 `0.y.z`） |
| `nam-surface` | [crates/nam-surface/Cargo.toml](../../../../crates/nam-surface/Cargo.toml) | メンバー | サーフィス合成・描画処理（`surfaces.txt` パーサ・SERIKO・RGBA 合成） | 独立 SemVer（初期開発 `0.y.z`） |
| `nam-shiori-vm` | [crates/nam-shiori-vm/Cargo.toml](../../../../crates/nam-shiori-vm/Cargo.toml) | メンバー | SHIORI 実行ランタイム / VM | 独立 SemVer（初期開発 `0.y.z`） |
| `nam-vfs` | [crates/nam-vfs/Cargo.toml](../../../../crates/nam-vfs/Cargo.toml) | メンバー | 仮想ファイルシステム（Shift_JIS 判定・パス解決・キャッシュ） | 独立 SemVer（初期開発 `0.y.z`） |
| `tauri-plugin-android-overlay` | [crates/tauri-plugin-android-overlay/Cargo.toml](../../../../crates/tauri-plugin-android-overlay/Cargo.toml) | メンバー | Android オーバーレイ連携用 Tauri プラグイン | 独立 SemVer（初期開発 `0.y.z`） |
| `nam-shiori-host` | [crates/nam-shiori-host/Cargo.toml](../../../../crates/nam-shiori-host/Cargo.toml) | 独立（`[workspace]` 明示） | Windows 本体から呼ばれる x86/x64/arm64 SHIORI DLL ホスト | 独立 SemVer（初期開発 `0.y.z`、`edition = "2021"`） |

### 1.1 クレート命名規則

内部クレートの名称は、個人名プレフィックス（旧 `nanai-*`）や曖昧な名称（旧 `nanai-core` / `crates/ui`）を排し、以下の規則で統一します。

- **内部ドメインクレート (`nam-<役割>`)**: プロジェクト略称 `nam-`（`docs/doc/nam-spec/` と統一）に具体的な役割名を組み合わせます（例: `nam-engine`, `nam-wasm`, `nam-surface`, `nam-shiori-vm`, `nam-vfs`）。ディレクトリ名もクレート名と一致させます（`crates/<クレート名>`）。
- **Tauri プラグイン (`tauri-plugin-*`)**: Tauri 公式規約に従い `tauri-plugin-<機能名>` とします（例: `tauri-plugin-android-overlay`）。
- **独立補助プロセス**: 実行バイナリとしての役割を直接表す名称とします（例: `shiori-host32`）。
- **アプリ本体 (`nanai-android-mascot`)**: バイナリ名・配布パッケージ名・Android `applicationId` と連動するため、製品名変更を伴わない限り据え置きます。

### 1.2 `[workspace.package]` によるメタデータ共通化

ルート [Cargo.toml](../../../../Cargo.toml) の `[workspace.package]` に共通メタデータ（`edition = "2024"`, `license = "MIT OR Apache-2.0"`, `repository`）を集約し、全ワークスペースメンバーは `.workspace = true` で継承します。

- **`version` を継承しない理由**: 各内部クレートの API 成熟度・破壊的変更サイクルは異なるため、`version` のみ各クレートの `Cargo.toml` で独立管理します。
- **`shiori-host32` の扱い**: `i686-pc-windows-msvc` 向け独立ビルドのためワークスペース外（`edition = "2021"`）とし、メタデータ・依存ともに個別管理します。

### 1.3 バージョンを参照・保持する周辺ファイル

クレートの `Cargo.toml` 以外に、以下のファイルがバージョン情報に関係します。

| ファイル | 保持項目 | 更新主体・位置づけ |
| :-- | :-- | :-- |
| [src-tauri/tauri.conf.json](../../../../src-tauri/tauri.conf.json) | `version` | アプリ配布バージョンの正本。Windows バンドル、Android 生成物、`tauri-plugin-updater` の判定基準。CI の `v*` タグビルドで自動同期される |
| [src-tauri/gen/android/app/tauri.properties](../../../../src-tauri/gen/android/app/tauri.properties) | `tauri.android.versionName` / `tauri.android.versionCode` | `cargo tauri android build` が `tauri.conf.json` から自動再生成するファイル。手動編集しない |
| [src-tauri/tauri.test.conf.json](../../../../src-tauri/tauri.test.conf.json) | `version` | テスト専用 Tauri 設定。本番リリースのバージョン系譜には連動しない |
| [package.json](../../../../package.json) | なし（`version` 未設定） | フロントエンド資材はアプリ同梱前提のため npm パッケージとしての独立バージョンは持たない |

---

## 2. クレート独立 SemVer の運用ルール

### 2.1 セマンティックバージョニング (SemVer 2.0.0)

本リポジトリでは、アプリ本体だけでなく **すべての内部クレート（`crates/*`）についても SemVer 2.0.0 を積極的に運用**し、変更の性質と影響範囲をバージョン番号に明示します。

- **`0.y.z`（初期開発フェーズ）**:
  - `MINOR` (`y`): 公開 API・トレイト・データ型の破壊的変更、WASM C-ABI / Rust-Kotlin ブリッジ仕様の変更、または大型機能の追加。
  - `PATCH` (`z`): 後方互換を保つ機能改善、バグ修正、パーサ／アルゴリズムの精度向上、パフォーマンス最適化、内部リファクタリング。
  - **プレリリース（アプリ本体）**: `v0.3.0-rc.1` のように `-` を含むタグを push すると、[.github/workflows/release.yml](../../../../.github/workflows/release.yml) が自動で GitHub Release の `prerelease: true` を設定します。
- **`1.0.0` 以降（API 安定化クレート）**:
  - `MAJOR`: 後方互換性のない破壊的変更。
  - `MINOR`: 後方互換性を保つ機能追加。
  - `PATCH`: 後方互換性を保つバグ修正。

### 2.2 クレート別バンプ基準（いつバージョンを上げるか）

各クレートに変更を加えた際は、以下の基準に従って対象クレートの `[package].version` を積極的に更新します。

| クレート | `PATCH` (`0.y.z+1`) の基準 | `MINOR` (`0.y+1.0`) の基準 |
| :-- | :-- | :-- |
| `nanai-android-mascot` | 不具合修正、UI/動作改善、内部クレートのパッチ追従 | 新機能追加、設定スキーマ拡張、主要プラットフォーム対応強化、破壊的 UI/運用変更 |
| `nam-engine` | 既存公開 API 互換のままの挙動修正・改善、内部モジュール分割 | `NamEngineInterface`・公開 struct/enum・SHIORI/SSTP/FMO 契約の変更、新ドメイン機能追加 |
| `nam-wasm` | 既存 `wasm-bindgen` / C-ABI 互換のままのパース精度改善・不具合修正 | TS 側バインディング（`wasm-pack` 生成型）や C-ABI 関数の追加・変更・削除 |
| `nam-surface` | `surfaces.txt` パース・合成ロジックの互換修正、キャッシュ改善 | `NamSurfaceInterface`・`SurfacesTxt`・`SurfaceFrameBuffer` 等の公開型／API 変更 |
| `nam-shiori-vm` | VM 実行・動的ロードの互換バグ修正、メモリ管理改善 | `ShioriGuestState` / WASM エクスポート ABI / 静的リンク feature 契約の変更 |
| `nam-vfs` | 文字コード判定・パスサニタイズ・キャッシュの互換バグ修正 | `VirtualFileSystem` (`NamVfsInterface`) や公開関数のシグネチャ変更 |
| `tauri-plugin-android-overlay` | Android/Desktop 実装の互換バグ修正、エラー文言改善 | Tauri コマンド／イベント契約、`models.rs` 型、Kotlin プラグイン API の変更 |
| `shiori-host32` | 32bit DLL 呼び出し安定化、ログ・内部処理修正 | `src-tauri` との stdio プロトコル変更、コマンドライン引数仕様変更 |

> **補足**: テストのみの追加・修正、コメントやドキュメントのみの更新ではクレートバージョンを上げません。

### 2.3 `path` + `version` 併用による互換性ゲート

ルート [Cargo.toml](../../../../Cargo.toml) の `[workspace.dependencies]` では、内部クレートに対して `path` とともに互換バージョン制約（`version = "0.1.0"` 等）を明示します。

- 例: `nam-surface = { path = "crates/nam-surface", version = "0.1.0" }`
- `PATCH` 更新（例: `0.1.0` → `0.1.1`）は SemVer 上互換のため、`[workspace.dependencies]` 側の要求バージョン `"0.1.0"` を変更せずにそのままビルドできます。
- `MINOR` 更新（例: `0.1.x` → `0.2.0`）を行った場合、`[workspace.dependencies]` の `version` も `"0.2.0"` へ更新しなければ Cargo がバージョン不一致として停止します。これにより、**破壊的変更を伴う更新時に呼び出し側クレート（`nam-engine` や `src-tauri`）の互換確認を強制する仕組み**として機能します。

### 2.4 将来の crates.io 外部公開への移行指針

各クレートがすでに独立 SemVer と `[workspace.package]` の分離構造を持っているため、将来 `nam-surface` や `nam-vfs` 等を crates.io へ公開する際は、公開 API の安定化を待って `1.0.0`（または公開時の `0.y.z`）へ引き上げるだけで移行できます。

---

## 3. 外部依存クレートの積極的メンテナンスと管理ルール

### 3.1 `[workspace.dependencies]` による完全一元管理

- すべての外部依存（Tauri 本体・公式プラグイン・共通ライブラリ・プラットフォーム固有依存・`[build-dependencies]`）は、ルート [Cargo.toml](../../../../Cargo.toml) の `[workspace.dependencies]` に一元定義します。
- 各メンバークレートでは `{ workspace = true }` で参照し、必要な追加 `features` のみをメンバー側で付与します。
- メンバークレート側へ直接バージョン番号を書くこと（直書き）は原則禁止とします。

### 3.2 バージョン指定子の使い分け

| 指定形式 | 例 | 適用対象・ルール |
| :-- | :-- | :-- |
| キャレット指定（パッチ明示・原則） | `tauri = "2.13.0"`, `tauri-plugin-fs = "2.8.0"`, `serde = "1.0.229"` | すべての通常依存および Tauri プラグイン。動作確認済みの `major.minor.patch` を明示し、SemVer 互換範囲での更新を管理する |
| 厳密固定（`=x.y.z`） | `tauri-specta = "=2.0.0-rc.29"`, `specta = "=2.0.0-rc.28"`, `specta-typescript = "=0.0.15"` | プレリリース版（`-rc.*` 等）や、クレート間で内部型・マクロ互換が厳格に結合している依存。勝手なマイナー／RC 進行によるビルド破壊を防ぐ |
| Git ソース依存 | `git = "https://github.com/nanaisisi/..."` | 原則禁止。やむを得ずフォークを使用する場合は [deny.toml](../../../../deny.toml) の `[sources].allow-git` に登録し、上流復帰条件を記録する |

### 3.3 クロスエコシステム整合性（Rust / npm / WASM）

1. **Tauri 本体・公式プラグイン（Rust ↔ npm）**:
   - [Cargo.toml](../../../../Cargo.toml) の `tauri`・`tauri-plugin-*` と、[package.json](../../../../package.json) の `@tauri-apps/api`・`@tauri-apps/plugin-*` は同一メジャー・マイナー系列を維持し、更新時は Rust 側と npm 側のリリースノートを確認してペアで更新します。
   - 特に `tauri-plugin-dialog`, `tauri-plugin-opener`, `tauri-plugin-updater` 等は Rust・JS 双方でバージョンを合わせることで IPC プロトコル差異を防ぎます。
2. **WASM ツールチェーン (`nam-wasm`)**:
   - [Cargo.toml](../../../../Cargo.toml) の `wasm-bindgen` と `wasm-pack`（CI では `taiki-e/install-action` で導入）の互換性を保ち、更新時は `npm run build:wasm` および `npm test` で生成物（`ui/ts/core/wasm/pkg`）の動作を検証します。
3. **独立クレート (`shiori-host32`)**:
   - ワークスペース外のためルート `[workspace.dependencies]` を継承できません。共通する外部依存（例: `libloading`）を更新する際は、[crates/nam-shiori-host/Cargo.toml](../../../../crates/nam-shiori-host/Cargo.toml) 側も合わせて確認・更新します。

### 3.4 定期的な依存アップデートと監査 (`Cargo.lock` / `cargo-deny`)

- **ロックファイルの管理**: 本リポジトリはアプリケーションバイナリを配布するため、ルートの `Cargo.lock`（および独立クレートのロックファイルが存在する場合はそれも含む）を Git で管理し、ローカルと CI のビルド再現性を担保します。
- **積極的アップデート運用**:
  - マイナー／パッチリリースごとに、またはセキュリティアドバイザリ検知時に `cargo update` および `[workspace.dependencies]` の最小バージョン引き上げを実施します。
  - `tauri-specta` / `specta` 等の RC 依存は、安定版リリースまたは互換セットの更新が出たタイミングで優先的に追従します。
- **CI による依存監査**: [.github/workflows/ci.yml](../../../../.github/workflows/ci.yml) の `cargo-deny` ジョブが [deny.toml](../../../../deny.toml) に基づき以下を検証します。
  - **必須ゲート**: `licenses`（許可ライセンス SPDX チェック）、`bans`（禁止クレート・`multiple-versions = "warn"` による重複バージョン検知）、`sources`（crates.io および許可 Git リポジトリ以外の遮断）。
  - **継続監視**: `advisories`（RustSec セキュリティアドバイザリおよび yanked バージョン監視）。やむを得ず一時無視する場合は、`deny.toml` の `[advisories].ignore` に理由コメント付きで記載します。
- **ライセンス表記の同期**: 外部クレートの追加・更新・削除を行った場合は、`npm run generate:licenses` を実行して `THIRD-PARTY-NOTICES.md` を最新化します。

---

## 4. バージョン更新手順

### 4.1 内部クレート (`crates/*` / `shiori-host32`) を更新するとき

1. **バンプ種別を判定する**:
   - セクション 2.2 の基準に従い、`PATCH` (`0.y.z+1`) か `MINOR` (`0.y+1.0`) かを決める。
2. **マニフェストと依存制約を更新する**:
   - 対象クレートの `Cargo.toml` の `[package].version` を更新する。
   - `MINOR` 更新（破壊的変更・大型機能追加）の場合は、ルート [Cargo.toml](../../../../Cargo.toml) の `[workspace.dependencies]` に記述した該当クレートの `version` も合わせて引き上げ、依存側クレート（`nam-engine` / `src-tauri`）の実装を追従させる。
   - `nam-wasm` を更新した場合は `npm run build:wasm` で WASM パッケージを再生成し、TS 側との型整合を確認する。
3. **検証する**:
   - `npm run test:rust`（または `cargo check --workspace --tests`）、`cargo fmt --all -- --check`、`npm run lint:rust` を実行する。

### 4.2 アプリ本体のリリースバージョンを上げるとき

1. **内部クレートと本体マニフェストを整理・更新する**:
   - リリースに含まれる未バンプの内部クレート変更があれば、先にセクション 4.1 に従って各クレートのバージョンを確定させる。
   - [src-tauri/Cargo.toml](../../../../src-tauri/Cargo.toml) の `[package].version` を新バージョン（例: `0.2.3`）へ更新する。
   - [src-tauri/tauri.conf.json](../../../../src-tauri/tauri.conf.json) の `version` を同じ値へ更新する。
   - [src-tauri/gen/android/app/tauri.properties](../../../../src-tauri/gen/android/app/tauri.properties) は手動編集しない（`cargo tauri android build` 実行時に自動生成される）。
2. **ロックファイルとビルド・品質ゲートを確認する**:
   - `cargo check --tests --manifest-path src-tauri/Cargo.toml` を実行し、`Cargo.lock` の更新とコンパイル通過を確認する。
   - `cargo fmt --all -- --check` および `npm run lint:rust` を実行する。
   - `npm run typecheck` および `npm test` を実行する。
3. **コミット・タグ作成・リリース実行**:
   - 変更をコミットし、`vX.Y.Z`（プレリリース時は `vX.Y.Z-rc.N`）タグを作成して push する。
   - [.github/workflows/release.yml](../../../../.github/workflows/release.yml) がタグ名から `tauri.conf.json` を同期し、Windows バンドル・Android APK/AAB・`latest.json`・`SHA256SUMS.txt` を生成してドラフトリリースを作成する。

> **注意**: [.github/workflows/release.yml](../../../../.github/workflows/release.yml) はビルド時に `src-tauri/tauri.conf.json` の `version` をタグ名で自動上書きしますが、`src-tauri/Cargo.toml` は自動書き換えしません。そのため、タグを打つ前に `src-tauri/Cargo.toml` と `src-tauri/tauri.conf.json` の両方をコミット上で一致させておくことを原則とします。

### 4.3 外部依存クレートを追加・更新するとき

1. **依存の記載先を確認する**:
   - ルート [Cargo.toml](../../../../Cargo.toml) の `[workspace.dependencies]` に追加・更新し、利用クレートから `{ workspace = true }` で参照する（メンバー側へ直接バージョンを書かない）。
   - `tauri-specta` / `specta` / `specta-typescript` などの RC 依存は、対応表を確認のうえ厳密指定（`=x.y.z`）をセットで更新する。
2. **周辺エコシステムを同期する**:
   - Tauri 本体または公式プラグインを更新した場合は、[package.json](../../../../package.json) の対応パッケージも合わせて更新し、`npm install` で `package-lock.json` を更新する。
   - `nam-shiori-host` と共通するクレート（`libloading` 等）の場合は [crates/nam-shiori-host/Cargo.toml](../../../../crates/nam-shiori-host/Cargo.toml) も確認する。
3. **検証とライセンス更新を行う**:
   - `cargo check --workspace --tests`（Windows 環境でテストバイナリ制約がある場合は `AGENTS.md` 準拠で `cargo check --tests`）および `npm run lint:rust` を実行する。
   - `cargo deny check licenses bans sources`（ローカルに `cargo-deny` がある場合）または CI でライセンス・重複バージョン・ソース違反がないことを確認する。
   - `npm run generate:licenses` を実行し、`THIRD-PARTY-NOTICES.md` の差分をコミットに含める。

---

## 5. 今後の改善・自動化課題

`[workspace.package]` の導入、全プラグイン依存の `[workspace.dependencies]` 集約、および内部クレート間の `path` + `version` 互換制約は導入済みです。残る運用・自動化課題は以下のとおりです。

| 優先度 | 対象 | 現状 | 今後の改善方針 |
| :-- | :-- | :-- | :-- |
| 中 | 依存更新の自動化（Dependabot / Renovate） | 外部クレート・npm パッケージの更新検知が手動実行ベース | Cargo + npm + GitHub Actions を対象にした週次更新チェック（またはグループ化 PR）の導入を検討する |
| 中 | 重複依存の削減 (`cargo-deny bans`) | `deny.toml` で `multiple-versions = "warn"` としている（例: `jni` 0.21 / 0.22 系など） | 推移的依存の重複を定期棚卸しし、バイナリサイズとビルド時間を削減する |
| 低 | `tauri.test.conf.json` のバージョン表記 | `version` が `"2.2.0"` となっており本番系譜（`0.2.x`）と乖離している | テスト専用であることを明示したバージョン（例: `0.0.0-test`）または本体と同系譜へ揃えるか整理する |
| 低 | `tauri.properties` のコミット差分 | リポジトリ上の `tauri.properties` が旧値（`0.2.0` / `2000`）のまま残ることがある | CI リリース時は `cargo tauri android build` で自動上書きされるが、ローカルの Android ビルド確認時にバージョン差分を誤認しないよう運用周知する |
