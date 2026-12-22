# marker.filename,ファイル名

- **規格**: [marker.filename.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#marker.filename) (ukadoc-spec/descript/balloon/balloonsoption/marker.filename.md)
- **検索語**: marker.filename
- **対応状況**: ⚠️ 一部対応

## 突合結果

`ui/ts/core/actions/balloon-descript/assets.ts` の `resolveAssetChain` で `marker.filename` およびスコープ別標準マーカー（`markers.png`, `markerk.png`, `markerp*def.png`, `marker.png`）を解決し、アルファを持たない画像には左上 `(0,0)` ピクセルの色による透過処理（`applyTopLeftKey`）を適用する。非オーバーレイ画面（`ui/css/mascot.css`）およびバルーンウィンドウ（`ui/css/balloon-window.css`）の双方で `.balloon-marker` スタイルを定義済み。

## 実装箇所

- `crates/nanai-core/src/balloon/balloon_descript.rs:115` `/// クリック待ちマーカー画像ファイル名 (`marker.filename`)`
- `ui/ts/core/actions/balloon-descript/assets.ts:320` `// [marker.filename,ファイル名] または UKADOC 標準マーカー (`markers.png`, `markerk.png`, `mar`
- `ui/css/balloon-window.css:367` `/* バルーンマーカー (marker.filename) */`
- `crates/nanai-core/src/balloon/balloon_descript.rs:117` `self.get("marker.filename")`
- `ui/ts/core/actions/balloon-descript/assets.ts:321` `const defaultMarkerFile = p["marker.filename"]`
- `ui/ts/core/actions/balloon-descript/assets.ts:322` `? p["marker.filename"]`
