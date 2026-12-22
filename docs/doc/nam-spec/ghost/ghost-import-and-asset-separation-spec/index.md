# ゴースト取り込み機能・アセット分離・ハードコード廃止仕様書

- **規格**: `ghost-import-and-asset-separation-spec` ([index.md](./index.md))
- **検索語**: extract_ghost_archive_from_reader
- **対応状況**: ✅ 実装済

- **言及規格の元ドキュメント・権利者・ライセンス**:
  - **SHIORI 仕様 / 各種サブシステム**:
    - **SHIORI/3.0 規格**: [ukadoc-spec: shiori3](https://ukatech.shillest.net/ukadoc-spec/spec_shiori3.html) - © UKADOC project (CC BY 4.0)
    - **里々 (SATORI)**: [ukatech/satori-docs](https://ukatech.shillest.net/satori-docs/) - © Kusigahama Yagi / SEIBIHAN (BSD 2-Clause License)
    - **YAYA**: [YAYA-shiori/yaya-docs](https://yaya-shiori.github.io/yaya-docs/) - (The Unlicense / Public Domain)
    - **華和梨 (KAWARI)**: [ukatech/kawari-docs](https://ukatech.shillest.net/kawari-docs/) - © KAWARI Development Team (BSD 2-Clause License)
  - **SSP 拡張仕様 / メニュー規格**: [ukatech/ukadoc-ssp](https://github.com/ukatech/ukadoc-ssp) / [SSP BUG-SLIK-PRACTICE](http://ssp.shillest.net/) - © UKADOC project (CC BY 4.0) / © PONapook 氏
  - **さくらスクリプト (Sakura Script)**: [ukadoc-spec: さくらスクリプト](https://ukatech.shillest.net/ukadoc-spec/list_sakura_script.html) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **バルーン仕様 (Balloon)**: [ukadoc-spec: balloon](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **伺か標準仕様 / ゴースト / シェル**: [ukatech/ukadoc-spec (UKADOC project)](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **surfaces.txt / アニメーション合成 / 当たり判定**: [ukadoc-spec: surfaces.txt](https://ukatech.shillest.net/ukadoc-spec/descript_shell_surfaces.html) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)

> **ステータス**: 確定 (Approved)  
> **対象バージョン**: Nanai Android Mascot v0.2.0+  
> **関連仕様書**:
>
> - [standard-ghost-spec](../standard-ghost-spec/index.md)
> - [shiori-integration](../../shiori-script/shiori-integration/index.md)
> - [encoding-and-vfs-spec](../../platform/encoding-and-vfs-spec/index.md)

---

## ドキュメント一覧

| ファイル                                                                                             | セクション / タイトル                           |
| :--------------------------------------------------------------------------------------------------- | :---------------------------------------------- |
| [アセット分離と-git-除外仕様.md](./アセット分離と-git-除外仕様.md)                                   | 2. アセット分離と Git 除外仕様                  |
| [ゴースト取り込み機能（インストーラー）仕様.md](./ゴースト取り込み機能（インストーラー）仕様.md)     | 4. ゴースト取り込み機能（インストーラー）仕様   |
| [埋め込みコード（ハードコード）の完全廃止仕様.md](./埋め込みコード（ハードコード）の完全廃止仕様.md) | 3. 埋め込みコード（ハードコード）の完全廃止仕様 |
| [実装ロードマップ.md](./実装ロードマップ.md)                                                         | 5. 実装ロードマップ                             |
| [実装箇所.md](./実装箇所.md)                                                                         | 実装箇所                                        |
| [背景と課題.md](./背景と課題.md)                                                                     | 1. 背景と課題                                   |
