# クレートのバージョン管理方針 (Crate Versioning Policy)

本文書では、Nanai Android Mascot リポジトリ内に存在する Rust クレート群（Cargo ワークスペースメンバーおよびワークスペース外クレート）のバージョン管理方針、アプリ配布バージョンとの同期ルール、外部依存クレートの管理基準、および更新手順を定義します。

関連するビルド・配布・継続性の詳細は以下を参照してください。

- ビルド設定リファレンス: [build-configuration.md](./build-configuration.md)
- パッケージング・リリース方針: [packaging-and-release.md](./packaging-and-release.md)
- アプリ本体自動アップデーター: [app-updater.md](./app-updater.md)
- コードの継続性とアップデート互換性方針: [code-continuity-and-upgrade-policy.md](./code-continuity-and-upgrade-policy.md)

---

## 1. リポジトリ内のクレート構成とバージョン種別

本リポジトリには、ルート [Cargo.toml](../../../../Cargo.toml) で管理される **7 つのワークスペースメンバー** と、親ワークスペースから意図的に分離された **1 つの独立クレート** が存在します。

| クレート名 | マニフェスト | ワークスペース | 役割 | バージョン種別 |
| :-- | :-- | :-- | :-- | :-- |
| `nanai-android-mascot` | [src-tauri/Cargo.toml](../../../../src-tauri/Cargo.toml) | メンバー | Tauri デスクトップ / Android アプリ本体（バイナリ・ライブラリ） | アプリ配布バージョン（タグ連動） |
| `nam-engine` | [crates/nam-engine/Cargo.toml](../../../../crates/nam-engine/Cargo.toml) | メンバー | ネイティブ側ベースウェア処理エンジン本体（SHIORI / SSTP / FMO / さくらスクリプト / アニメーション / 更新） | 内部クレート（現在 `0.1.0` 固定） |
| `nam-wasm` | [crates/nam-wasm/Cargo.toml](../../../../crates/nam-wasm/Cargo.toml) | メンバー | フロントエンド（WebView / TS）向け WASM ロジック（`wasm-pack` 出力対象） | 内部クレート（現在 `0.1.0` 固定） |
| `nam-surface` | [crates/nam-surface/Cargo.toml](../../../../crates/nam-surface/Cargo.toml) | メンバー | サーフィス合成・描画処理（`surfaces.txt` パーサ・SERIKO・RGBA 合成） | 内部クレート（現在 `0.1.0` 固定） |
| `nam-shiori-vm` | [crates/nam-shiori-vm/Cargo.toml](../../../../crates/nam-shiori-vm/Cargo.toml) | メンバー | SHIORI 実行ランタイム / VM | 内部クレート（現在 `0.1.0` 固定） |
| `nam-vfs` | [crates/nam-vfs/Cargo.toml](../../../../crates/nam-vfs/Cargo.toml) | メンバー | 仮想ファイルシステム（Shift_JIS 判定・パス解決・キャッシュ） | 内部クレート（現在 `0.1.0` 固定） |
| `tauri-plugin-android-overlay` | [crates/tauri-plugin-android-overlay/Cargo.toml](../../../../crates/tauri-plugin-android-overlay/Cargo.toml) | メンバー | Android オーバーレイ連携用 Tauri プラグイン | 内部クレート（現在 `0.1.0` 固定） |
| `shiori-host32` | [crates/shiori-host32/Cargo.toml](../../../../crates/shiori-host32/Cargo.toml) | 独立（`[workspace]` 明示） | Windows 64bit 本体から呼ばれる 32bit SHIORI DLL ホスト | 独立ヘルパー（現在 `0.1.0` 固定、`edition = "2021"`） |

### 1.1 クレート命名規則

内部クレートの名称は、個人名プレフィックス（旧 `nanai-*`）や曖昧な名称（旧 `nanai-core` / `crates/ui`）を排し、以下の規則で統一します。

