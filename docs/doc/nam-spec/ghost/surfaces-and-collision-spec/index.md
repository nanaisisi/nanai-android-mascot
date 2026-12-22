# surfaces.txt アニメーション合成 & 当たり判定（Collision）仕様書

- **規格**: `surfaces-and-collision-spec` ([index.md](./index.md))
- **検索語**: CollisionArea
- **対応状況**: ✅ 実装済

- **言及規格の元ドキュメント・権利者・ライセンス**:
  - **SHIORI 仕様 / 各種サブシステム**:
    - **SHIORI/3.0 規格**: [ukadoc-spec: shiori3](https://ukatech.shillest.net/ukadoc-spec/spec_shiori3.html) - © UKADOC project (CC BY 4.0)
    - **里々 (SATORI)**: [ukatech/satori-docs](https://ukatech.shillest.net/satori-docs/) - © Kusigahama Yagi / SEIBIHAN (BSD 2-Clause License)
    - **YAYA**: [YAYA-shiori/yaya-docs](https://yaya-shiori.github.io/yaya-docs/) - (The Unlicense / Public Domain)
    - **華和梨 (KAWARI)**: [ukatech/kawari-docs](https://ukatech.shillest.net/kawari-docs/) - © KAWARI Development Team (BSD 2-Clause License)
  - **SSP 拡張仕様 / メニュー規格**: [ukatech/ukadoc-ssp](https://github.com/ukatech/ukadoc-ssp) / [SSP BUG-SLIK-PRACTICE](http://ssp.shillest.net/) - © UKADOC project (CC BY 4.0) / © PONapook 氏
  - **伺か標準仕様 / ゴースト / シェル**: [ukatech/ukadoc-spec (UKADOC project)](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **surfaces.txt / アニメーション合成 / 当たり判定**: [ukadoc-spec: surfaces.txt](https://ukatech.shillest.net/ukadoc-spec/descript_shell_surfaces.html) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)

本仕様書は、**nanai-android-mascot** におけるゴーストのシェル定義ファイル（`surfaces.txt`）の解析、複数画像のレイヤー合成・アニメーション再生、およびタッチ・マウスクリック時の部位判定（Collision）の仕様を定義します。

---

## ドキュメント一覧

| ファイル                                                                                                     | セクション / タイトル                               |
| :----------------------------------------------------------------------------------------------------------- | :-------------------------------------------------- |
| [アニメーション仕様（まばたき・口パク・着せ替え）.md](./アニメーション仕様（まばたき・口パク・着せ替え）.md) | 3. アニメーション仕様（まばたき・口パク・着せ替え） |
| [サーフィス要素（elements）の合成仕様.md](./サーフィス要素（elements）の合成仕様.md)                         | 2. サーフィス要素（Elements）の合成仕様             |
| [モバイル（android）最適化要件.md](./モバイル（android）最適化要件.md)                                       | 5. モバイル（Android）最適化要件                    |
| [処理アーキテクチャの全体像.md](./処理アーキテクチャの全体像.md)                                             | 1. 処理アーキテクチャの全体像                       |
| [実装箇所.md](./実装箇所.md)                                                                                 | 実装箇所                                            |
| [当たり判定（collision-collisionex）仕様.md](./当たり判定（collision-collisionex）仕様.md)                   | 4. 当たり判定（Collision / CollisionEx）仕様        |
