# NAM 内部設計仕様目次 (`doc/nam-spec/`)

`docs/doc/nam-spec/` 配下の Nanai Android Mascot 内部仕様・独自仕様の目次です。全体目次は [docs/doc/index.md](../index.md) を参照してください。

---

## サブディレクトリ一覧

| ディレクトリ     | 役割・対象範囲                                                                                                                    | 目次                                               |
| :--------------- | :-------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------- |
| `ghost/`         | ゴースト本体データ構造、`mock_nanai` 標準ゴースト、`.nar` 取り込み・アセット分離、`surfaces.txt` 描画・当たり判定、互換性ギャップ | [ghost/index.md](./ghost/index.md)                 |
| `shiori-script/` | SHIORI DLL/WASM 組み込み統合、読み込みフォールバック階層、さくらスクリプト構文解析・バルーン文字送り再生                          | [shiori-script/index.md](./shiori-script/index.md) |
| `ui/`            | コンテキストメニュー、サブメニューウィンドウ、シェルメニュー画像、サムネイル、サーフェス合成計画 (`CompositionPlan`) 連携         | [ui/index.md](./ui/index.md)                       |
| `platform/`      | 文字コード変換 (`Shift_JIS` ↔ `UTF-8`)、仮想ファイルシステム (VFS)、Android オーバーレイ・常駐サービス、WASM / JS 拡張基盤        | [platform/index.md](./platform/index.md)           |

---

## 1. ゴースト・サーフェス ([`ghost/`](./ghost/index.md))

ゴースト本体のデータ構造、`mock_nanai` 標準ゴースト、`.nar` 取り込み・アセット分離、`surfaces.txt` 描画・当たり判定、互換性ギャップなど **キャラクター定義と表示仕様** を扱うディレクトリです。

| 仕様                                                                                              | 概要                                                           |
| :------------------------------------------------------------------------------------------------ | :------------------------------------------------------------- |
| [standard-ghost-spec](./ghost/standard-ghost-spec/index.md)                                       | 公式サンプルキャラクター仕様（`mock_nanai`）                   |
| [surface-and-subchar-spec](./ghost/surface-and-subchar-spec/index.md)                             | 表情差分・サーフェス描画およびサブキャラクター（`\1`）対応仕様 |
| [surfaces-and-collision-spec](./ghost/surfaces-and-collision-spec/index.md)                       | `surfaces.txt` アニメーション合成・当たり判定仕様              |
| [ghost-import-and-asset-separation-spec](./ghost/ghost-import-and-asset-separation-spec/index.md) | `.nar` 取り込みおよびアセット分離仕様                          |
| [ghost-compatibility-gap-and-roadmap](./ghost/ghost-compatibility-gap-and-roadmap/index.md)       | 伺かゴースト互換性ギャップ分析・ロードマップ仕様               |

---

## 2. SHIORI・さくらスクリプト ([`shiori-script/`](./shiori-script/index.md))

SHIORI DLL/WASM の組み込み統合、読み込みフォールバック階層、さくらスクリプトの構文解析・バルーン文字送り再生など **対話エンジンとスクリプト制御仕様** を扱うディレクトリです。

| 仕様                                                                                        | 概要                                                           |
| :------------------------------------------------------------------------------------------ | :------------------------------------------------------------- |
| [shiori-integration](./shiori-script/shiori-integration/index.md)                           | SHIORI 組み込み統合技術仕様                                    |
| [plugin-and-shiori-fallback-spec](./shiori-script/plugin-and-shiori-fallback-spec/index.md) | プラグイン・SHIORI・SAORI 読み込みおよびフォールバック階層仕様 |
| [sakura-script-and-balloon-spec](./shiori-script/sakura-script-and-balloon-spec/index.md)   | さくらスクリプトパーサー・バルーン文字送り仕様                 |

---

## 3. UI・メニュー・描画合成 ([`ui/`](./ui/index.md))

コンテキストメニュー・サブメニューウィンドウ・シェルメニュー画像・サムネイル・サーフェス合成計画 (`CompositionPlan`) 連携など **アプリ UI と描画合成インターフェース仕様** を扱うディレクトリです。

| 仕様                                                                                 | 概要                                             |
| :----------------------------------------------------------------------------------- | :----------------------------------------------- |
| [context-menu-spec](./ui/context-menu-spec/index.md)                                 | コンテキストメニュー・フライアウト展開仕様       |
| [submenu-window-spec](./ui/submenu-window-spec/index.md)                             | サブメニューウィンドウ仕様                       |
| [shell-menu-pictures-spec](./ui/shell-menu-pictures-spec/index.md)                   | シェルメニュー画像および起動ステータスバナー仕様 |
| [shell-thumbnail-spec](./ui/shell-thumbnail-spec/index.md)                           | シェルサムネイル仕様                             |
| [ssp-compatibility-implementation-mapping.md](./ui/ssp-compatibility-implementation-mapping.md) | SSP 互換仕様に対する NAM 実装マッピング・設計方針 |
| [composition-plan-integration-spec](./ui/composition-plan-integration-spec/index.md) | サーフェス合成計画統合仕様                       |

---

## 4. プラットフォーム・VFS・WASM ([`platform/`](./platform/index.md))

文字コード変換 (`Shift_JIS` ↔ `UTF-8`)・仮想ファイルシステム (VFS)、Android システムオーバーレイ・`ForegroundService` 常駐、WASM 化・JS 拡張基盤など **OS 依存層・I/O・実行基盤仕様** を扱うディレクトリです。

| 仕様                                                                                     | 概要                                                                     |
| :--------------------------------------------------------------------------------------- | :----------------------------------------------------------------------- |
| [encoding-and-vfs-spec](./platform/encoding-and-vfs-spec/index.md)                       | 文字コード変換 (Shift_JIS ↔ UTF-8) および仮想ファイルシステム (VFS) 仕様 |
| [android-overlay-and-service-spec](./platform/android-overlay-and-service-spec/index.md) | Android システムオーバーレイおよび ForegroundService 常駐生存仕様        |
| [local-reference-and-test-spec](./platform/local-reference-and-test-spec/index.md)       | ローカル環境接続・外部参照アダプタ仕様（`local/`）                        |
| [startup-options](./platform/startup-options/index.md)                                   | `nam` 起動オプション・CLI 設計仕様                                       |
| [wasm-and-plugin-extensibility](./platform/wasm-and-plugin-extensibility/index.md)       | WASM 化指針および JavaScript 拡張システム仕様                            |

---

## 5. NAM 独自仕様（ルート直下）

特定の 1 サブシステムに収まらないアプリ横断の NAM 独自仕様を配置します。

| ファイル                                                                     | 区分     | 概要                                                       |
| :--------------------------------------------------------------------------- | :------- | :--------------------------------------------------------- |
| [android-unified-overlay.md](./android-unified-overlay.md)                   | 機能仕様 | Android 全キャラ単一ウインドウ統合表示（opt-in）           |
| [custom-features-summary.md](./custom-features-summary.md)                   | 横断まとめ | Nanai Android Mascot 独自機能まとめ一覧                  |
| [ssp-differences-and-custom-specs.md](./ssp-differences-and-custom-specs.md) | 横断一覧 | SSP との差異・`nam` 独自仕様および現ビルド制約の横断リスト |

---

> - 未決定の検討書（`windows-install-and-data-directory-study.md` 等）および要慎重検討文書は [proposals/index.md](../proposals/index.md) へ分離しました。
> - 過去の 15 並列互換実装計画シリーズ（`compatibility-implementation-plan/`）は [archive/index.md](../archive/index.md) へ退避しました。
