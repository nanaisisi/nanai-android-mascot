# UKADOC 規格適合における根拠と反省（バルーンマーカー・通知・透過事例）

本ドキュメントは、新設の独自仕様書ではなく、第2層の公式仕様（`docs/ukadoc-spec/`）を正本として実装を適合させるための根拠と、過去の乖離から得た設計・運用上の反省を記録したものです。

---

## 1. 事象の背景

Android 非オーバーレイ画面におけるバルーンマーカー表示および `emily4` の特殊マーカー（`check` / `close` ばってんマーク）表示において、以下の不適合が同時に発生していました。

1. 非オーバーレイ画面で `.balloon-marker` 等が描画されない。
2. マーカー画像の左上ピクセル（緑色）が透過されずそのまま表示される。
3. `emily4` が本来 `\_b[img/check.png,inline]` / `\_b[img/close.png,inline]` へ変換すべき場面で通常の `\![*]` にフォールバックし、ばってんマークが表示されない。

---

## 2. 規格上の根拠と設計・運用の反省

| 論点                                 | 根拠となる UKADOC 規格                                                                                                                                                                                                                                           | 不適合の原因と設計・運用上の反省                                                                                                                                                                                                                                                                                                                                                               |
| :----------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| バルーン識別名の通知                 | [OnNotifySelfInfo](../../../ukadoc-spec/list/shiori-event/notify/OnNotifySelfInfo.md)（Reference5: バルーン名、Reference6: パス）および [OnBalloonChange](../../../ukadoc-spec/list/shiori-event/boot-close-change/OnBalloonChange.md)（Reference0: バルーン名） | アプリ内部のディレクトリ名（例: `emily4`）をそのまま SHIORI へ渡していたため、ゴースト側（`SHIORI3FW.BalloonName == 'Balloon for Emily/P4'`）の判定が外れた。また `OnNotifySelfInfo` が起動時に未送信で Reference 配列位置（0〜6）も規格と不一致だった。**内部 ID と規格上の対外識別子（`descript.txt` の `name`）を境界で明確に変換し、Reference 配列仕様どおりにテストで固定すべきだった。** |
| パーサーから描画・CSS までの通貫     | [\_b[ファイルパス,inline]](../../ukadoc-spec/list/sakura-script/balloon-text/_b-inline.md) および [marker.filename](../../../ukadoc-spec/descript/balloon/balloonsoption/marker.filename.md)                                                                     | Rust パーサー（`InlineBitmap`）のみ実装して実行側（`ui/ts/ghost/sakura-script.ts`）に描画処理が無く、CSS もオーバーレイ専用（`ui/css/balloon-window.css`）に閉じていて非オーバーレイ（`ui/css/mascot.css`）から欠落していた。**規格 1 項目について「バックエンド解決 → パーサー → スクリプト実行 → 共通 CSS（両 UI 経路）」の一気通貫が揃って初めて適合とみなすべきだった。**                  |
| 左上 `(0,0)` ピクセル透過の一元化    | [\_b[ファイルパス,inline]](../../ukadoc-spec/list/sakura-script/balloon-text/_b-inline.md)（左上のドットを透過色として表示）および [バルーン仕様マニュアル](../../../ukadoc-spec/manual/balloon.md)                                                              | サーフェス合成（`ui/ts/surface/surface-compositor.ts`）や背景画像（`ui/ts/ghost/balloon-window/theme.ts`）だけに個別のクロマキー処理を入れており、オプション画像や `\_b[...]` に共通適用されていなかった。**箇所ごとの対症療法ではなく、画像ロード／デコードの共通層で UKADOC 透過規約（PNA・自己アルファ・左上透過・`opaque` 抑止）を一元適用する設計にすべきだった。**                       |
| 突合仕様書（`docs/spec/`）の検証基準 | [OnNotifySelfInfo 突合](../../../spec/ukadoc-spec/list/shiori-event/notify/OnNotifySelfInfo.md) / [OnBalloonChange 突合](../../../spec/ukadoc-spec/list/shiori-event/boot-close-change/OnBalloonChange.md)                                                       | 旧 JavaScript 実装（現在は TS へ移行済み）の参照のまま「実装済」と記載され、引数の過不足や起動時未送信が隠れていた。**イベント名の存在だけでなく「Reference の中身・値種別・発火タイミング」が規格と一致しているかを適合判定基準にすべきだった。**                                                                                                                                             |

---

## 3. 今後の適合原則（新規格を作らない方針）

1. **正本は常に `docs/ukadoc-spec/` / `docs/ukadoc-ssp/` とする**: 挙動を推測で補わず、該当イベント・タグ・`descript` 定義の記載を起点に実装する。
2. **境界での識別子変換を徹底する**: 内部ディレクトリ名と `descript.txt` の `name`・絶対パスを混同しない。
3. **共通パイプラインを優先する**: 透過処理やバルーンスタイルなど複数経路（オーバーレイ / 非オーバーレイ、バルーンオプション / `\_b[...]`）で共有する仕様は、個別箇所へパッチを当てず共通層へ集約する。
4. **突合書は実態と同期させる**: 実装を修正・確認した際は `docs/spec/` 側の実装箇所と未実装項目を合わせて更新し、`npm run verify:spec` で整合性を検証する。
