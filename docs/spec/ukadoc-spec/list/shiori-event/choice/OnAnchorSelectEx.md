# OnAnchorSelectEx

- **規格**: [OnAnchorSelectEx.md](https://ukatech.shillest.net/ukadoc-spec/list/shiori-event/choice/OnAnchorSelectEx/) (ukadoc-spec/list/shiori-event/choice/OnAnchorSelectEx.md)
- **検索語**: OnAnchorSelectEx
- **対応状況**: ✅ 実装済

## 突合結果

OnAnchorSelectEx 選択肢/アンカー関連SHIORIイベント処理を実装 (ui/js/ghost/shiori-notify.js -> sendShioriNotify, crates/ui/src/script/command.rs).

## 実装箇所

- `crates/nanai-core/src/shiori/shiori_protocol_core/events.rs:117` `OnAnchorSelectEx,`
- `ui/ts/core/wasm/pkg/nanai_core.d.ts:209` `export type ChoiceAnchorEvent = "OnChoiceSelectEx" | "OnAnchorSelectEx";`
- `tests/balloon/balloon-choice-dispatch.test.ts:98` `it("dispatches anchor via OnAnchorSelectEx -> OnAnchorSelect and plays returned `
- `crates/nanai-core/src/shiori/shiori_protocol_helpers/events/input.rs:68` `/// OnAnchorSelectEx イベントリクエスト構築 (ukadoc-spec/list/shiori-event/choice/OnAnchorS`
- `ui/ts/ghost/balloon-choice-dispatch.ts:30` `exEvent: "OnChoiceSelectEx" | "OnAnchorSelectEx",`
- `tests/balloon/balloon-choice-dispatch.test.ts:110` `expect(sendShioriEvent).toHaveBeenNthCalledWith(1, "OnAnchorSelectEx", [`
