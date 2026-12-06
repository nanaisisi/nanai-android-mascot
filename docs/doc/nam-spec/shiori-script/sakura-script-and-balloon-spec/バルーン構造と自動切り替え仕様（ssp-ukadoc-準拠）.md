# 5. バルーン構造と自動切り替え仕様（SSP / ukadoc 準拠）

伺か / SSP の標準仕様（ukadoc）に準拠し、バルーンおよびメニューの構造・振る舞いを以下の通り規定します。

### 5.1 バルーンアセット構成と定義

- **ディレクトリ配置**: `assets/balloon/{balloon_name}/`
- **構成ファイル**:
  - `descript.txt`: 文字色 (`font.color.r/g/b`)、フォントサイズ (`font.height`)、文字送り原点座標 (`origin.x/y`)、折り返し (`wordwrappoint.x/y`) 等のメタデータ。
  - `balloons0.png` 〜 `balloons3.png`: メインキャラ（sakura / `\0`）用バルーン画像（通常・選択肢・スクロール等の状態別）。
  - `balloonk0.png` 〜 `balloonk3.png`: サブキャラ（kero / `\1`）用バルーン画像。
  - `balloon*s.txt`: バルーンごとの表示領域・パディング設定（sstp等のアイコン位置やmargin設定）。

### 5.2 ゴースト・バルーン連携と自動切り替えルール

- **ゴーストごとの推奨バルーン**:
  - ゴーストの `install.txt`（`balloon.directory` キー等）またはゴースト設定で指定されたバルーンが存在する場合、ゴースト選択時に連動して自動切り替えを行う（`autoSwitchBalloonWithGhost: true` 時）。
  - 指定がない場合、またはバルーンが存在しない場合はユーザー設定のデフォルトバルーン（アイボリー等）を適用する。
- **さくらスクリプトタグによるバルーン指定**:
  - `\b[番号]`: バルーンサーフェスの切り替え（`\b[0]` は基本、`\b[2]` は幅広等）。
  - `\b[-1]`: バルーンの非表示。

### 5.3 メニューおよびオーナードロー統合

- バルーンのフォント・配色トークン（CSS変数: `--balloon-bg`, `--balloon-text-color`, `--balloon-highlight-bg` 等）は、右クリックメニュー等の UI メニュー（オーナードローメニュー）にも共通トークンとして波及適用される。
- これにより、SSP の「バルーンスキンとメニューデザインの統一感」を Android / Web 上でも完全再現する。

### 5.4 マーカー画像の透過処理仕様（#315）

- `sstpmarker` / `onlinemarker` / `clickwaitmarker` / `marker` 等のバルーンマーカー画像に対しては、本体サーフェス・バルーンと一貫した透過処理を適用する。
- 同名の `.pna` アルファマスクが存在する場合は `.pna` 合成を最優先する。
- `.pna` が存在せず不透明画像（BMP またはアルファチャンネルなし/全不透明 PNG）の場合は、左上ピクセル基準または明示指定色のクロマキー透過を適用して背景矩形の残存を防ぐ。
- すでに有効なアルファチャンネルを持つ透過 PNG については既存の透過情報を維持し、二重変換やエッジ劣化を起こさない。

### 5.5 独立入力ボックスウィンドウ仕様（`inputbox_window` / `balloonc0`–`balloonc5`）

- デスクトップのマルチウィンドウ環境では、`\![open,inputbox]`・`\![open,passwordinput]`・`\![open,textareabox]`・`\![open,teachbox]`・`\![open,communicatebox]`・`\![open,sliderinput]`・`\![open,dateinput]`・`\![open,timeinput]`・`\![open,ipinput]` を通常トークバルーン（`balloon_window_*`）から分離し、独立ウィンドウ（`inputbox_window` / `ui/inputbox.html`）として表示する。
- 種別に応じて `balloonc1`（Communicate）・`balloonc2`（Teach）・`balloonc3`（Input / Password 等）・`balloonc5`（Textarea、不在時は本体バルーン `balloons0`）の画像・`.pna` および `get_balloon_descript(..., is_input_box: true)`（`balloonc<id>s.txt` → `balloonc0s.txt` → `ballooncs.txt`）を適用し、`communicatebox.x` / `y` / `width` / `height` の領域へ入力欄・ボタンを配置する。
- 初期表示・リサイズ時は `monitor.work_area()` と `scale_factor()` 基準でワークスペース内にクランプする。

---
