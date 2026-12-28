# SSP 互換仕様体系リファレンス概要

- **公式仕様書（伺か標準）**: [UKADOC Spec (`ukatech/ukadoc-spec`)](https://ukatech.shillest.net/ukadoc-spec/) — 原著作者クレジット: UKADOC project（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)）
- **公式ヘルプ（SSP の使い方ヘルプ）**: [ukadoc-ssp (`ukatech/ukadoc-ssp`)](https://ukatech.shillest.net/ukadoc-ssp/) — 原著作者クレジット: UKADOC project（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)）
- **SSP 配布元・本体扱い**: [SSP BUGTRAQ](https://ssp.shillest.net/) / [SSP の基本情報](https://github.com/ukatech/ukadoc-ssp/blob/main/about/ssp.md) — 著作権: C.Ponapalt / DOIchan!（フリーウェア）
- **参照基準**: SSP 2.9.x 世代（`ukadoc-spec` / `ukadoc-ssp` 最新準拠）

SSP (Sakura Script Player) の主要機能体系（右クリックメニュー・機能サブメニュー・本体設定・主要プロトコル）の全体マップと一次資料への参照をまとめる。

---

## 1. 全体機能マップ

```mermaid
flowchart TD
    SSP["SSP 2.9.x 仕様体系"] --> RClick["1. 右クリックメニュー / 操作系"]
    SSP --> Func["2. 機能 (Functions) / 内蔵ツール"]
    SSP --> Config["3. 本体設定 (Configuration)"]
    SSP --> Proto["4. SHIORI 3.0 / SSTP / FMO"]
    SSP --> Dev["5. 開発者向け支援ツール"]

    RClick --> M1["おすすめ / ポータル"]
    RClick --> M2["ゴースト・シェル・バルーン切替"]
    RClick --> M3["着せ替え / シェル倍率"]
    RClick --> M4["アイコン化 / 終了"]

    Func --> F1["エクスプローラ / バックログ"]
    Func --> F2["カレンダ / スケジュール / メールチェック"]
    Func --> F3["音声合成 / 音声認識"]
    Func --> F4["位置初期化 / キャッシュ開放"]

    Config --> C1["一般・ゴースト・表示・喋り"]
    Config --> C2["接続・POP・国際化・音声"]
    Config --> C3["開発 / その他"]

    Proto --> E1["OnBoot / OnClose / 切替系"]
    Proto --> E2["OnMouseClick / OnMouseMove"]
    Proto --> E3["OnSecondChange / OnMinuteChange"]
```

---

## 2. 標準右クリックメニューの主要構成

SSP の標準オーナードロー右クリックメニューにおける主要項目と対応する SHIORI イベント・機能の対応関係は以下の通り。

| カテゴリ | 主なメニュー項目 | 対応する主な SHIORI イベント / 規格 |
| :--- | :--- | :--- |
| **会話・情報取得** | 前回と同じ話を繰り返す / 自動会話 / メールチェック / ヘッドライン・RSS | `OnBIFFBegin` / `OnBIFFComplete` / ヘッドラインセンサ |
| **外見・構成切替** | 着せ替え / シェル切替 / ゴースト切替 / バルーン切替 / シェル倍率 | `OnDressupChanged` / `OnShellChanging` / `OnGhostChanging` / `OnBalloonChange` |
| **機能・管理** | 機能（エクスプローラ・バックログ・位置初期化等） / ネットワーク更新 / ファイルからインストール / アンインストール | `OnUpdateBegin` / `OnInstallBegin` / `OnVanishSelected` |
| **情報・設定・終了** | 情報 / リードミー / 本体設定 / 終了 / 全て終了 | `OnClose` / `OnCloseAll` |

---

## 3. 「機能 (Functions)」サブメニューの代表項目

- **エクスプローラ (`Ctrl+E`)**: ゴースト・シェル・バルーン・プラグイン等の一覧管理（補足: [explorer.md](../external-specs/explorer.md)）。
- **会話ログ / バックログ (`Ctrl+B`)**: 過去の発話履歴の閲覧。
- **ゴースト再読み込み / 動作情報再読み込み**: 辞書・設定・サーフィスの再読み込み。
- **シェル位置初期化 (`Ctrl+Shift+F12`) / バルーン位置初期化 (`Ctrl+Shift+F10`)**: ウィンドウ位置のリセット（補足: [window-snap.md](../external-specs/window-snap.md)）。
- **バルーンを消す (`Ctrl+Shift+Del`)**: 表示中バルーンの即時消去。
- **開発者用ツール**: スクリプトログ（`Ctrl+L`）、開発用パレット（`Ctrl+Shift+D`）、ゴーストキャッシュ開放。

---

## 4. 本体設定 (Configuration) の主要カテゴリ

- **一般**: 開発者機能、自動起動、トレイアイコン挙動、国際化・文字コード。
- **ゴースト**: 会話頻度（おしゃべり度）、重複回避、複数起動・キャッシュ管理。
- **表示**: 透過・拡縮補間、最前面表示、マルチモニター・スナップ設定。
- **喋り / バルーン**: 文字送り速度、フォント、行間、自動消去時間。
- **接続 / POP / プロキシ**: ネットワーク更新、メールチェック、RSS/ヘッドライン、SSTP 待ち受け。
- **開発 / その他**: エラーログ・Notice 通知レベル、未定義サーフィス扱い、タイムマシン・外部ツール連携。

---

## 5. 一次資料・関連仕様リンク

| 規格 | 一次資料（公式） | ライセンス |
| :--- | :--- | :--- |
| **SHIORI/3.0** | [ukadoc-spec: SHIORI/3.0](https://ukatech.shillest.net/ukadoc-spec/spec/shiori3/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja) (UKADOC project) |
| **DLL 仕様** | [ukadoc-spec: DLL](https://ukatech.shillest.net/ukadoc-spec/spec/dll/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja) (UKADOC project) |
| **FMO / Mutex** | [ukadoc-spec: FMO・Mutex](https://ukatech.shillest.net/ukadoc-spec/spec/fmo-mutex/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja) (UKADOC project) |
| **PLUGIN** | [ukadoc-spec: PLUGIN](https://ukatech.shillest.net/ukadoc-spec/spec/plugin/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja) (UKADOC project) |
| **さくらスクリプト** | [ukadoc-spec: さくらスクリプト](https://ukatech.shillest.net/ukadoc-spec/list/sakura-script/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja) (UKADOC project) |
| **surfaces.txt** | [ukadoc-spec: surfaces.txt](https://ukatech.shillest.net/ukadoc-spec/descript/shell-surfaces/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja) (UKADOC project) |
| **バルーン / シェル `descript.txt`** | [ukadoc-spec: descript](https://ukatech.shillest.net/ukadoc-spec/descript/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja) (UKADOC project) |
| **SSP の使い方ヘルプ（起動オプション・機能等）** | [ukadoc-ssp](https://ukatech.shillest.net/ukadoc-ssp/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja) (UKADOC project) |
| **里々 (SATORI)** | [ukatech/satori-docs](https://ukatech.shillest.net/satori-docs/) | BSD 2-Clause (Kusigahama Yagi / SEIBIHAN) |
| **YAYA** | [YAYA-shiori/yaya-docs](https://yaya-shiori.github.io/yaya-docs/) | The Unlicense / Public Domain |
| **華和梨 (KAWARI)** | [ukatech/kawari-docs](https://ukatech.shillest.net/kawari-docs/) | BSD 2-Clause (KAWARI Development Team) |
