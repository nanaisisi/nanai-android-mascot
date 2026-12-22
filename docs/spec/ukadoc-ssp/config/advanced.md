# 設定：詳細設定

- **規格**: [config/advanced.md](https://ukatech.shillest.net/ukadoc-ssp/config-advanced.html) (ukadoc-ssp/config/advanced.md)
- **対応状況**: ✅ 実装済

## 突合結果

実験的設定や細かい調整を行う「詳細設定」ページ（`Desktop.SnapOffset`、`Desktop.SnapOffsetChar`、`DontSaveWndPos`、`calendar.notify.minutes` 等）の個別設定 UI・設定永続化は未実装。


## 実装箇所

- `ui/ts/ui/renderers/modal-dialog-inputs.ts:11` `} from "./inputs/advanced-inputs.js";`
- `tests/core/actions/core.test.ts:143` `test("tauri-helper advanced coverage test", async () => {`
- `ui/ts/ui/renderers/inputs/advanced-inputs.ts:6` `export { openDateInput, openTimeInput } from "./advanced/date-time-inputs.js";`
- `ui/ts/ui/renderers/inputs/advanced-inputs.ts:7` `export { openIpInput } from "./advanced/ip-input.js";`
- `ui/ts/ui/renderers/inputs/advanced-inputs.ts:8` `export { openSliderInput } from "./advanced/slider-input.js";`
- `ui/windows/desktop-features.css:211` `.advanced-settings {`
