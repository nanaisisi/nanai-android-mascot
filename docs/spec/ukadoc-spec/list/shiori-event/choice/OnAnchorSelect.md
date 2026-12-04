# OnAnchorSelect

- **規格**: [OnAnchorSelect.md](https://ukatech.shillest.net/ukadoc-spec/list/shiori-event/choice/OnAnchorSelect/) (ukadoc-spec/list/shiori-event/choice/OnAnchorSelect.md)
- **検索語**: OnAnchorSelect
- **対応状況**: ✅ 実装済

## 突合結果

OnAnchorSelect 選択肢/アンカー関連SHIORIイベント処理を実装 (ui/js/ghost/shiori-notify.js -> sendShioriNotify, crates/ui/src/script/command.rs).

## 実装箇所

- `ui/ts/ghost/balloon-choice-dispatch.ts:31` `fallbackEvent: "OnChoiceSelect" | "OnAnchorSelect",`
- `tests/balloon/balloon-choice-dispatch.test.ts:98` `it("dispatches anchor via OnAnchorSelectEx -> OnAnchorSelect and plays returned `
- `ui/ts/ghost/balloon-choice-dispatch.ts:114` `"OnAnchorSelect",`
- `tests/balloon/balloon-choice-dispatch.test.ts:101` `if (event === "OnAnchorSelect") {`
- `ui/ts/ghost/shiori/shiori-protocol.ts:153` `ANCHOR_SELECT: "OnAnchorSelect",`
- `tests/balloon/balloon-choice-dispatch.test.ts:114` `expect(sendShioriEvent).toHaveBeenNthCalledWith(2, "OnAnchorSelect", [`
