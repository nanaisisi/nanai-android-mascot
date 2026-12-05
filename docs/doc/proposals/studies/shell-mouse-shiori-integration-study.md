# シェルマウス操作・SHIORI 連携強化検討書

## 1. 背景と現状

伺か（ukagaka）のシェル文化では、`head`（頭なで）・`face`・`bust`・`skirt` などの当たり判定（Collision）に対して、`OnMouseMove`（撫で）、`OnMouseClick` / `OnMouseDoubleClick`（つつき）、`OnMouseGesture`（めくり・方向ジェスチャ）などを発行し、SHIORI 辞書側（YAYA / 里々 / 華和梨など）が表情変化・セリフ・好感度反応を返す設計が基本となっています。

フロントエンド側のシェルマウス諸操作・ukadoc 規格イベント送信・当たり判定上のカーソル/ツールチップ変化・メニュー誤吸われ抑制（透明ピクセル / `nocontextmenu` / `nodrag` / 右ドラッグ抑制）は実装済みです。一方で、**「SHIORI 側の応答や状態とより密に噛み合わせる連携強化」** に以下の検討課題が残っています。

## 2. 連携強化の検討課題

### 2.1 パッシブモード・再生状態との連動

| 項目 | 現状 | 検討内容 |
| :--- | :--- | :--- |
| パッシブモード時のドラッグ抑制 | `OnMouseDragStart` / `OnMouseDragEnd` が通常通り発火する | `\![enter,passivemode]` 中の `OnMouseDragStart` / `OnMouseDragEnd` 抑制（ukadoc 準拠） |
| タイムクリティカル再生中 | `isTimeCriticalPlaying` でマウスイベント全般を抑止 | 連打やジェスチャ途中状態のクリーンアップ整合性確認 |
| `OnMouseUp` / `OnMouseClick` 排他 | `OnMouseUp` がスクリプト返却時に `OnMouseClick` を抑制 | ダブルクリック・右クリック時の応答優先度とメニュー抑止の最終調整 |

### 2.2 `surfaces.txt` メタデータと視覚フィードバックの完全連携

- **パーツ別カスタムカーソル（`cursor` ブロック）**:
  - [surface-collision.ts](../../../../ui/ts/surface/surface-collision.ts) の `getCursorForCollision` で `surfaces.txt` の `cursor` 定義を検索できる状態だが、実際のホバー時は `pointer` 固定表示となっている。
  - `.cur` / `.ani` アセットをロードして当たり判定・イベント種別（`mouseup0` / `mousemove` 等）に応じたカスタムカーソルへ切り替える仕組みを検討する。
- **サーフェス切り替え・SERIKO アニメーション後の当たり判定同期**:
  - SHIORI 応答で `\s[...]` やアニメーション再生（SERIKO `collisions` 付き）が起きた直後、キャラウィンドウ側の `currentCollisions` / `nocontextmenuParts` / `nodragParts` が遅延なく更新されるか検証する。

### 2.3 実ゴースト辞書との撫で・ジェスチャ感度チューニング

- **`OnMouseMove`（なで）の発火テンポ**:
  - 多くのゴースト辞書（特に里々・YAYA）は「同一 `Reference4`（部位）で `OnMouseMove` が一定回数連続したとき」になで反応を返す。
  - 現在の `STROKE_THRESHOLD = 40`（40px）やホバー/移動の積算リセット条件が、実ゴーストの反応テンポ・手応えと合うか検証し、必要に応じて設定値化・調整する。
- **`OnMouseGesture` の拡張方向**:
  - 現在 8 方向（`right`〜`right_up`）＋角度（`Reference6`）＋終了（`end`）およびタッチ `up` / `down` の `OnMouseWheel` 代替に対応済み。
  - ukadoc 仕様に含まれる回転ジェスチャ `circle.cw`（時計回り）/ `circle.ccw`（反時計回り）や、ドラッグ途中のリアルタイム方向通知の要否を検討する。

### 2.4 内蔵モック / フォールバック SHIORI の反応拡充

- 外部ゴースト未導入時や単体動作確認に使う内蔵モック（[mock.rs](../../../../crates/nam-engine/src/shiori/engine/mock.rs) 等）は現在 `OnMouseClick` 等最小限の応答のみ。
- `Reference4`（`head` / `bust` 等）に応じた `OnMouseMove`（連続撫で）・`OnMouseDoubleClick`・`OnMouseGesture` のテスト応答を用意することで、実ゴーストなしでも操作感とイベント連携を継続検証できるようにする。

## 3. 関連仕様・実装ファイル

- マウスイベント仕様（ukadoc）: [docs/ukadoc-spec/list/shiori-event/mouse/index.md](../../../ukadoc-spec/list/shiori-event/mouse/index.md)
- マウスイベントディスパッチ: [ui/ts/core/events/mouse.ts](../../../../ui/ts/core/events/mouse.ts)
- キャラウィンドウ制御: [ui/ts/surface/character.ts](../../../../ui/ts/surface/character.ts)
- 当たり判定・メタデータ解決: [ui/ts/surface/surface-collision.ts](../../../../ui/ts/surface/surface-collision.ts)
- WASM SHIORI プロトコルビルダー: [crates/nam-wasm/src/shiori/shiori_protocol_helpers/events/mouse.rs](../../../../crates/nam-wasm/src/shiori/shiori_protocol_helpers/events/mouse.rs)
