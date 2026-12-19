# Scoop 公開・配布運用 (`scoop`)

Windows 向けコマンドラインパッケージマネージャー **Scoop** における配布状況と運用仕様です。

**独自バケット（`nanai-android-mascot-scoop-bucket`）は対応済み**ですが、Scoop の公式グローバルバケット（`main` / `extras` 等）には**未登録**のため、利用には `scoop bucket add` が必要です。

## 1. 基本情報

| 項目 | 内容 |
| :--- | :--- |
| 対象プラットフォーム | Windows (`x86_64`) |
| 現行ステータス | 対応（独自バケットのみ / 公式グローバルバケット未登録） |
| 配布方式 | 独自バケットリポジトリ（`https://github.com/nanaisisi/nanai-android-mascot-scoop-bucket`） |
| 参照成果物 | GitHub Releases の `*-windows-x86_64-portable.zip` と `SHA256SUMS.txt` |
| 必須署名 | なし（マニフェストの SHA-256 ハッシュ検証） |

## 2. インストール手順（ユーザー向け）

```powershell
scoop bucket add nanai https://github.com/nanaisisi/nanai-android-mascot-scoop-bucket
scoop install nanai-android-mascot
```

## 3. 現行構成・永続化仕様

- **データ永続化（`persist`）**: マニフェストの `pre_install` で `.portable` を作成し、`"persist": "userData"` により `<exe_dir>/userData` を `scoop/persist/nanai-android-mascot/userData` へ永続化する（詳細は [user-data-directory.md](../developer/release-and-ops/user-data-directory.md)）。
- **Scoop 環境判定（`is_scoop_managed_install`）**: 実行パスに `/scoop/apps/` を含む場合等を自動検出し、内蔵アップデーター（`tauri-plugin-updater`）の自動上書き競合を避け `scoop update nanai-android-mascot` へ委譲・案内する。
- **CLI エイリアス（`bin`）**: `nam` / `nanai` / `nanai-android-mascot` でターミナル起動できる。
- **自動更新追従（`autoupdate`）**: GitHub Releases のポータブル ZIP URL と `SHA256SUMS.txt` を参照する構成。

## 4. 公式グローバルバケット（`extras` 等）との違い・今後

| 観点 | 独自バケット（現行） | 公式グローバルバケット（未登録・将来検討） |
| :--- | :--- | :--- |
| 導入コマンド | `scoop bucket add nanai ...` が必要 | `scoop install` 単体で導入可能 |
| 更新・審査 | 外部 PR 審査不要で即時反映可能 | バケット規約・自動更新 PR 要件・利用者実績基準への適合が必要 |
| SmartScreen 回避 | 対応（ZIP 展開） | 対応（ZIP 展開） |

- 公式バケット（`extras` 等）への登録は、利用者数・リリース安定性・規約要件を満たした段階での将来検討枠とする。

## 5. 関連ドキュメント

- [installation.md](../user/installation.md)
- [user-data-directory.md](../developer/release-and-ops/user-data-directory.md)
- [app-updater.md](../developer/release-and-ops/app-updater.md)
- [distribution-strategy.md](../developer/release-and-ops/distribution-strategy.md)
- [github-releases.md](./github-releases.md)
