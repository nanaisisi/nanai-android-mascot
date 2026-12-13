# Android常駐・オーバーレイ仕様

- **規格**: `android-overlay-and-service-spec` ([index.md](./index.md))
- **検索語**: request_overlay_permission
- **対応状況**: ✅ 実装済

- **言及規格の元ドキュメント・権利者・ライセンス**:
  - **バルーン仕様 (Balloon)**: [ukadoc-spec: balloon](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **伺か標準仕様 / ゴースト / シェル**: [ukatech/ukadoc-spec (UKADOC project)](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)

本仕様書は、**nanai-android-mascot** が Android 端末上において、ホーム画面や他の起動中アプリの前面に **透過フローティングマスコットとして常駐** し、OS の省電力タスクキラーから生存して動作し続けるためのシステム連携仕様を定義します。

---

## ドキュメント一覧

| ファイル                                                                                                                 | セクション / タイトル                                     |
| :----------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------- |
| [android-常駐マスコットの成立要件.md](./android-常駐マスコットの成立要件.md)                                             | 1. Android 常駐マスコットの成立要件                       |
| [ウィンドウ透過-&-タッチスルー（touch-through）制御仕様.md](./ウィンドウ透過-&-タッチスルー（touch-through）制御仕様.md) | 3. ウィンドウ透過 & タッチスルー（Touch-through）制御仕様 |
| [フォアグラウンドサービス（常駐生存）仕様.md](./フォアグラウンドサービス（常駐生存）仕様.md)                             | 4. フォアグラウンドサービス（常駐生存）仕様               |
| [モバイル専用ジェスチャーと状態遷移.md](./モバイル専用ジェスチャーと状態遷移.md)                                         | 5. モバイル専用ジェスチャーと状態遷移                     |
| [権限（permissions）と初期誘導フロー.md](./権限（permissions）と初期誘導フロー.md)                                       | 2. 権限（Permissions）と初期誘導フロー                    |
| [インアプリ・オーバーレイ連続性仕様.md](./インアプリ・オーバーレイ連続性仕様.md)                                         | 6. インアプリ・オーバーレイ連続性仕様（#319）             |
