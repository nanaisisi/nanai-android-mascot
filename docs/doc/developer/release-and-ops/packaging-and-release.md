# パッケージング・リリース方針 (Packaging & Release)

本文書では、Nanai Android Mascot における Windows / Android 向けパッケージングの現行構成、CI/CD リリースフロー、および設計上の課題・改善方針を整理します。ビルド時定数や開発用コマンドの詳細は [build-configuration.md](./build-configuration.md)、クレートおよび依存のバージョン管理方針は [crate-versioning.md](./crate-versioning.md)、デスクトップ版アプリ本体の自動アップデーター仕様は [app-updater.md](./app-updater.md)、ストア配布と直接配布のチャネル方針は [distribution-strategy.md](./distribution-strategy.md)、リリースノートの書式と生成仕様は [release-notes-format.md](./release-notes-format.md) を参照してください。

## 1. 関連ファイル一覧

| 領域                   | ファイル                                                                   | 主な役割                                                               |
| :--------------------- | :------------------------------------------------------------------------- | :--------------------------------------------------------------------- |
| リリースワークフロー   | [release.yml](../../../../.github/workflows/release.yml)                   | タグ push / 手動実行での Windows・Android ビルドと GitHub Release 作成 |
| CI ワークフロー        | [ci.yml](../../../../.github/workflows/ci.yml)                             | PR / push 時のフロントエンド・Rust・Android ビルド検証                 |
| Tauri 共通設定         | [tauri.conf.json](../../../../src-tauri/tauri.conf.json)                   | `productName`、`version`、`bundle.targets`、共通同梱リソース定義       |
| Tauri 最小配布オーバーレイ | [tauri.minimal.conf.json](../../../../src-tauri/tauri.minimal.conf.json) | ninix スタイル最小配布版（既定ゴースト・バルーン除外）用 `--config` 設定 |
| Tauri Windows 設定     | [tauri.windows.conf.json](../../../../src-tauri/tauri.windows.conf.json)   | Windows 固有の同梱リソース（`nam-shiori-host.{x86,x64}.exe`）定義    |
| Tauri ビルドスクリプト | [build.rs](../../../../src-tauri/build.rs)                                 | `nam-shiori-host.exe` のビルド、Android YAYA スタブ/ネイティブ連携     |
| Android Gradle 設定    | [build.gradle.kts](../../../../src-tauri/gen/android/app/build.gradle.kts) | `compileSdk` / `targetSdk`、R8/ProGuard、リリース最適化設定            |
| npm スクリプト         | [package.json](../../../../package.json)                                   | `build`（WASM リリースビルド + Vite 本番バンドル）                     |

---

## 2. 現行パッケージング構成

### 2.1 共通（フロントエンド・同梱リソース）

- `cargo tauri build` / `cargo tauri android build` の `beforeBuildCommand` として `npm run build` が実行されます。
- `npm run build` は `npm run build:wasm:release && vite build` を実行し、最適化済み WASM（`nam-wasm`）とフロントエンド資材を `dist/` へ出力します。
- [tauri.conf.json](../../../../src-tauri/tauri.conf.json) の `bundle.resources` により、以下の既定アセットがアプリに同梱されます。
  - `assets/ghost/mock_nanai` → `ghost/mock_nanai`
  - `assets/balloon/nam` → `balloon/nam`
  - `assets/balloon/nam_vertical` → `balloon/nam_vertical`

### 2.2 Windows (`x86_64-pc-windows-msvc`)

- **ビルドコマンド**: `cargo tauri build --ci`
- **SHIORI ヘルパー (`nam-shiori-host`)**:
  - [build.rs](../../../../src-tauri/build.rs) が Windows ビルド時に `crates/nam-shiori-host/Cargo.toml` を `i686` / `x86_64` ターゲットで `--target-dir ../target_shiori_host` へリリースビルドします（`aarch64` ヘルパーは本体が `aarch64` ターゲットの場合のみビルド）。
  - [tauri.windows.conf.json](../../../../src-tauri/tauri.windows.conf.json) が `nam-shiori-host.x86.exe` / `nam-shiori-host.x64.exe`（および `nam-mcp-bridge.exe`）をリソース同梱します。
