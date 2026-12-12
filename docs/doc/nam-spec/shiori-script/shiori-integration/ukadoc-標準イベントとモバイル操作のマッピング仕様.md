# UKADOC 標準イベントとモバイル操作のマッピング仕様

[UKADOC SHIORI/3.0 Event](https://ssp.shillest.net/ukadoc/manual/spec_shiori3.html) に準拠したイベント送受信パイプラインおよびモバイルタッチ操作のマッピングを定義します。

ジェスチャー認識の閾値・状態遷移・競合解決の詳細は [モバイル専用ジェスチャーと状態遷移.md](../../platform/android-overlay-and-service-spec/モバイル専用ジェスチャーと状態遷移.md) を参照してください。

## モバイル操作と SHIORI イベントの対応表

| モバイル操作 | 送信 SHIORI イベント | ヘッダ・パラメータ仕様 (Reference) | 動作・備考 |
| :-- | :-- | :-- | :-- |
| **単発タップ（1回目）** | `OnMouseDown` / `OnMouseUp` / `OnMouseClick` | `Reference0`: X座標 / `Reference1`: Y座標 / `Reference2`: `0` / `Reference3`: スコープID (`0`: sakura, `1`: kero, `2`以降) / `Reference4`: 当たり判定ID / `Reference5`: `0` (左クリック相当) / `Reference6`: `touch` | `surfaces.txt` の Collision 定義から当たり判定を逆算し、`OnMouseUp` に応答がなければ `OnMouseClick` を送出 |
| **連続タップ（2回目 / ダブルタップ）** | `OnMouseDown` / `OnMouseUp` / `OnMouseDoubleClick` | `Reference0`〜`Reference6` は単発タップと同一 | 遅延待ちせず2回目離指時に即時送出。無応答時は `OnMouseClick` へフォールバック可能 |
| **連続タップ（3回目以降 / マルチタップ）** | `OnMouseDown` / `OnMouseUp` / `OnMouseMultipleClick` | `Reference0`〜`Reference6` は単発タップと同一 / `Reference7`: 連続タップ回数（`3` 以上） | 3回目以降の離指ごとに即時送出。無応答時は回数の偶奇に従い `OnMouseClick` / `OnMouseDoubleClick` へフォールバック |
| **2本指タップ / 2本指連続タップ** | `OnMouseDownEx` / `OnMouseUpEx` / `OnMouseClickEx` / `OnMouseDoubleClickEx` / `OnMouseMultipleClickEx` | `Reference0`〜`Reference4` は同一 / `Reference5`: `middle` / `Reference6`: `touch` / `Reference7`: 連続回数（3回目以降のみ） | 中クリック相当。1回目で `OnMouseClickEx` が無応答の場合は旧ゴースト互換で `OnMouseClick`（`Reference5`: `2`）へフォールバック |
| **2本指上下ドラッグ** | `OnMouseWheel` | `Reference0`: X座標 / `Reference1`: Y座標 / `Reference2`: 回転量（上方向が正、1目盛り `120`） / `Reference3`: スコープID / `Reference4`: 当たり判定ID / `Reference5`: `0` / `Reference6`: `touch` | マウスホイールの代替操作 |
| **当たり判定上のスワイプ（なで）** | `OnMouseMove` | `Reference0`: X座標 / `Reference1`: Y座標 / `Reference2`: `0` / `Reference3`: スコープID / `Reference4`: 当たり判定ID / `Reference5`: `0` / `Reference6`: `touch` | 一定間隔でスロットリング送出（`don't need onmousemove` が `1` の場合は抑止） |
| **当たり判定上のフリック** | `OnMouseGesture`（上下無応答時 `OnMouseWheel`） | `Reference0`: スコープID / `Reference1`: 終点座標（`x\x01y`） / `Reference2`: 終点当たり判定ID / `Reference3`: 始点座標（`x\x01y`） / `Reference4`: 始点当たり判定ID / `Reference5`: 8方向名または `end` / `Reference6`: 角度（0〜359） | SSP 2.3.53 以降準拠。上下方向で無応答の場合は `OnMouseWheel` へフォールバック |
| **長押し（右クリック相当）** | `OnMouseClick` またはベースウェアメニュー | `Reference0`〜`Reference4` は同一 / `Reference5`: `1` (右クリック相当) / `Reference6`: `touch` | 動かさずに離した場合に右クリック相当として送出。無応答時はベースウェアメニューを展開（`*.popupmenu.visible` が `0` の場合は抑止） |
| **キャラクタードラッグ** | `OnMouseDragStart` / `OnMouseDragEnd` | `Reference0`〜`Reference6` は単発タップと同一 | ウィンドウ移動開始・終了時に送出（パッシブモード時は送出しない） |
| **定期タイマー** | `OnSecondChange` | `Reference0`: 起動時からの秒数 / `Reference1`: 見切れ状態 / `Reference2`: 重なり状態 / `Reference3`: トーク可能フラグ | 自発トーク（ランダムトーク）周期駆動 |
| **選択肢タップ** | `OnChoiceSelect` / `OnChoiceSelectEx` | `Reference0`: 選択肢ID（`\q[ラベル,ID]`） | スクリプト対話分岐の進行 |
| **起動・終了** | `OnBoot` / `OnClose` | `Reference0`: シェル名（`OnBoot`） / 終了理由（`OnClose`） | 起動挨拶、終了前トーク処理 |

## マルチタップ（連続タップ）解釈と SHIORI イベント送出仕様

先行実装（`pono-droid`）および SSP / UKADOC のマウス連続クリック仕様に準拠し、モバイルタッチ環境でのマルチタップを以下のルールで解釈します。

### 1. 即時発火原則（遅延待ちを行わない）

- タップ回数確定のためのディレイ（例: 2回目待ちの 300ms 遅延）は設けず、**各タップの離指（`ACTION_UP` / `pointerup` / `touchend`）ごとに即時イベントを送出**する。
- これにより 1回目のタップ応答性を損なわず、SSP の Windows マウスイベントシーケンス（1回目 `OnMouseClick` → 2回目 `OnMouseDoubleClick` → 3回目以降 `OnMouseMultipleClick`）との挙動互換を維持する。

### 2. 1本指の連続タップ（左クリック相当）

- 連続タップ回数 `count` は、直前のタップから連続判定条件（時間窓・許容距離・リセット未発生）を満たすたびに `1, 2, 3, ...` と加算する（上限2回で打ち切らない）。
- 離指時は先に `OnMouseUp`（`Reference5 = 0`, `Reference6 = touch`）を送出する。
  - `count == 1` の場合: `OnMouseUp` が有効なスクリプトを返した場合は `OnMouseClick` を送出しない。無応答なら `OnMouseClick` を送出する。
  - `count == 2` の場合: `OnMouseUp` の応答有無にかかわらず `OnMouseDoubleClick` を送出する（`OnMouseDoubleClick` が無応答の場合は `OnMouseClick` へフォールバック可能）。
  - `count >= 3` の場合: `OnMouseMultipleClick`（`Reference7 = count`）を送出する。
- **無応答時フォールバック（UKADOC 準拠）**: `OnMouseMultipleClick` に SHIORI からの応答が無い場合は、通常クリックの流れへ戻す。
  - `count` が奇数（3, 5, ...）: `OnMouseClick` を送出する。
  - `count` が偶数（4, 6, ...）: `OnMouseDoubleClick` を送出する（さらに無応答なら `OnMouseClick`）。

### 3. 2本指の連続タップ（中クリック / 拡張ボタン相当）

- 2本指タップは `button = "middle"`, `device = "touch"` の拡張クリックとして扱い、連続回数 `middleCount` を 1本指タップとは独立にカウントする。
- 各発火時は `OnMouseDownEx` → `OnMouseUpEx` を送出し、以下の優先順で応答スクリプトを決定する。
  - `middleCount == 1`: `OnMouseUpEx` 応答 → 無応答なら `OnMouseClickEx` → さらに無応答なら旧ゴースト互換として `OnMouseClick`（`Reference5 = 2`）。
  - `middleCount == 2`: `OnMouseDoubleClickEx` → 無応答なら `OnMouseUpEx` 応答（または `OnMouseClickEx`）。
  - `middleCount >= 3`: `OnMouseMultipleClickEx`（`Reference7 = middleCount`）→ 無応答なら **偶数回は `OnMouseDoubleClickEx`、奇数回は `OnMouseClickEx`** へフォールバックし、なお無応答なら `OnMouseUpEx` 応答を採用する。
- 2本指タップ成立後に残った1本目の指を離した操作では、1本指の `OnMouseUp` / `OnMouseClick` を発火させない。

### 4. 長押しおよびタイムクリティカル時の扱い

- **長押し**: ダブルクリックには割り当てず、右クリック相当（`OnMouseClick` の `Reference5 = 1`）として送出する。長押しは連続タップ回数に加算せず、`tapCount` を `0` にリセットする。
- **タイムクリティカル（`\t`）**: `\t` 区間のスクリプト再生中は、タップ・マルチタップを含むすべてのマウス／タッチ系 SHIORI イベント送出を抑止する。

## 終了時の `OnClose` / `OnCloseAll` 待機仕様（#317）

- メニューの「終了」／「全て終了」、ネイティブメニューの終了、キャラクター／バルーンウィンドウのタスクバー `×` や `Alt+F4`（`CloseRequested`）、ショートカット（`Ctrl+W` / `Ctrl+Q`）、および OS 由来の終了要求（`ExitRequested`）実行時は即座にプロセス終了せず、SHIORI へ終了イベント（`Reference0`: 終了理由 `user` / `system` / `menu` 等）を送信する。
- 「全て終了」（`close-all` / `exit-all`）時は先に `OnCloseAll` を送信し、有効なスクリプト応答がない場合（204・空応答）は `OnClose` へフォールバックする。
- `OnClose` / `OnCloseAll` が有効なさくらスクリプトを返した場合は `playSakuraScript` で終了トークを再生し、終了タグ（`\-`）到達またはスクリプト再生完了までプロセス終了を待機する。
- 終了イベントが空応答・エラー・未実装の場合、または上限タイムアウト（既定 `10000ms`、許容 `5000`〜`30000ms`）を超過した場合は安全にプロセス終了へフォールバックする。
- 待機中にユーザーが再度終了を要求した場合は、即座に強制終了へ遷移し操作不能を防ぐ。

## ゴースト・シェル・バルーン切り替えイベント仕様

- **ゴースト切り替え**: `OnGhostChanging`（Ref0: 切替先さくら名、Ref1: 切替種別 `manual` / `automatic`、Ref2: 切替先ゴースト名、Ref3: 切替先パス）を送信し、有効なスクリプトが返れば再生完了まで待機する。204・空応答時は `OnClose` へフォールバックして再生完了まで待機する。切り替え後は新ゴーストへ `OnGhostChanged`（Ref0: 切替元さくら名、Ref1: 切替元切り替えスクリプト、Ref2: 切替元ゴースト名、Ref3: 切替元パス、Ref7: 新シェル名）を送信し、204・空応答時は `OnBoot` へフォールバックする。
- **シェル切り替え**: 切り替え前に `OnShellChanging`（Ref0: 切替先シェル名、Ref1: 切替元シェル名、Ref2: 切替先シェルパス）を送信し応答スクリプト再生完了を待機する。切り替え反映および `OnNotifySelfInfo` 送出後に `OnShellChanged`（Ref0: 現在シェル名、Ref1: 現在ゴースト名、Ref2: 現在シェルパス）を送信し応答スクリプトを再生する。
- **バルーン切り替え**: `OnNotifySelfInfo` 送出後に `OnBalloonChange`（Ref0: バルーン名、Ref1: バルーンパス）を送信し応答スクリプトを再生する。

---