- **内部ドメインクレート (`nam-<役割>`)**: プロジェクト略称 `nam-`（`docs/doc/nam-spec/` と統一）に具体的な役割名を組み合わせます（例: `nam-engine`, `nam-wasm`, `nam-surface`, `nam-shiori-vm`, `nam-vfs`）。ディレクトリ名もクレート名と一致させます（`crates/<クレート名>`）。
- **Tauri プラグイン (`tauri-plugin-*`)**: Tauri 公式規約に従い `tauri-plugin-<機能名>` とします（例: `tauri-plugin-android-overlay`）。
- **独立補助プロセス**: 実行バイナリとしての役割を直接表す名称とします（例: `shiori-host32`）。
- **アプリ本体 (`nanai-android-mascot`)**: バイナリ名・配布パッケージ名・Android `applicationId` と連動するため、製品名変更を伴わない限り据え置きます。

### 1.2 バージョンを参照・保持する周辺ファイル

クレートの `Cargo.toml` 以外に、以下のファイルがバージョン情報に関係します。

| ファイル | 保持項目 | 更新主体・位置づけ |
| :-- | :-- | :-- |
| [src-tauri/tauri.conf.json](../../../../src-tauri/tauri.conf.json) | `version` | アプリ配布バージョンの正本。Windows バンドル、Android 生成物、`tauri-plugin-updater` の判定基準。CI の `v*` タグビルドで自動同期される |
| [src-tauri/gen/android/app/tauri.properties](../../../../src-tauri/gen/android/app/tauri.properties) | `tauri.android.versionName` / `tauri.android.versionCode` | `cargo tauri android build` が `tauri.conf.json` から自動再生成するファイル。手動編集しない |
| [src-tauri/tauri.test.conf.json](../../../../src-tauri/tauri.test.conf.json) | `version` | テスト専用 Tauri 設定。本番リリースのバージョン系譜には連動しない |
| [package.json](../../../../package.json) | なし（`version` 未設定） | フロントエンド資材はアプリ同梱前提のため npm パッケージとしての独立バージョンは持たない |

---

## 2. 内部クレートのバージョニング方針

### 2.1 セマンティックバージョニング (SemVer 2.0.0)

アプリ本体および将来独立公開するクレートのバージョンは **SemVer 2.0.0**（`MAJOR.MINOR.PATCH`、必要に応じプレリリース識別子 `-rc.N` 等）に従います。

- **`0.y.z`（初期開発フェーズ）**:
  - `MINOR` (`y`): 機能追加、設定・UI の拡張、互換性調整を伴う変更。
  - `PATCH` (`z`): 不具合修正、依存のセキュリティ／バグ修正、後方互換の小さな改善。
  - **プレリリース**: `v0.3.0-rc.1` のように `-` を含むタグを push すると、[.github/workflows/release.yml](../../../../.github/workflows/release.yml) が自動で GitHub Release の `prerelease: true` を設定します。
- **`1.0.0` 以降**:
  - `MAJOR`: 後方互換性のない破壊的変更。
  - `MINOR`: 後方互換性を保つ機能追加。
  - `PATCH`: 後方互換性を保つバグ修正。

### 2.2 アプリ本体と内部専用クレートの運用区分

本リポジトリの内部クレート（`crates/*` および `shiori-host32`）はすべて `path` 依存で参照され、crates.io へ公開しない前提のため、以下の区分で運用します。

1. **アプリ本体 (`nanai-android-mascot`) — リリースバージョンと 1:1 同期**:
   - リリース用 Git タグ `vX.Y.Z` に合わせて、[src-tauri/Cargo.toml](../../../../src-tauri/Cargo.toml) と [src-tauri/tauri.conf.json](../../../../src-tauri/tauri.conf.json) の `version` を `X.Y.Z` へ揃えます。
   - `tauri-plugin-updater` は `latest.json` と実行バイナリのバージョンを比較し、Android ビルドは `tauri.conf.json` の `version` から `versionName` / `versionCode` を算出するため、タグと整合している必要があります。
