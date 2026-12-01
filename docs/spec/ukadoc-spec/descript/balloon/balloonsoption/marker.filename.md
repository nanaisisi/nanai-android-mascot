# marker.filename,ファイル名

- **規格**: [marker.filename.md](https://ukatech.shillest.net/ukadoc-spec/descript/balloon/) (ukadoc-spec/descript/balloon/balloonsoption/marker.filename.md)
- **検索語**: marker.filename
- **対応状況**: ✅ 実装済

## 突合結果

`ui/ts/core/actions/balloon-descript/assets.ts` の `resolveAssetChain` で `marker.filename` およびスコープ別標準マーカー（`markers.png`, `markerk.png`, `markerp*def.png`, `marker.png`）を解決し、アルファを持たない画像には左上 `(0,0)` ピクセルの色による透過処理（`applyTopLeftKey`）を適用する。非オーバーレイ画面（`ui/css/mascot.css`）およびバルーンウィンドウ（`ui/css/balloon-window.css`）の双方で `.balloon-marker` スタイルを定義済み。

## 実装箇所

- `crates/nanai-core/src/balloon_descript.rs:115` `/// クリック待ちマーカー画像ファイル名 (`marker.filename`)`
- `ui/ts/core/actions/balloon-descript/assets.ts:331` `const applyTopLeftKey = (dataUrl: string): Promise<string> =>`
- `ui/ts/core/actions/balloon-descript/assets.ts:368` `const resolveAssetChain = (candidates: string[], cssVar: string) => {`
- `ui/css/balloon-window.css:361` `.balloon-marker {`
- `ui/css/mascot.css:727` `.balloon-marker {`
