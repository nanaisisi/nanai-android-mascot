# F-Droid / IzzyOnDroid 公開検討 (`f-droid`)

Android 向け OSS アプリストア **F-Droid**（公式リポジトリ / 自前リポジトリ）および **IzzyOnDroid** での配信方針整理です。現時点では対象外（将来検討）としています。

## 1. 基本情報

| 項目 | 内容 |
| :--- | :--- |
| 対象プラットフォーム | Android |
| 現行ステータス | 非対応（将来検討） |
| 更新管理 | F-Droid クライアント側がインデックスを参照して管理（自己更新不要） |

## 2. 配信方式の比較

| 観点 | 公式 F-Droid リポジトリ | IzzyOnDroid / 自前 F-Droid リポジトリ |
| :--- | :--- | :--- |
| 配布 APK | F-Droid 側ビルドサーバーでタグからソースビルド | GitHub Releases の署名済み APK をそのまま配信 |
| 署名鍵 | F-Droid ビルドサーバー側の鍵 | プロジェクト側の `ANDROID_KEYSTORE_*` 鍵 |
| 導入ハードル | 高（再現ビルド環境の構築が必要） | 中〜低（既存 CI 成果物を活用しやすい） |
| 依存要件 | 完全 FOSS（プロプライエタリ SDK 非依存・ライセンス適合） | 既存リリース APK に準拠（FOSS 要件は維持推奨） |

## 3. 採用にあたっての技術的論点

- **公式 F-Droid の再現ビルド**: Rust + Android NDK + Node/Vite + `wasm-pack` + `cargo-tauri` を F-Droid ビルドサーバー上で再現するコストが高い。
- **現実的な先行選択肢**: CI（[release.yml](../../../.github/workflows/release.yml)）で署名済み APK を安定生成できる状態を整えたうえで、**IzzyOnDroid** または **自前 F-Droid リポジトリ** を優先検討する。
- **自己更新との分離**: `tauri-plugin-updater` はデスクトップ限定のため、Android ビルドには自己更新機能が含まれない。

## 4. 関連ドキュメント

- [distribution-strategy.md](../developer/release-and-ops/distribution-strategy.md)
- [packaging-and-release.md](../developer/release-and-ops/packaging-and-release.md)
- [github-releases.md](./github-releases.md)
