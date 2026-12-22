# ローカル環境接続・外部参照アダプタ仕様書

- **言及規格の元ドキュメント・権利者・ライセンス**:
  - **SHIORI 仕様 / 各種サブシステム**:
    - **SHIORI/3.0 規格**: [ukadoc-spec: shiori3](https://ukatech.shillest.net/ukadoc-spec/spec_shiori3.html) - © UKADOC project (CC BY 4.0)
    - **里々 (SATORI)**: [ukatech/satori-docs](https://ukatech.shillest.net/satori-docs/) - © Kusigahama Yagi / SEIBIHAN (BSD 2-Clause License)
    - **YAYA**: [YAYA-shiori/yaya-docs](https://yaya-shiori.github.io/yaya-docs/) - (The Unlicense / Public Domain)
    - **華和梨 (KAWARI)**: [ukatech/kawari-docs](https://ukatech.shillest.net/kawari-docs/) - © KAWARI Development Team (BSD 2-Clause License)
  - **SSP 拡張仕様 / メニュー規格**: [ukatech/ukadoc-ssp](https://github.com/ukatech/ukadoc-ssp) / [SSP BUG-SLIK-PRACTICE](http://ssp.shillest.net/) - © UKADOC project (CC BY 4.0) / © PONapook 氏
  - **伺か標準仕様 / ゴースト / シェル**: [ukatech/ukadoc-spec (UKADOC project)](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)

> **ステータス**: 確定 (Approved)  
> **対象バージョン**: Nanai Android Mascot v0.2.0+  
> **役割**: **リポジトリ公開仕様**（各開発者の環境差分を吸収するプロトコル・インターフェース定義）  
> **関連仕様書**:
>
> - [ghost-import-and-asset-separation-spec](../../../nam-spec/ghost/ghost-import-and-asset-separation-spec/index.md)
> - [ssp-compatibility-reference](../../implicit-specs/ssp-compatibility-reference/index.md)
> - [shiori-integration](../../../nam-spec/shiori-script/shiori-integration/index.md)

---

## ドキュメント一覧

| ファイル                                                                                                             | セクション / タイトル                                     |
| :------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------- |
| [アプリケーション層（vfs-ゴースト探索）の動作保証規約.md](./アプリケーション層（vfs-ゴースト探索）の動作保証規約.md) | 3. アプリケーション層（VFS / ゴースト探索）の動作保証規約 |
| [ドキュメント参照の解決規約.md](./ドキュメント参照の解決規約.md)                                                     | 4. ドキュメント参照の解決規約                             |
| [ローカル接続プロトコル（adapter-interface）.md](./ローカル接続プロトコル（adapter-interface）.md)                   | 2. ローカル接続プロトコル（Adapter Interface）            |
| [責務の明確な分離（公開仕様-vs-ローカルファイル）.md](./責務の明確な分離（公開仕様-vs-ローカルファイル）.md)         | 1. 責務の明確な分離（公開仕様 vs ローカルファイル）       |
