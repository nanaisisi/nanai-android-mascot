# Google Play 公開検討 (`google-play`)

Android 向け **Google Play** への提出を見据えた成果物・権限審査・署名の整理です。現時点では審査・規約・運用負荷のため対象外（将来検討）としています。

## 1. 基本情報

| 項目 | 内容 |
| :--- | :--- |
| 対象プラットフォーム | Android |
| 現行ステータス | 非対応（将来検討） |
| 配布形式 | 署名済み AAB（`*.aab`） |
| 署名管理 | アップロード鍵（`ANDROID_KEYSTORE_*`）＋ Google Play App Signing |
| 更新管理 | Google Play 側で管理（自己更新機能は非搭載） |

## 2. ビルド・署名状況

- [release.yml](../../../.github/workflows/release.yml) ではすでに APK とあわせて **AAB** を生成可能。
- `ANDROID_KEYSTORE_*` Secrets 設定時は `jarsigner`（SHA256withRSA / SHA-256）で署名される。
- `tauri-plugin-updater` は `#[cfg(desktop)]` 限定のため、Google Play の自己書き換え禁止規約と競合しない。

## 3. 審査・公開前の主要論点

- **高権限の説明**: オーバーレイ権限（`SYSTEM_ALERT_WINDOW`）および Foreground Service を使用するため、用途・必要性・ユーザー操作による開始導線の審査説明が必要。
- **プライバシーポリシー・データセーフティ**: 通信・保存データ・外部ゴースト読み込みの扱いを明文化する必要がある。
- **R8 難読化検証**: Release ビルドで R8 最適化が有効なため、JNI / `NanaiForegroundService` / WebView Bridge の実機スモークテストが必須。
- **同梱アセットと権利**: 本体は自作既定アセットとライセンス文書のみに留め、権利・サイズ審査との衝突を防ぐ。

## 4. 関連ドキュメント

- [distribution-strategy.md](../developer/release-and-ops/distribution-strategy.md)
- [packaging-and-release.md](../developer/release-and-ops/packaging-and-release.md)
- [github-releases.md](./github-releases.md)
