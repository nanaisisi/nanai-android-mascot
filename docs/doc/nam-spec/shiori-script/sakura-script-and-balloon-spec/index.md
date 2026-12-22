# さくらスクリプトおよびバルーン仕様

- **規格**: `sakura-script-and-balloon-spec` ([index.md](./index.md))
- **検索語**: parse_sakura_script
- **対応状況**: ✅ 実装済

- **言及規格の元ドキュメント・権利者・ライセンス**:
  - **SHIORI 仕様 / 各種サブシステム**:
    - **SHIORI/3.0 規格**: [ukadoc-spec: shiori3](https://ukatech.shillest.net/ukadoc-spec/spec_shiori3.html) - © UKADOC project (CC BY 4.0)
    - **里々 (SATORI)**: [ukatech/satori-docs](https://ukatech.shillest.net/satori-docs/) - © Kusigahama Yagi / SEIBIHAN (BSD 2-Clause License)
    - **YAYA**: [YAYA-shiori/yaya-docs](https://yaya-shiori.github.io/yaya-docs/) - (The Unlicense / Public Domain)
    - **華和梨 (KAWARI)**: [ukatech/kawari-docs](https://ukatech.shillest.net/kawari-docs/) - © KAWARI Development Team (BSD 2-Clause License)
  - **SSP 拡張仕様 / メニュー規格**: [ukatech/ukadoc-ssp](https://github.com/ukatech/ukadoc-ssp) / [SSP BUG-SLIK-PRACTICE](http://ssp.shillest.net/) - © UKADOC project (CC BY 4.0) / © PONapook 氏
  - **さくらスクリプト (Sakura Script)**: [ukadoc-spec: さくらスクリプト](https://ukatech.shillest.net/ukadoc-spec/list_sakura_script.html) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **SSTP (Sakura Script Transfer Protocol)**: [ukadoc-spec: sstp](https://ukatech.shillest.net/ukadoc-spec/spec_sstp.html) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **バルーン仕様 (Balloon)**: [ukadoc-spec: balloon](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **伺か標準仕様 / ゴースト / シェル**: [ukatech/ukadoc-spec (UKADOC project)](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **surfaces.txt / アニメーション合成 / 当たり判定**: [ukadoc-spec: surfaces.txt](https://ukatech.shillest.net/ukadoc-spec/descript_shell_surfaces.html) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)

本仕様書は、**nanai-android-mascot** における SHIORI からの応答テキスト（さくらスクリプト）の解析、バルーンへの文字送りアニメーション、およびユーザー選択肢インタラクションの仕様を定義します。

---

## ドキュメント一覧

| ファイル                                                                                                       | セクション / タイトル                                  |
| :------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------- |
| [さくらスクリプト処理パイプライン.md](./さくらスクリプト処理パイプライン.md)                                   | 1. さくらスクリプト処理パイプライン                    |
| [バルーン構造と自動切り替え仕様（ssp-ukadoc-準拠）.md](./バルーン構造と自動切り替え仕様（ssp-ukadoc-準拠）.md) | 5. バルーン構造と自動切り替え仕様（SSP / ukadoc 準拠） |
| [初期サポート対象タグ仕様.md](./初期サポート対象タグ仕様.md)                                                   | 2. 初期サポート対象タグ仕様                            |
| [実装モジュール構成.md](./実装モジュール構成.md)                                                               | 6. 実装モジュール構成                                  |
| [文字送り（タイピング演出）エンジン仕様.md](./文字送り（タイピング演出）エンジン仕様.md)                       | 3. 文字送り（タイピング演出）エンジン仕様              |
| [選択肢（q）のイベントデータ連携仕様.md](<./選択肢（`q`）のイベントデータ連携仕様.md>)                         | 4. 選択肢（`\q`）のイベントデータ連携仕様              |
