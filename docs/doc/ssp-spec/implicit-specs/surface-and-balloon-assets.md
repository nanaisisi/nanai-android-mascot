# サーフェス透過 (`seriko.use_self_alpha`)・バルーン矢印 (`arrow.filename`) 補足仕様

- **公式参照**:
  - [ukadoc-spec: `seriko.use_self_alpha`](https://ukatech.shillest.net/ukadoc-spec/descript/shell/descript-txt/seriko.use_self_alpha/)
  - [ukadoc-spec: `arrow.filename`](https://ukatech.shillest.net/ukadoc-spec/descript/balloon/balloonsoption/arrow.filename/)
  - [ukadoc-spec: バルーン個別指定の上書き規則 (`caption_override`)](https://ukatech.shillest.net/ukadoc-spec/descript/balloon/balloonsoption/caption_override/)

SSP の描画実装において互換性上の落とし穴になりやすい 2 つの公式プロパティの挙動を補足整理する。

---

## 1. サーフェス自己アルファ透過 (`seriko.use_self_alpha`)

- **定義場所**: シェルの `descript.txt`
- **指定例**: `seriko.use_self_alpha,1`
- **挙動**:
  - `1` が指定されている場合、左上 1 ピクセルによるカラーキー透過処理や `.pna` マスク合成ではなく、32bit PNG 等の画像自体が持つアルファチャンネルを直接透過情報として描画する。
  - `surfaces.txt` の `asis` 等の合成メソッドでは、新規レイヤー側の透過（透過色・`.pna`・`seriko.use_self_alpha` による画像アルファ）の扱いが通常の `overlay` と異なるため注意が必要。

---

## 2. スクロール矢印アセット展開 (`arrow.filename`)

- **定義場所**: バルーンの `descript.txt` または個別バルーン設定ファイル（`balloons*s.txt` / `balloonk*s.txt`）
- **指定例**: `arrow.filename,arrow`
- **挙動**:
  - 接頭辞（例: `arrow`）を指定すると、上矢印 `<prefix>0`（例: `arrow0.png`）および下矢印 `<prefix>1`（例: `arrow1.png`）を自動的に解決・読み込む。
  - 位置は対応する `arrow0.x` / `arrow0.y`、`arrow1.x` / `arrow1.y` に従う。
- **個別指定での注意点 (`caption_override`)**:
  - `arrow.filename` などの `*.filename` 設定は、`descript.txt` に書いた名前が個別指定（`balloons*s.txt` / `balloonk*s.txt`）へそのまま継承されない。
  - 個別指定に書かれていない場合は画像ごとの既定名（相方側なら `arrowk` 等）で探索し、その画像が存在しない場合にのみ `descript.txt` で指定された名前の画像へフォールバックする。
