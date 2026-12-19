# Microsoft Store 公開検討 (`microsoft-store`)

Windows 向け **Microsoft Store** への提出を見据えた技術選択肢・制約・署名の整理です。現時点では審査・規約・運用負荷のため対象外（将来検討）としています。

## 1. 基本情報

| 項目 | 内容 |
| :--- | :--- |
| 対象プラットフォーム | Windows |
| 現行ステータス | 非対応（将来検討） |
| 配布形式候補 | MSIX パッケージ（`.msix`）または非パッケージ Win32（`.exe` / `.msi`） |
| 更新管理 | Microsoft Store 側で管理（`tauri-plugin-updater` は無効化必須） |

## 2. 提出形式の比較

| 観点 | MSIX パッケージ (`.msix`) | 非パッケージ Win32 (`.exe` / `.msi`) |
| :--- | :--- | :--- |
| 署名 | 提出後は Microsoft Store が再署名して配信 | コード署名証明書（Authenticode 署名）が必須 |
| 32bit ヘルパー連携 | `windows.fullTrustProcess` 宣言で WOW64 起動が可能 | 通常デスクトップアプリと同様に動作 |
| 仮想化の影響 | レジストリ・`AppData` が仮想化・リダイレクトされる | 仮想化なし（既存ゴースト・DLL との相性が良い） |
| サイレント導入 | ストア標準導入 | サイレントインストール対応が必須 |

## 3. 技術上の注意点

- **プロセス間通信**: MSIX 採用時は仮想化の影響を避けるため、ローカルフォルダ・名前付きパイプ・標準入出力を利用する必要がある。
- **自己更新の分離**: Microsoft Store 版ではストアが更新を管理するため、`tauri-plugin-updater` による自己更新を無効化するビルド構成が必要になる。
- **同梱アセットと権利**: 本体には最小限の自作既定アセットとライセンス文書のみを同梱し、追加ゴースト・バルーンは `.nar` 等でユーザー側が導入する方針を維持する。

## 4. 関連ドキュメント

- [distribution-strategy.md](../developer/release-and-ops/distribution-strategy.md)
- [packaging-and-release.md](../developer/release-and-ops/packaging-and-release.md)
