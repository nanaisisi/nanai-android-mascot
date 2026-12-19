# GitHub Releases 公開運用 (`github-releases`)

Nanai Android Mascot における **主軸の直接配布チャネル** です。Windows および Android の全配布成果物を集約し、内蔵アップデーター（`tauri-plugin-updater`）の配信元および他パッケージマネージャー（Scoop / winget 等）の取得元として機能します。

## 1. 基本情報

| 項目 | 内容 |
| :--- | :--- |
| 対象プラットフォーム | Windows (`x86_64`) / Android (`aarch64` 既定) |
| 現行ステータス | 対応（主軸） |
| 自動化ワークフロー | [release.yml](../../../.github/workflows/release.yml) |
| 公開トリガー | `v*` タグの push または `workflow_dispatch` |
| 既定公開状態 | ドラフト（`draft: true`）。タグに `-` を含む場合は自動で `prerelease: true` |

## 2. 公開成果物

| プラットフォーム | ファイル | 用途 |
| :--- | :--- | :--- |
| Windows | `*-setup.exe` | NSIS インストーラー（直接配布・自動更新・将来 `winget`） |
| Windows | `*.msi` | WiX MSI インストーラー（直接配布・企業展開・将来 `winget`） |
| Windows | `*-windows-x86_64-portable.zip` | ポータブル版（直接配布・Scoop・`install.ps1`） |
| Windows | `*.sig` / `latest.json` | `tauri-plugin-updater` 用署名・更新メタデータ（鍵設定時のみ） |
| Android | `*.apk`（未署名時は `-unsigned.apk`） | 端末直接インストール・IzzyOnDroid 等 |
| Android | `*.aab`（未署名時は `-unsigned.aab`） | 将来の Google Play 提出用 |
| 共通 | `SHA256SUMS.txt` | 全配布物の SHA-256 チェックサム |

## 3. 公開フロー

1. **タグ作成・push**: `v*` タグを push すると、ビルド前に `tauri.conf.json` の `version` がタグ名（先頭 `v` 除去）へ自動同期される。
2. **ビルド・収集**: `build-windows` / `build-android` が成果物を生成し、`SHA256SUMS.txt` を付与してドラフト Release を作成する。
3. **署名確認**:
   - Windows Updater: `TAURI_SIGNING_PRIVATE_KEY` が設定されている場合のみ `.sig` と `latest.json` を生成する（詳細は [app-updater.md](../developer/release-and-ops/app-updater.md)）。
   - Android: `ANDROID_KEYSTORE_*` Secrets が設定されている場合のみ署名済み APK / AAB を生成する。
4. **公開前確認・リリースノート確定**: [release-notes-format.md](../developer/release-and-ops/release-notes-format.md) に従ってリリースノートを整え、ドラフトを解除して公開する。

## 4. 注意点・課題

- **Windows コード署名未導入**: Authenticode 署名がない間は SmartScreen 警告が表示されるため、リリースノートで回避手順を案内する。
- **Android 配布物の署名確認**: `-unsigned.apk` は実機インストール不可のため、一般配布時は Secrets 設定済みビルドであることを確認する。
- **アセット・ユーザーデータ分離**: 同梱アセットとユーザーデータの扱いは [distribution-strategy.md](../developer/release-and-ops/distribution-strategy.md) および [packaging-and-release.md](../developer/release-and-ops/packaging-and-release.md) に準拠する。

## 5. 関連ドキュメント

- [packaging-and-release.md](../developer/release-and-ops/packaging-and-release.md)
- [app-updater.md](../developer/release-and-ops/app-updater.md)
- [release-notes-format.md](../developer/release-and-ops/release-notes-format.md)
- [distribution-strategy.md](../developer/release-and-ops/distribution-strategy.md)