2. **内部ワークスペースクレート (`crates/*`) — 当面 `0.1.0` 固定（`path` 依存）**:
   - ワークスペース内でのみ参照されるため、アプリ本体のパッチリリースごとに全クレートのバージョンを上げる運用は行いません（不要な `Cargo.lock` 差分や再ビルド範囲の拡大を防ぐため）。
   - ルート [Cargo.toml](../../../../Cargo.toml) の `[workspace.dependencies]` では `version` を付けず `path = "crates/..."` のみで参照します。
3. **独立ヘルパークレート (`shiori-host32`) — 独立管理（当面 `0.1.0`）**:
   - [src-tauri/build.rs](../../../../src-tauri/build.rs) から `i686-pc-windows-msvc` ターゲットで個別ビルドされ、アプリ本体へ同梱されます。
   - ホスト間の標準入出力プロトコルに非互換変更を入れた場合や独立配布を行う場合に限り、独立した SemVer でバージョンを上げます。

### 2.3 将来的な `[workspace.package]` 統一・外部公開の判断基準

現在、各クレートの `Cargo.toml` には `version`・`edition`・`license` が個別に記述されています。今後の方針転換時は以下を基準とします。

- **メタデータ共通化（推奨）**: `edition = "2024"`、`license = "MIT OR Apache-2.0"`、`repository` をルート [Cargo.toml](../../../../Cargo.toml) の `[workspace.package]` へ集約し、各メンバーから `edition.workspace = true` / `license.workspace = true` で継承する構成へ移行できます（`shiori-host32` はワークスペース外かつ `edition = "2021"` のため対象外）。
- **ロックステップ統一へ移行する場合**: 全ワークスペースクレートをアプリ本体と同一バージョンに揃えたい場合は、`[workspace.package]` に `version` を定義し、全メンバーで `version.workspace = true` を採用します。これによりリリース時の更新箇所をルート `Cargo.toml` と `tauri.conf.json` の 2 箇所へ集約できます。
- **個別クレートを crates.io 等へ外部公開する場合**: 公開対象クレート（例: `nam-surface`, `nam-vfs`, `tauri-plugin-android-overlay`）のみ `[workspace.package]` の `version` 継承から外し、公開 API の互換性に基づく独立 SemVer 管理へ切り替えます。

---

## 3. 外部依存クレートのバージョン管理ルール

### 3.1 `[workspace.dependencies]` による一元管理

- 複数クレートで共有する依存、およびアプリ全体でバージョンを揃えるべき主要依存（Tauri 本体・公式プラグイン・`serde`・`tokio`・`encoding_rs`・`jiff`・`wasm-bindgen` 等）は、ルート [Cargo.toml](../../../../Cargo.toml) の `[workspace.dependencies]` に定義します。
- 各メンバークレートでは `{ workspace = true }` で参照し、必要な追加 `features` のみをメンバー側で付与します。
- プラットフォーム固有依存（`[target.'cfg(...)'.dependencies]`）であっても、可能な限り `[workspace.dependencies]` 側でバージョンを定義して重複指定を防ぎます。

### 3.2 バージョン指定子の使い分け

| 指定形式 | 例 | 適用対象・ルール |
| :-- | :-- | :-- |
| キャレット指定（パッチ明示・原則） | `tauri = "2.13.0"`, `serde = "1.0.229"` | 通常の外部クレート。動作検証済みの最小バージョンを明示し、SemVer 互換範囲での更新を許可する |
| メジャー指定 | `tauri-plugin-fs = "2"`, `log = "0.4"` | メジャー互換内での追従を許容する依存。ただし Tauri プラグイン群は JS 側との整合管理のため、段階的に `[workspace.dependencies]` での `major.minor.patch` 明示へ寄せる |
| 厳密固定（`=x.y.z`） | `tauri-specta = "=2.0.0-rc.29"`, `specta = "=2.0.0-rc.28"`, `specta-typescript = "=0.0.15"` | プレリリース版（`-rc.*` 等）や、クレート間で内部型・マクロ互換が厳格に結合している依存。勝手なマイナー／RC 進行によるビルド破壊を防ぐ |
| Git ソース依存 | `git = "https://github.com/nanaisisi/..."` | 原則禁止。やむを得ずフォークを使用する場合は [deny.toml](../../../../deny.toml) の `[sources].allow-git` に登録し、上流復帰条件を記録する |

