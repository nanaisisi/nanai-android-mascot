# デスクトップ整列・吸着（`alignmentondesktop` / `alignmenttodesktop`）およびクロスプラットフォーム整合検討（`#352`）

本検討書は、GitHub Issue `#352`（`Add alignment`）について、ukadoc / SSP 仕様の `\![set,alignmenttodesktop,...]`・`\![set,alignmentondesktop,...]` および `seriko.alignmenttodesktop`（`descript.txt`）を基準とした挙動、**上・下・左・右吸着時のドラッグ制限**、`osuwari` モード、Windows 環境（特に縦モニターやマルチモニター混在環境）での考慮点、ならびに **Android と Windows を整合できる共通設計案** を整理したものです。

---

## 1. 仕様上の基本挙動と現行実装のギャップ

### 1.1 ukadoc / SSP 仕様（リファレンス）

- **コマンド / 設定**:
  - さくらスクリプト: `\![set,alignmenttodesktop,方向]`（`top` / `bottom` / `left` / `right` / `free` / `default` / `osuwari,オプション,…`。`alignmentondesktop` エイリアスも有効）
  - `descript.txt`: `seriko.alignmenttodesktop` / `sakura.seriko.alignmenttodesktop` / `kero.seriko.alignmenttodesktop` / `char*.seriko.alignmenttodesktop`（既定値: `bottom`、`osuwari` 指定も可）
- **吸着とドラッグ移動制約**:
  - `top` / `bottom` でデスクトップ上下端へ吸着した場合、**上下方向（Y 軸）へのドラッグ移動ができなくなる**（左右水平のみ移動可能）。
  - `left` / `right` で左右端へ吸着した場合、**左右方向（X 軸）へのドラッグ移動ができなくなる**（上下垂直のみ移動可能）。
  - `free` で吸着解除、`default` で `descript.txt` の標準設定へ復帰。
- **`osuwari` モード（SSP 2.9.33 / 2.9.34、内蔵 `Osuwari.dll` 互換）**:
  - 前面ウィンドウ（`--target=active`）・タイトル指定（`@文字列`）・ハンドル（`#数値`）・画面固定（`fix`）の見た目枠（影等の見えない枠を除外）に対し、`--origin=`（`osuwari` / `base` / 端・中央）と `--target-origin=` を重ねて `--x=` / `--y=` ずらし、`--interval=`（既定 100ms、最小 10ms）で追尾する。
  - `--xmove` / `--ymove` 指定方向のみ対象矩形の内側でドラッグ可能とし、位置を**比率（0〜1）**で記憶する（未指定方向は座る位置へ戻る）。
  - 座れない・見切れ（`--margin=` で余白許容、`--noclip` で無効化）時は `--area=`（`workarea` / `desktop`）と `--side=`（`center` / `top` / `bottom` / `left` / `right` の仮想 100px 矩形）へフォールバックし、`--zorder=`（`front` / `back`）で対象ウィンドウとの前後関係を維持する。

### 1.2 実装状況と残課題

- **実装済み**:
  - 共通 Alignment Engine（`ui/ts/surface/interaction/drag/alignment.ts`）：`top` / `bottom` / `left` / `right` / `free` / `default` / `osuwari` オプションパース、軸ドラッグロック、`point.osuwaripos` / `point.basepos` 基準計算、見切れ・対象なしフォールバック、`--xmove` / `--ymove` 比率記憶、スコープ別プロファイル状態同期。
  - Windows Win32 連携（`src-tauri/src/commands/window/alignment.rs`）：`DwmGetWindowAttribute(DWMWA_EXTENDED_FRAME_BOUNDS)` による見た目枠取得、`active` / `title` / `hwnd` / `fix` 解決、`--zorder=front|back` 制御。
  - 定期追尾・ライフサイクル連携（`osuwari-loop.ts` / `desktop.ts` / `ghost.ts` / `ghost-surface.ts`）：`--interval` ポーリング、サーフィス切り替え時の再吸着、シェル起動・切替時の `descript.txt` 自動適用、複数スコープ Z オーダー優先制御、Android/Web `visualViewport`（IME）追従。
- **残課題**:
  - 内蔵 SAORI `osuwari`（`Osuwari.dll` 互換、`#345` トラック）の接続、および Windows 縦モニター／マルチモニター・Android 実機での動作確認。

---

## 2. 共通 Alignment Engine ＋ OS プロバイダ抽象化（Windows / Android 整合案）

Android で他アプリのウィンドウ矩形取得や Z オーダー制御をそのまま再現することは困難ですが、**計算エンジンを共通化し、矩形・制約を供給する OS プロバイダを差し替える**構成にすることで、仕様破綻なく両 OS を整合できます。

### 2.1 共通化できるコア（Alignment Engine）

`alignmenttodesktop` と `osuwari` は、以下の **単一の矩形計算モデル** として OS 非依存で実装できます。

