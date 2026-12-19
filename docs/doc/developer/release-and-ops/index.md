# 配布・ビルド・設定・運用目次 (`doc/developer/release-and-ops/`)

本体アップデーター、コード継続性方針、配布戦略、リリース手順、ビルド設定、TOML 設定、カバレッジ・検証ゲートをまとめたディレクトリです。

## ドキュメント一覧

| ファイル                                                                         | タイトル / 概要                                                           |
| :------------------------------------------------------------------------------- | :------------------------------------------------------------------------ |
| [app-updater.md](./app-updater.md)                                               | アプリ本体自動アップデーター (App Updater)                                |
| [build-configuration.md](./build-configuration.md)                               | ビルド設定リファレンス (Build Configuration)                              |
| [code-continuity-and-upgrade-policy.md](./code-continuity-and-upgrade-policy.md) | コードの継続性とアップデート互換性方針 (Code Continuity & Upgrade Policy) |
| [coverage-tarpaulin.md](./coverage-tarpaulin.md)                                 | コードカバレッジ計測に関するドキュメント (Cargo-Tarpaulin)                |
| [crate-versioning.md](./crate-versioning.md)                                     | クレートのバージョン管理方針 (Crate Versioning Policy)                    |
| [dev-troubleshooting.md](./dev-troubleshooting.md)                               | 開発時バグ・トラブル集 (Developer Troubleshooting)                        |
| [distribution-strategy.md](./distribution-strategy.md)                           | 配布形態・チャネル戦略 (Distribution Strategy)                            |
| [packaging-and-release.md](./packaging-and-release.md)                           | パッケージング・リリース方針 (Packaging & Release)                        |
| [qa-guide.md](./qa-guide.md)                                                     | QA 実行ガイド (QA Execution Guide)                                        |
| [release-notes-format.md](./release-notes-format.md)                             | リリースノート書式・運用仕様 (Release Notes Format & Operations)          |
| [strict-code-verification-system.md](./strict-code-verification-system.md)       | 厳密コード検証システム規定 (Strict Code Verification Protocol)            |
| [toml-configuration.md](./toml-configuration.md)                                 | TOML 設定ファイル仕様 (`config.initial.toml` / `config.local.toml`)       |
| [user-data-directory.md](./user-data-directory.md)                               | 保存ディレクトリ仕様 (`UserDataRoot` / Scoop 永続化 / 任意パス移行)       |
| [version-commit-history.md](./version-commit-history.md)                         | バージョン間コミット数集計 (Version Commit History)                       |

> 外部サービス別の公開・配布運用ドキュメント（`crates.io` を含む）は [docs/doc/publishing/](../../publishing/index.md) へ集約しています。