### 3.3 クロスエコシステム整合性（Rust / npm / WASM）

1. **Tauri 本体・公式プラグイン（Rust ↔ npm）**:
   - [Cargo.toml](../../../../Cargo.toml) / [src-tauri/Cargo.toml](../../../../src-tauri/Cargo.toml) の `tauri`・`tauri-plugin-*` と、[package.json](../../../../package.json) の `@tauri-apps/api`・`@tauri-apps/plugin-*` は同一メジャー系列（v2）を維持し、更新時は Rust 側と npm 側のリリースノートを確認してペアで更新します。
   - 特に `tauri-plugin-dialog`, `tauri-plugin-opener`, `tauri-plugin-updater` 等は Rust・JS 双方でバージョンを合わせることで IPC プロトコル差異を防ぎます。
2. **WASM ツールチェーン (`nam-wasm`)**:
   - [Cargo.toml](../../../../Cargo.toml) の `wasm-bindgen` と `wasm-pack`（CI では `taiki-e/install-action` で導入）の互換性を保ち、更新時は `npm run build:wasm` および `npm test` で生成物（`ui/ts/core/wasm/pkg`）の動作を検証します。
3. **独立クレート (`shiori-host32`)**:
   - ワークスペース外のためルート `[workspace.dependencies]` を継承できません。共通する外部依存（例: `libloading`）を更新する際は、[crates/shiori-host32/Cargo.toml](../../../../crates/shiori-host32/Cargo.toml) 側も合わせて確認・更新します。

### 3.4 `Cargo.lock` と依存監査 (`cargo-deny`)

- **ロックファイルの管理**: 本リポジトリはアプリケーションバイナリを配布するため、ルートの `Cargo.lock`（および独立クレートのロックファイルが存在する場合はそれも含む）を Git で管理し、ローカルと CI のビルド再現性を担保します。
- **CI による依存監査**: [.github/workflows/ci.yml](../../../../.github/workflows/ci.yml) の `cargo-deny` ジョブが [deny.toml](../../../../deny.toml) に基づき以下を検証します。
  - **必須ゲート**: `licenses`（許可ライセンス SPDX チェック）、`bans`（禁止クレート・`multiple-versions = "warn"` による重複バージョン検知）、`sources`（crates.io および許可 Git リポジトリ以外の遮断）。
  - **継続監視**: `advisories`（RustSec セキュリティアドバイザリおよび yanked バージョン監視）。やむを得ず一時無視する場合は、`deny.toml` の `[advisories].ignore` に理由コメント付きで記載します。
- **ライセンス表記の同期**: 外部クレートの追加・更新・削除を行った場合は、`npm run generate:licenses` を実行して `THIRD-PARTY-NOTICES.md` を最新化します。

---

## 4. バージョン更新手順

### 4.1 アプリ本体のリリースバージョンを上げるとき

1. **マニフェストと設定を更新する**:
   - [src-tauri/Cargo.toml](../../../../src-tauri/Cargo.toml) の `[package].version` を新バージョン（例: `0.2.3`）へ更新する。
   - [src-tauri/tauri.conf.json](../../../../src-tauri/tauri.conf.json) の `version` を同じ値へ更新する。
   - [src-tauri/gen/android/app/tauri.properties](../../../../src-tauri/gen/android/app/tauri.properties) は手動編集しない（`cargo tauri android build` 実行時に自動生成される）。
2. **ロックファイルとビルド・品質ゲートを確認する**:
   - `cargo check --tests --manifest-path src-tauri/Cargo.toml` を実行し、`Cargo.lock` の更新とコンパイル通過を確認する。
   - `cargo fmt --check --manifest-path src-tauri/Cargo.toml` および `npm run lint:rust` を実行する。
   - `npm run typecheck` および `npm test` を実行する。