- **成果物**: `bundle.targets: "all"` により NSIS インストーラー（`*-setup.exe`）および WiX インストーラー（`*.msi`）を生成し、加えて本体 `.exe`・ヘルパー群・同梱アセットをまとめた標準ポータブル版（`*-windows-x86_64-portable.zip`）と、既定ゴースト・バルーンを除外した最小ポータブル版（`*-windows-x86_64-minimal-portable.zip`）を生成して GitHub Actions Artifact (`windows-x86_64`) として収集します。
- **最小配布版（ninix スタイル）**: `cargo tauri build --config src-tauri/tauri.minimal.conf.json` を指定することで、標準メニュー画像（`ui/assets/` 経由で `dist/` 同梱）、`calendar/skin/default`、ライセンス文書を残したまま `ghost/mock_nanai`・`balloon/nam`・`balloon/nam_vertical` を除外したインストーラーも生成できます。
- **ヘルパー重複ビルドの解消**: `release.yml` 側の事前ビルドは行わず、`cargo tauri build --ci` 内の `build.rs` によるビルドへ一本化しています。
- **コード署名**: 現状は未署名です。

### 2.3 Android (APK / AAB)

- **SDK / ツールチェーン**:
  - `compileSdk = 37` / `targetSdk = 37` / `minSdk = 24`。
  - SDK パッケージ名は `platforms;android-37.0` を指定します（API 37 以降のマイナーバージョン付きパッケージ名に対応）。
  - `cpp/yaya-shiori` サブモジュールを初期化し、Rust の Android ターゲットをビルドします。
- **ABI 構成**:
  - `release.yml` の `workflow_dispatch` 既定値およびタグ push 時は `aarch64` のみをビルドします（実機の大半をカバーしつつサイズ・ビルド時間を最小化）。
  - 手動実行時は `android_targets` 入力で `aarch64`, `armv7`, `i686`, `x86_64` をスペース区切りで指定可能です。
- **署名フロー**:
  - Repository Secrets（`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`）が設定されている場合、CI 後段で以下を実行します。
    - APK: `zipalign -f -p 4` → `apksigner sign` → `apksigner verify`
    - AAB: `jarsigner`（SHA256withRSA / SHA-256）
  - Secrets 未設定時は `-unsigned.apk` / `-unsigned.aab` としてステージングされます。
- **最適化**: [build.gradle.kts](../../../../src-tauri/gen/android/app/build.gradle.kts) の `release` ビルドタイプで R8 / ProGuard (`optimization { enable = true }`) が有効です。

### 2.4 GitHub Release 公開フロー

- `v*` タグの push をトリガーに、ビルド前に `tauri.conf.json` の `version` をタグ名（先頭 `v` 除去）へ自動同期します。これにより Windows バンドルおよび Android（`cargo tauri android build` が再生成する `tauri.properties` の `versionName` / `versionCode`）のバージョンがタグと一致します。
- `build-windows` と `build-android` の成果物を集約し、`SHA256SUMS.txt` を生成して GitHub Release を作成します。
- `TAURI_SIGNING_PRIVATE_KEY` が設定されている場合は Windows バンドルの `.sig` ファイルと `latest.json` も自動生成して添付します（詳細は [app-updater.md](./app-updater.md) を参照）。
- 既定でドラフト公開（`draft: true`）となり、タグ名に `-` を含む場合（例: `v0.2.0-rc.1`）は自動で `prerelease: true` になります。

---

## 3. 残課題と検討事項

| 優先度 | 領域             | 現状の課題                                                                                                               | 検討・改善案                                                                                                   |
| :----- | :--------------- | :----------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| 中     | Android R8 検証  | R8 最適化が有効だが、Release APK での JNI / `NanaiForegroundService` / WebView Bridge の難読化影響が継続検証されていない | `proguard-rules.pro` の維持ルール確認と Release APK での実機スモークテストをリリース前チェックリストに組み込む |
| 中     | Android 署名統一 | CI 後段で `apksigner` / `jarsigner` を直接呼んでおり、ローカルの `cargo tauri android build` と手順が分離している        | `build.gradle.kts` の `signingConfigs`（環境変数参照）へ寄せるか、ローカル署名手順をドキュメント化する         |
| 低     | Windows 署名     | 未署名のため SmartScreen 警告が表示される                                                                                | 当面はリリースノートで回避手順を案内し、将来的にコード署名証明書または OSS 署名サービスの導入を検討する        |
