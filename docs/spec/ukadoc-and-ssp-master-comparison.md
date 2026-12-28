# UKADOC Spec & SSP ヘルプ 総合対照マスター仕様書 (Master Comparison)

- **参照公式ドキュメント**:
  - [ukadoc-spec](https://ukatech.shillest.net/ukadoc-spec/) ([GitHub](https://github.com/ukatech/ukadoc-spec)) — 伺か公式仕様書（コア仕様・イベント・記述子・さくらスクリプト）
  - [ukadoc-ssp](https://ukatech.shillest.net/ukadoc-ssp/) ([GitHub](https://github.com/ukatech/ukadoc-ssp)) — SSP の使い方ヘルプ（設定・機能・ハウツー・開発者向け情報）
- **原著作者クレジット・ライセンス**: **UKADOC project**（[クリエイティブ・コモンズ 表示 4.0 国際（CC BY 4.0）](https://creativecommons.org/licenses/by/4.0/deed.ja)）。SSP 本体の著作権は C.Ponapalt / DOIchan!（フリーウェア、[SSP の基本情報](https://github.com/ukatech/ukadoc-ssp/blob/main/about/ssp.md)）。本ドキュメントは上記公式ドキュメントの項目を基に Nanai Android Mascot 側の実装状況を対照・追記したものです。
- **管理・検証規定**: [厳密コード検証システム規定 (Strict Code Verification Protocol)](../doc/developer/release-and-ops/strict-code-verification-system.md)

本ドキュメントは、公式 **ukadoc-spec** と標準ベースウェア **ukadoc-ssp** の双方の仕様項目を対照させ、Nanai Android Mascot における実装状況と対応方針を網羅的に比較・記録するマスター対照表である。

---

## 1. コア仕様・プロトコル対照 (`ukadoc-spec` vs `ukadoc-ssp`)

| 分類領域                     | ukadoc-spec 対応モジュール                         | ukadoc-ssp 関連項目                                          | Nanai 実装・対応状況                                                                                              |
| :--------------------------- | :------------------------------------------------- | :----------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------- |
| **SHIORI プロトコル**        | `list/shiori-event/`, `spec/`                      | 設定・接続関連                                               | **✅ 100% 対応済** (SHIORI 3.0 / 2.x リクエスト・レスポンス・イベント発火)                                        |
| **SSTP 通信**                | `list/sakura-script/event/`                        | SSPメッセンジャ (`sspim/`)                                   | **✅ 完全対応済** (`SEND`, `EXECUTE`, `GIVE`, `COMMUNICATE`, `NOTIFY`, Keep-Alive)                                |
| **さくらスクリプト**         | `list/sakura-script/` (balloon-text, choice, etc.) | 各種コマンドタグ                                             | **✅ 96% 対応済** (Rust 統一パーサー `crates/nam-wasm/src/sakura/sakura_script/mod.rs`, `crates/nam-engine/src/script`) |
| **サーフィス・シェル**       | `descript/shell/`, `spec/surfaces/`                | 設定：表示 (`config/disp.md`)                                | **✅ 完全対応済** (Seriko アニメーション、CollisionEx、メニュービットマップ)                                      |
| **ネットワーク更新**         | `descript/install/`, `list/sakura-script/misc/`    | 接続設定 (`config/conn2.md`), ハウツー (`howto/headline.md`) | **✅ 完全対応済** (`updates.txt`, `updates2.dau`, RSS/Atom ヘッドラインフィードパーサ)                            |
| **カレンダー・スケジュール** | `list/shiori-event/calendar/`                      | 機能：カレンダー (`functions/calendar/`)                     | **✅ 完全対応済** (永続スケジュール管理 `schedules.json`, イベント通知)                                           |
| **音声機能 (TTS/音声認識)**  | -                                                  | 機能：音声認識・合成 (`functions/speech-*.md`)               | **✅ 対応済** (`DictationManager` による Web Speech API 連携)                                                     |

---

## 2. 開発者ツール・拡張仕様対照

| 領域                       | ukadoc-spec 該当部分                        | ukadoc-ssp 該当部分                                          | Nanai 実装・対応方針                                 |
| :------------------------- | :------------------------------------------ | :----------------------------------------------------------- | :--------------------------------------------------- |
| **着せ替え**               | `descript/shell-surfaces/`                  | 開発者：着せ替え (`dev/bind.md`)                             | **✅ 対応済** (`surfaces.txt` パーサとレイヤー合成)  |
| **アーカイブ (NAR)**       | `descript/install/`                         | 開発者：NAR作成 (`dev/nar.md`)                               | **✅ 対応済** (NAR アーカイブ展開・VFS 解決)         |
| **オーナードローメニュー** | `list/shiori-resource/ownerdraw-item-name/` | 拡張仕様：メニュービットマップ (`extra-spec/menu-bitmap.md`) | **✅ 対応済** (カスタムテーマ・ビットマップ背景適用) |
