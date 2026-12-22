# 下部のボタン

- **規格**: [dictation.md](../../../../ukadoc-ssp/config/dictation.md) ([公式版](https://ukatech.shillest.net/ukadoc-ssp/config-dictation.html))
- **検索語**: help, close
- **対応状況**: ✅ 実装済
- **プラットフォーム**: OS代替仕様（OSネイティブ音声認識API設定へ委譲）

## 突合結果

本体設定ダイアログ下部の「ヘルプ」「閉じる」ボタン。

## 実装箇所

- `ui/ts/core/actions/menu-action-system.ts:32` `if (action === "inquire" || action === "help") {`
- `ui/css/base.css:101` `.help-section li {`
- `tests/modal-settings-handlers.test.ts:169` `getEl("config-help-btn").click();`
- `ui/ts/core/actions/menu-action-system.ts:33` `context.modalManager?.show?.("help-modal-content");`
- `ui/ts/ui/context-menu-keyboard.ts:17` `a: "help", // 情報 (About)`
- `tests/surface-collision-detection.test.ts:453` `"*": [{ event: "mousemove", collision: "GlobalPart", cursor: "help" }],`