- `top` / `bottom`: 「対象 = `workarea`、`--xmove` のみ有効（Y 軸ロック）」の特殊ケース
- `left` / `right`: 「対象 = `workarea`、`--ymove` のみ有効（X 軸ロック）」の特殊ケース
- `osuwari`: 「対象 = 指定ウィンドウ（見つからなければ `workarea` + `--side=` へフォールバック）」の一般形
- 原点（`--origin` / `--target-origin` / `osuwaripos` / `basepos`）、オフセット（`--x` / `--y`）、ドラッグ比率（0〜1）の記憶、見切れフォールバック計算を共通処理とする。

### 2.2 OS 別プロバイダによる吸収

| 要素 | Windows プロバイダ | Android プロバイダ |
| :--- | :--- | :--- |
| **`workarea`（基準矩形）** | タスクバー除外モニター矩形（縦モニター・マルチモニター対応） | ステータスバー・ナビゲーションバー・ノッチ（DisplayCutout）・ソフトキーボード（IME `WindowInsets`）を除いた安全表示領域 |
| **`target`（他ウィンドウ）** | Win32 / DWM で前面・指定ウィンドウの見た目枠を取得 | 原則「取得不可（対象なし）」として返し、仕様通りの基準矩形フォールバック（`--area=workarea` + `--side=`）へ自然に落とす |
| **`--zorder=back`** | `SetWindowPos` で対象直下へ配置 | 非対応（常にオーバーレイ最前面またはアプリ内レイヤーとして扱う） |
| **ドラッグ軸ロック** | 仕様通り X / Y 軸を厳格にロック | 他アプリ UI の誤遮蔽を防ぐため、ドッキング退避や一時解除ジェスチャーを優先できるよう緩和オプションを持たせる |

### 2.3 Android での実用上のメリットと制約

- **IME 追従の自然な統合**: Android でキーボード（IME）が開いた際に `workarea` 下端が動的に縮むため、`bottom` 吸着や `--target=fix` の `osuwari` がキーボードの直上に自動で乗り直す挙動を実現できます。
- **ゴーストスクリプト互換**: ゴーストが `osuwari` を指定しても Android でエラーにならず、「座れるウィンドウがない環境における基準矩形フォールバック」として ukadoc 仕様の範囲内で破綻なく動作します。
- **制約**: 狭小画面での厳格な Y 軸ロックは操作不能リスクがあるため、Android オーバーレイ時は既存ドッキング・セーフエリア内クランプとの優先順位調整が必要です。

---

## 3. Windows 縦モニター・マルチモニターでの検討論点

| 論点 | 想定課題 | 検討方針案 |
| :--- | :--- | :--- |
| **吸着中の軸ロック** | `top` / `bottom` 吸着時に上下ドラッグができてしまう（`left` / `right` も同様） | 吸着中は該当軸の移動（`deltaY` / `deltaX`）を無効化して直交軸のみ移動を許可し、既存スナップ・`Ctrl` 無効化との優先順位を明確化する |
| **縦モニター（Portrait）での扱い** | 縦長画面では上下端が遠く、既定値 `bottom` や `top` 吸着時に視線移動が大きくなる・横幅が狭く `\0` と `\1` が重なりやすい | 縦モニター（`work_w < work_h`）でも `workArea` 基準の吸着を維持しつつ、複数キャラの横位置重なり回避や手動切替（`free` 復帰）を案内しやすくする |
| **マルチモニター横移動時の追従** | 横モニター（1080p）から縦モニター（1080x1920）へ水平ドラッグすると、Y 座標が旧モニター基準のまま浮いたり見切れたりする | 水平ドラッグで別モニターの `workArea` へ移った際、`top` / `bottom` 吸着中であれば新モニターの `workArea` 上端／下端へ Y 座標を自動追従させる |
| **タスクバー配置・異 DPI** | 左右タスクバーや異 `scale_factor` 環境で `monitor.size` 基準だとタスクバーに潜り込む | 全経路で `monitor.workArea` と `scaleFactor` を基準に吸着座標を算出する |
| **サーフィスサイズ変更時の再吸着** | サーフィス切り替え（`\s[id]`）やスケール変更で高さ・幅が変わると端から浮く・はみ出す | `bottom` / `right` 吸着や `osuwari` 中はウィンドウサイズ変更時にも基準点・比率へ再吸着させる |
| **`osuwari` の見切れ・基準矩形** | マルチモニター環境での対象ウィンドウの見た目枠（DWM 枠）取得と全モニター外見切れ判定 | Win32 API（`DwmGetWindowAttribute` 等）で見た目枠を取得し、対象モニタの `workArea` と `--side=` 仮想矩形へフォールバックする |

---

## 4. 現状の扱い・今後の判断基準

- **現状の位置付け**: 共通 Alignment Engine・Windows Win32 追尾（`osuwari`）・軸ドラッグロック・Android `visualViewport` 追従までのコア実装は完了しており、実機 QA と内蔵 SAORI `osuwari` 連携を今後の確認・拡張項目（`#352`）として保持します。
