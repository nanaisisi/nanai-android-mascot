# SSP 操作系・メニュー規格対応仕様 (SSP Menu & Interaction Compliance)

- **言及規格の元ドキュメント・権利者・ライセンス**:
  - **SSP 拡張仕様 / メニュー規格**: [ukatech/ukadoc-ssp](https://github.com/ukatech/ukadoc-ssp) / [SSP BUG-SLIK-PRACTICE](http://ssp.shillest.net/) - © UKADOC project (CC BY 4.0) / © PONapook 氏
  - **バルーン仕様 (Balloon)**: [ukadoc-spec: balloon](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **伺か標準仕様 / ゴースト / シェル**: [ukatech/ukadoc-spec (UKADOC project)](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)

Nanai Android Mascot における「SSP 互換右クリックメニュー（オーナードローメニュー）」および操作系規格への個別対応仕様です。

## 1. 概要と対応度

- **規格**: SSP 2.x 右クリックメニュー仕様、操作系体系
- **対応度**: **90%**
- **主要実装ファイル**:
  - `../../../ui/menu-iframe.html`: 伺か標準階層メニュー独立UI（iframe隔離）
  - `ui/css/context-menu.css`, `ui/css/submenu-window.css`: レトロ＋モダン融合のメニュー装飾
  - `../../../ui/ts/ui/menu/submenu.ts`: 独立サブメニュー制御
  - `../../../ui/ts/core/app-actions.ts`: シェル・バルーン倍率変倍およびアクション処理

---

## 2. メニュー項目別対応状況

| メニュー項目              | アクセスキー | 対応状況  | Nanai 実装仕様 / モバイル適応                                                     |
| :------------------------ | :----------: | :-------: | :-------------------------------------------------------------------------------- |
| **おすすめ**              |      R       | ✅ 対応済 | ゴースト定義URL または モーダル内推奨リンク表示                                   |
| **ポータルサイト**        |      T       | ✅ 対応済 | 作者サイト/配布サイトを外部ブラウザで開く                                         |
| **ネットワーク更新**      |      U       | ✅ 対応済 | updates2.dau/updates.txt 差分取得パイプライン完備、ファイル単位の進捗イベント送信 |
| **更新チェックのみ**      |      C       | ✅ 対応済 | OnUpdateCheckComplete / OnUpdateCheckFailure 発火（チェックのみ実行）             |
| **ヘッドライン/ニュース** |      H       | ✅ 対応済 | `OnHeadline` イベント発火・トースト通知                                           |
| **プラグイン**            |      P       | ✅ 対応済 | プラグイン管理モーダル表示                                                        |
| **メールチェック**        |      M       | ✅ 対応済 | POP3/IMAP アカウント照合および OnBIFFBegin/Complete イベント発火                  |
| **シェル倍率**            |      S       | ✅ 対応済 | 50% / 75% / 100% / 125% / 150% / 200% の即時切替                                  |
| **バルーン倍率**          |      B       | ✅ 対応済 | 50% / 75% / 100% / 125% / 150% / 200% の即時切替 (CSS Transform)                  |
| **設定**                  |      O       | ✅ 対応済 | モダンタブ形式の設定モーダル展開                                                  |
| **ゴースト切り替え**      |      G       | ✅ 対応済 | インストール済みゴーストを動的探索しサブメニュー／モーダル展開                    |
| **シェル / 着せ替え**     |    S / C     | ✅ 対応済 | シェル切替サブメニュー、パーツトグル (mustselect 排他対応)                        |
| **バルーン**              |      B       | ✅ 対応済 | バルーンテーマ選択サブメニュー                                                    |
| **情報**                  |      A       | ✅ 対応済 | アプリバージョン & クレジットモーダル表示                                         |
| **アイコン化**            |      I       | ✅ 対応済 | 最小化 / 画面端スナップ（ドッキング退避）                                         |
| **終了**                  |      W       | ✅ 対応済 | 対象ゴーストのクローズシーケンス (`OnClose`)                                      |
| **全て終了**              |      X       | ✅ 対応済 | アプリケーションの完全シャットダウン                                              |

---

## 3. インタラクション & ドッキング機能

- **画面端ドッキング（スナップ退避）**: 画面端（左端/右端）へのドラッグ・スワイプでキャラクターを半透明のタブとして退避。
- **ワンタップ復帰**: 退避タブをタップすることで瞬時に元の位置・表示状態へ復帰。
- **iframe 隔離メニュー**: メイン画面とメニューを iframe + postMessage で分離し、堅牢性とスタイル干渉防止を両立。
