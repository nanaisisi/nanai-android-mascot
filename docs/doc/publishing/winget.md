# winget 公開・配布運用 (`winget`)

Windows Package Manager（**winget**）公式リポジトリ（`microsoft/winget-pkgs`）へのマニフェスト登録に関する方針と注意点です。

## 1. 基本情報

| 項目 | 内容 |
| :--- | :--- |
| 対象プラットフォーム | Windows (`x86_64`) |
| 現行ステータス | 未対応（努力目標・検討枠） |
| 配布方式 | `microsoft/winget-pkgs` への PR 登録 |
| 参照成果物 | GitHub Releases の `*-setup.exe`（NSIS）または `*.msi`（WiX） |
| 必須署名 | なし（マニフェストの SHA-256 ハッシュ検証） |

## 2. 登録・運用方針

- **サイレントインストール対応**: NSIS / MSI インストーラーが非対話インストールおよびアンインストールに正しく対応していることを確認する。
- **ハッシュ・URL 整合**: GitHub Releases 公開後の確定 URL と `SHA256SUMS.txt` の値をマニフェストへ反映する。
- **更新自動化**: 将来継続運用する場合は、リリース時に PR を作成する自動化（`winget-releaser` 等）の導入を検討する。

## 3. 内蔵アップデーターとの関係

- `winget` はアプリ側の自己更新を禁止していない。
- ただし `tauri-plugin-updater` による自動更新が先に走ると、`winget list` 上の認識バージョンと実体が一時的にずれる場合がある（多くの OSS アプリでは並存運用）。

## 4. 着手前の確認項目

1. パッケージ識別子（`<Publisher>.<Package>`）の確定
2. サイレントインストール・アンインストール時の挙動とユーザーデータ保持の確認
3. 未署名インストーラーにおける `winget-pkgs` 検証ポリシーの最新状況確認

## 5. 関連ドキュメント

- [distribution-strategy.md](../developer/release-and-ops/distribution-strategy.md)
- [github-releases.md](./github-releases.md)
- [app-updater.md](../developer/release-and-ops/app-updater.md)
