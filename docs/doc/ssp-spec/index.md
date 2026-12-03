# SSP 互換仕様目次 (`doc/ssp-spec/`)

`docs/doc/ssp-spec/` 配下の SSP 外部仕様・暗黙仕様ドキュメントの目次です。全体目次は [docs/doc/index.md](../index.md) を参照してください。

---

## サブディレクトリ一覧

| ディレクトリ      | 役割・対象範囲                                                                                                                 | 目次                                                 |
| :---------------- | :----------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------- |
| `external-specs/` | SSP 公式マニュアル・外部ツールから参照可能な仕様（エクスプローラ、メニュービットマップ、ウィンドウスナップ、ローカル検証環境） | [external-specs/index.md](./external-specs/index.md) |
| `implicit-specs/` | SSP の実装挙動・暗黙仕様（96 DPI 換算、フォントサイズフィット、Mutex/DLL 規約、統合互換リファレンス）                          | [implicit-specs/index.md](./implicit-specs/index.md) |

---

## 1. SSP 外部仕様 ([`external-specs/`](./external-specs/index.md))

| 仕様                                                                                     | 概要                                           |
| :--------------------------------------------------------------------------------------- | :--------------------------------------------- |
| [explorer](./external-specs/explorer/index.md)                                           | エクスプローラ機能仕様                         |
| [local-reference-and-test-spec](./external-specs/local-reference-and-test-spec/index.md) | ローカル外部仕様・試験環境（`local/`）連携仕様 |
| [menu-bitmap](./external-specs/menu-bitmap/index.md)                                     | オーナードローメニュー・背景画像仕様           |
| [startup-options](./external-specs/startup-options/index.md)                             | `nam` 起動オプション仕様 (`option.md` 互換)    |
| [window-snap](./external-specs/window-snap/index.md)                                     | ウィンドウ・スナップ機能および位置リセット仕様 |

---

## 2. SSP 暗黙仕様 ([`implicit-specs/`](./implicit-specs/index.md))

| 仕様                                                                                     | 概要                                                          |
| :--------------------------------------------------------------------------------------- | :------------------------------------------------------------ |
| [ssp-compatibility-reference](./implicit-specs/ssp-compatibility-reference/index.md)     | SSP 仕様ベース 統合互換リファレンスマニュアル                 |
| [ssp-font-and-ui-spec](./implicit-specs/ssp-font-and-ui-spec/index.md)                   | フォントサイズ・96 DPI 換算・インライン要素サイズフィット規格 |
| [ssp-master-compatibility-spec](./implicit-specs/ssp-master-compatibility-spec/index.md) | SSP 互換・暗黙規格統括マスター仕様                            |

---

## 3. 補足・推論仕様（ルート直下）

| ファイル                                                       | 概要                             |
| :------------------------------------------------------------- | :------------------------------- |
| [window-snap-inferred-spec.md](./window-snap-inferred-spec.md) | ウィンドウ・スナップ推論仕様メモ |