3. **コミット・タグ作成・リリース実行**:
   - 変更をコミットし、`vX.Y.Z`（プレリリース時は `vX.Y.Z-rc.N`）タグを作成して push する。
   - [.github/workflows/release.yml](../../../../.github/workflows/release.yml) がタグ名から `tauri.conf.json` を同期し、Windows バンドル・Android APK/AAB・`latest.json`・`SHA256SUMS.txt` を生成してドラフトリリースを作成する。

> **注意**: [.github/workflows/release.yml](../../../../.github/workflows/release.yml) はビルド時に `src-tauri/tauri.conf.json` の `version` をタグ名で自動上書きしますが、`src-tauri/Cargo.toml` は自動書き換えしません。そのため、タグを打つ前に `src-tauri/Cargo.toml` と `src-tauri/tauri.conf.json` の両方をコミット上で一致させておくことを原則とします。

### 4.2 外部依存クレートを追加・更新するとき

1. **依存の記載先を確認する**:
   - 原則としてルート [Cargo.toml](../../../../Cargo.toml) の `[workspace.dependencies]` に追加・更新し、利用クレートから `{ workspace = true }` で参照する。
   - `tauri-specta` / `specta` / `specta-typescript` などの RC 依存は、対応表を確認のうえ厳密指定（`=x.y.z`）をセットで更新する。
2. **周辺エコシステムを同期する**:
   - Tauri 本体または公式プラグインを更新した場合は、[package.json](../../../../package.json) の対応パッケージも合わせて更新し、`npm install` で `package-lock.json` を更新する。
   - `shiori-host32` と共通するクレート（`libloading` 等）の場合は [crates/shiori-host32/Cargo.toml](../../../../crates/shiori-host32/Cargo.toml) も確認する。
3. **検証とライセンス更新を行う**:
   - `cargo check --workspace --tests`（Windows 環境でテストバイナリ制約がある場合は `AGENTS.md` 準拠で `cargo check --tests`）および `npm run lint:rust` を実行する。
   - `cargo deny check licenses bans sources`（ローカルに `cargo-deny` がある場合）または CI でライセンス・重複バージョン・ソース違反がないことを確認する。
   - `npm run generate:licenses` を実行し、`THIRD-PARTY-NOTICES.md` の差分をコミットに含める。

---

## 5. 現行構成における整理課題

現行リポジトリの状態を踏まえ、今後計画的に整理する項目は以下のとおりです。

| 優先度 | 対象 | 現状 | 今後の整理方針 |
| :-- | :-- | :-- | :-- |
| 中 | `src-tauri/Cargo.toml` の直書きプラグイン依存 | `tauri-plugin-fs = "2"` 等 13 個の公式プラグインおよび `clap` / `log` / `jni` / `ndk-context` がメンバー側に直接記載されている | ルート `Cargo.toml` の `[workspace.dependencies]` へ集約し、バージョン管理箇所を一本化する |
| 中 | `[workspace.package]` の未導入 | `edition = "2024"` と `license = "MIT OR Apache-2.0"` が 7 クレートすべてに重複記載されている | `[workspace.package]` を導入して `edition`・`license` を継承化する（`version` を共通化するか独立維持するかは公開方針確定時に決定） |
| 低 | `tauri.test.conf.json` のバージョン表記 | `version` が `"2.2.0"` となっており本番系譜（`0.2.x`）と乖離している | テスト専用であることを明示したバージョン（例: `0.0.0-test`）または本体と同系譜へ揃えるか整理する |
| 低 | `tauri.properties` のコミット差分 | リポジトリ上の `tauri.properties` が旧値（`0.2.0` / `2000`）のまま残ることがある | CI リリース時は `cargo tauri android build` で自動上書きされるが、ローカルの Android ビルド確認時にバージョン差分を誤認しないよう運用周知する |
