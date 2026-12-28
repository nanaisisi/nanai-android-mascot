# SSP オーナードローメニュー・背景画像仕様補足

- **公式参照**: [ukadoc-spec: シェル descript.txt](https://ukatech.shillest.net/ukadoc-spec/descript/shell/descript-txt/)

シェル（`shell/master/descript.txt` 等）で定義されるオーナードローメニュー用ビットマップ、配置、配色、フォント設定の仕様を整理する。

---

## 1. 背景・前景・サイドバー画像プロパティ

| プロパティ名 | 役割 | 補足 |
| :--- | :--- | :--- |
| `menu.background.bitmap.filename` | メニュー全体の背景画像ファイル名 | シェルディレクトリからの相対パス |
| `menu.foreground.bitmap.filename` | 選択項目（ハイライト）の前景画像ファイル名 | ホバー・選択中項目の描画に使用 |
| `menu.sidebar.bitmap.filename` | メニュー左端サイドバーの縦長画像ファイル名 | アスペクト比を維持して描画し、高さ不足分は端ピクセル延長または縦方向リピート等で補完する |
| `menu.background.alignment` | 背景画像の配置基準（`lefttop`, `righttop`, `leftbottom`, `rightbottom` 等） | 省略時は `lefttop` 系既定配置 |
| `menu.foreground.alignment` | 前景画像の配置基準 | 同上 |
| `menu.sidebar.alignment` | サイドバー画像の縦方向配置基準（`top`, `bottom` 等） | 省略時は `bottom` 基準が一般的 |

---

## 2. 背景色・文字色・フォントプロパティ

| プロパティ名 | 役割 | 補足 |
| :--- | :--- | :--- |
| `menu.background.color` | メニュー背景の塗りつぶし色 | `menu.background.color.r` / `.g` / `.b`（0〜255）での個別指定にも対応 |
| `menu.foreground.color` | 選択項目の背景・前景塗りつぶし色 | `menu.foreground.color.r` / `.g` / `.b` 個別指定にも対応 |
| `menu.background.font.color.r` / `.g` / `.b` | 非選択項目の文字色 (RGB 0〜255) | 通常状態の項目ラベル色 |
| `menu.foreground.font.color.r` / `.g` / `.b` | 選択中項目の文字色 (RGB 0〜255) | ハイライト状態の項目ラベル色 |
| `menu.separator.color.r` / `.g` / `.b` | 区切り線（セパレータ）の色 (RGB 0〜255) | — |
| `menu.disable.font.color.r` / `.g` / `.b` | 無効（グレーアウト）項目の文字色 (RGB 0〜255) | 既定値は `(背景色 × 2 + 通常文字色) ÷ 3` |
| `menu.font.name` / `menu.font.height` | メニューのフォント名および高さ（px 単位） | 単位換算の根拠は [font-and-dpi.md](../implicit-specs/font-and-dpi.md) を参照 |

---

## 3. オーナードロー適用条件の補足

- 背景画像・前景画像のいずれも存在しない場合でも、`menu.background.color` と `menu.foreground.color` の双方が指定されている場合はカスタム配色メニューとして描画される（`ukadoc-spec` の `note-1` 準拠）。
- サイドバー画像はコンテナ高さに合わせて無理に縦横非等倍引き伸ばしを行わず、元画像のアスペクト比を保持してレイアウトする。
