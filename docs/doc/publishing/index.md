# 公開・配布サービス目次 (`docs/doc/publishing/`)

Nanai Android Mascot のアプリ本体・ライブラリクレートを公開・配布する外部サービス別の運用・導入方針ドキュメントをまとめたディレクトリです。

全体戦略の比較は [distribution-strategy.md](../developer/release-and-ops/distribution-strategy.md)、CI/CD ビルドとパッケージング構成は [packaging-and-release.md](../developer/release-and-ops/packaging-and-release.md) を参照してください。

## サービス一覧

| サービス | 対象 | 現行ステータス | 配布物・公開単位 | ドキュメント |
| :--- | :--- | :--- | :--- | :--- |
| **GitHub Releases** | Windows / Android | 対応（主軸） | NSIS / MSI / ポータブル ZIP / APK / AAB / `SHA256SUMS.txt` / `latest.json` | [github-releases.md](./github-releases.md) |
| **crates.io / docs.rs** | Rust 開発者向け | 準備中（`v0.3.0`） | `nam-ukagaka-*` クレート群 | [crates-io.md](./crates-io.md) |
| **Scoop** | Windows | 対応（独自バケットのみ） | 独自バケット（`nanai-android-mascot-scoop-bucket`）＋ポータブル ZIP（公式バケット未登録） | [scoop.md](./scoop.md) |
| **winget** | Windows | 未対応（検討枠） | `winget-pkgs` マニフェスト（NSIS / MSI） | [winget.md](./winget.md) |
| **Microsoft Store** | Windows | 未対応（将来検討） | MSIX または非パッケージ Win32（`.exe` / `.msi`） | [microsoft-store.md](./microsoft-store.md) |
| **Google Play** | Android | 未対応（将来検討） | 署名済み AAB | [google-play.md](./google-play.md) |
| **F-Droid / IzzyOnDroid** | Android | 未対応（将来検討） | ソースビルド APK または署名済み APK | [f-droid.md](./f-droid.md) |

## 関連ドキュメント

- 配布形態・チャネル戦略: [distribution-strategy.md](../developer/release-and-ops/distribution-strategy.md)
- パッケージング・リリース方針: [packaging-and-release.md](../developer/release-and-ops/packaging-and-release.md)
- アプリ本体自動アップデーター: [app-updater.md](../developer/release-and-ops/app-updater.md)
- リリースノート書式・運用仕様: [release-notes-format.md](../developer/release-and-ops/release-notes-format.md)
- クレートバージョン管理方針: [crate-versioning.md](../developer/release-and-ops/crate-versioning.md)
