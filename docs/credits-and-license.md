# 権利表記・著作権・ライセンス (Credits & License)

本プロジェクトおよびドキュメント群で使用されている固有名詞、規格、関連技術、ソフトウェア名称等の権利表記およびライセンス情報です。

> [!IMPORTANT]
> **著作権・ライセンスに関するご意見・ご指摘の募集**:  
> 著作権表示・ライセンス条項の遵守・サードパーティおよび伺か関連規格のクレジット表記について、ご意見・ご指摘を投げていただけると楽しく読めるので歓迎しております。表記の誤り・不足・改善点などがありましたら、[GitHub Issues](https://github.com/nanaisisi/nanai-android-mascot/issues) または [Discussions](https://github.com/nanaisisi/nanai-android-mascot/discussions) へ気楽にお寄せください（なお、確認できるか・対応できるかはお約束できません）。

---

## 1. 本プロジェクトのライセンス

- **Nanai Android Mascot**
  - ソースコードおよびドキュメント: デュアルライセンス（[MIT License](../LICENSE-MIT) / [Apache License 2.0](../LICENSE-APACHE)）
  - © 2025-2026 nanaisisi / Nanai Android Mascot Project Contributors

---

## 2. 組み込み SHIORI エンジン（C++ 実装）

| エンジン                     | 権利者 / 開発元            | ライセンス           | ライセンス原文                                                |
| ---------------------------- | -------------------------- | -------------------- | ------------------------------------------------------------- |
| **YAYA (`yaya-shiori`)**     | 整備班 (SEIBIHAN)          | BSD 3-Clause License | [cpp/yaya-shiori/LICENSE](../cpp/yaya-shiori/LICENSE)         |
| **里々 (`satoriya-shiori`)** | Kusigahama Yagi / SEIBIHAN | BSD 2-Clause License | [cpp/satoriya-shiori/LICENSE](../cpp/satoriya-shiori/LICENSE) |
| **華和梨 (`kawari`)**        | KAWARI Development Team    | BSD 2-Clause License | [cpp/kawari/LICENSE](../cpp/kawari/LICENSE)                   |

---

## 3. 「伺か」関連規格・ベースウェア・技術用語

本プロジェクトのドキュメントおよび仕様書で言及・準拠している用語・規格の権利者および参照情報です。

| 用語・規格・ソフトウェア                      | 権利者 / 開発元 / 提唱者                     | ライセンス / 権利形態                                                                            | 概要・備考                                                                                                                 |
| --------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| **伺か標準仕様 / SSP 拡張仕様**               | UKADOC project / Ukagaka Tech Team (ukatech) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)                                 | [ukatech/ukadoc-spec](https://github.com/ukatech/ukadoc-spec), [ukatech/ukadoc-ssp](https://github.com/ukatech/ukadoc-ssp) |
| **さくらスクリプト (Sakura Script)**          | UKADOC project / Ukagaka Tech Team           | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)                                 | 発話・動作を制御する制御構文仕様                                                                                           |
| **surfaces.txt / アニメーション・当たり判定** | UKADOC project / Ukagaka Tech Team           | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)                                 | サーフィス定義・アニメーション合成・当たり判定仕様                                                                         |
| **バルーン仕様 (Balloon)**                    | UKADOC project / Ukagaka Tech Team           | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)                                 | `descript.txt` / 吹き出しスキン仕様                                                                                        |
| **SSTP (Sakura Script Transfer Protocol)**    | UKADOC project / Ukagaka Tech Team           | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)                                 | プロトコル規格（1.1〜1.4, DirectSSTP）                                                                                     |
| **SHIORI/3.0 / SAORI / PLUGIN**               | UKADOC project / Ukagaka Tech Team           | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)                                 | モジュール拡張・DLLインターフェース規格                                                                                    |
| **里々 (SATORI) 公式マニュアル・仕様書**      | Kusigahama Yagi / SEIBIHAN                   | [BSD 2-Clause License](https://github.com/ukatech/satori-docs/blob/main/LICENSE)                 | [ukatech/satori-docs](https://github.com/ukatech/satori-docs)                                                              |
| **YAYA 公式マニュアル・仕様書**               | YAYA-shiori / コミュニティ有志               | [The Unlicense](https://github.com/YAYA-shiori/yaya-docs/blob/main/LICENSE) (パブリックドメイン) | [YAYA-shiori/yaya-docs](https://github.com/YAYA-shiori/yaya-docs)                                                          |
| **華和梨 (KAWARI) 公式マニュアル・仕様書**    | KAWARI Development Team                      | [BSD 2-Clause License](https://github.com/ukatech/kawari-docs/blob/main/LICENSE)                 | [ukatech/kawari-docs](https://github.com/ukatech/kawari-docs)                                                              |
| **SSP (Sakura Script Player)**               | C.Ponapalt / DOIchan! / SSP開発チーム                  | フリーウェア公開仕様（開発参照自由）                                                             | Windows向け伺かベースウェア実装。拡張メニュー・機能の標準                                                                  |

---

## 4. オープンソース技術・フレームワーク・プラットフォーム

ドキュメント内で言及しているフレームワーク、ライブラリ、プラットフォームの商標および著作権情報です。

- **Rust**
  - Copyright © Rust Project Developers.
  - Rustのロゴおよび商標は Mozilla Foundation および Rust Foundation に帰属します。
- **Tauri**
  - Copyright © Tauri Programme within the Commons Conservancy.
  - MIT / Apache 2.0 ライセンス。
- **Android**
  - Android は Google LLC の商標です。
  - Android ロボットは Google が作成および提供している作品から複製または変更されたものであり、Creative Commons 3.0 Attribution ライセンスに記載された条件に従って使用されています。
- **Windows**
  - Windows は米国 Microsoft Corporation の米国およびその他の国における登録商標または商標です。
- **WebAssembly (Wasm)**
  - WebAssembly は W3C (World Wide Web Consortium) の登録商標です。

---

## 5. 商標・権利に関する免責事項

- 本ドキュメントに記載されている会社名、製品名、規格名、ロゴ等は、それぞれ各社または権利者の商標または登録商標です。
- 本文中では、便宜上 `™`、`®`、`©` などの記号を省略して表記している場合があります。
- 本プロジェクトは、上記権利者および公式団体と直接の提携、承認、スポンサーシップの関係にあるものではありません。
