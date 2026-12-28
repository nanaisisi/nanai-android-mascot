# SSP フォントサイズ・96 DPI 換算・インライン要素サイズ仕様

- **公式参照**: [ukadoc-spec: バルーン descript.txt (`font.height`)](https://ukatech.shillest.net/ukadoc-spec/descript/balloon/descript-txt/font.height/) / [ukadoc-spec: さくらスクリプト (`\f`)](https://ukatech.shillest.net/ukadoc-spec/list/sakura-script/)

SSP (Sakura Script Player) におけるバルーン・メニューのフォントサイズ単位系（Windows GDI 96 DPI 基準）およびインライン要素のサイズ追従仕様を定める。

---

## 1. 単位系と 96 DPI 換算の数理的根拠

伺か（Materia / CROW / SSP）における `descript.txt` のフォント高さ指定は、Windows GDI の `LOGFONT` 構造体（`lfHeight`）および標準 96 DPI（100% スケーリング）画面を基準とした **ピクセル（px）単位** である（ポイント単位ではない）。

1 インチ = 72 ポイント (pt) = 96 ピクセル (px)（96 DPI 環境）より、ポイントとピクセルの対応関係は次の通りとなる。

$$\text{ピクセルサイズ (px)} = \text{round}\left(\text{ポイントサイズ (pt)} \times \frac{96}{72}\right) = \text{round}\left(\text{pt} \times \frac{4}{3}\right)$$

Windows UI の標準サイズである **9 pt** を換算すると：

$$9\text{ pt} \times \frac{96}{72} = 12\text{ px}$$

となり、UKADOC 公式規格における `font.height` の既定値 **`12`**（px）と一致する。

---

## 2. バルーン・メニュー・さくらスクリプトのフォント高さ規定

| プロパティ / タグ | 定義元 | 単位 | 既定値 | 補足 |
| :--- | :--- | :--- | :--- | :--- |
| **`font.height`** | バルーン `descript.txt` / 個別 `balloons*s.txt` / `balloonk*s.txt` | px | `12`（9 pt 相当） | バルーン本文の基本フォント高さ（`descript.txt` に `font.size` プロパティは存在しない） |
| **`number.font.height`** | バルーン `descript.txt` 等 | px | `10` | バルーン数値表示領域のフォント高さ |
| **`sstpmessage.font.height`** | バルーン `descript.txt` 等 | px | `7` | SSTP メッセージ表示領域のフォント高さ |
| **`menu.font.height`** | シェル `descript.txt` | px | `12`（9 pt 相当） | オーナードローメニューの項目フォント高さ |
| **`\f[height,N]`** | さくらスクリプト | px / 相対 / `%` | バルーン既定値 | 発話中の動的変更（絶対 px・`+N` / `-N`・`N%`・`default`） |

### 個別指定ファイルの上書き優先順位

バルーン設定は `ukadoc-spec` 準拠の 3 層優先順位（個別バルーン設定ファイル `balloons*s.txt` / `balloonk*s.txt` ＞ `descript.txt` ＞ 既定値 `12px`）で解決される。

---

## 3. インライン要素のサイズ追従ルール

SSP のバルーン描画において、本文中に流し込まれる選択肢およびインライン画像は現在行のフォントサイズ・行高へ追従してレイアウトされる。

1. **インライン画像 (`\_b[path,inline,...]`)**:
   - `inline` モード時はテキスト流し込み要素として配置され、本文の行高・ベースライン中央付近に揃えて表示される。
2. **バルーン内選択肢 (`\q[...]` / `\__q[...]`)**:
   - 現在の本文フォントサイズおよび `\f[height,...]` による動的サイズ変更に追従して描画される。
