# 種類

- **規格**: [explorer/index.md](../../../../../../docs/ukadoc-ssp/functions/explorer/index.md) ([公式版](https://ukatech.shillest.net/ukadoc-ssp/explorer.html))
- **対応状況**: ⚠️ 一部対応

## 突合結果

エクスプローラモーダル（`ui/ts/ui/modal/modal-explorer.ts` / `ui/ts/ui/templates/ghost-templates.ts`）にて「ゴースト」「バルーン」タブ切替に対応（`\![open,balloonexplorer]` からバルーンタブ初期表示も対応）。SSP 2.9.54 準拠で、バルーン一覧には結びついているゴーストの専用バルーンのみを先頭表示し、専用バルーンには人影入り吹き出しアイコン（`PRIVATE_BALLOON_ICON_SVG`）と「専用」バッジを表示する。シェル・ヘッドライン・プラグイン・Language・カレンダースキン等の他タブは未実装。

## 実装箇所

- `ui/ts/ui/modal/modal-explorer.ts` `setupExplorerListeners` / `PRIVATE_BALLOON_ICON_SVG`
- `ui/ts/ui/templates/ghost-templates.ts` `explorer-modal-content`
- `ui/ts/ghost/command-handler/system/target.ts` `case "balloonexplorer":`
- `tests/ui/modal/modal-explorer.test.ts` `setupExplorerListeners balloon tab renders private balloon icon and blocks folder move for private/in-use balloons (SSP 2.9.54)`
