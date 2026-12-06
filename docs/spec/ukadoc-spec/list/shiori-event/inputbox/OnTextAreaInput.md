# OnTextAreaInput

- **規格**: [OnTextAreaInput.md](https://ukatech.shillest.net/ukadoc-spec/list/shiori-event/inputbox/OnTextAreaInput/) (ukadoc-spec/list/shiori-event/inputbox/OnTextAreaInput.md)
- **検索語**: OnTextAreaInput
- **対応状況**: ✅ 実装済

## 突合結果

複数行テキストエリア入力ボックス決定時に `OnTextAreaInput` SHIORIイベントを送信する処理を実装 (`ui/ts/ui/renderers/inputs/text-inputs.ts` -> `OnTextAreaInput`)。

## 実装箇所

- `crates/nam-wasm/src/shiori/shiori_protocol_helpers/events/input.rs:167` `/// OnTextAreaInput イベントリクエスト構築 (ukadoc-spec/list/shiori-event/inputbox/OnTextAr`
- `ui/ts/ui/renderers/inputs/text-inputs.ts:365` `: await this.app?.ghostController?.sendShioriEvent?.("OnTextAreaInput", [`
- `tests/ui/modal/modal-dialog/inputs-hardening.test.ts:100` `expect(sentEvents.some((e) => e.name === "OnTextAreaInput")).toBe(false);`
- `crates/nam-wasm/src/shiori/shiori_protocol_helpers/events/input.rs:172` `event_id: "OnTextAreaInput",`
- `crates/nam-wasm/src/shiori/shiori_protocol_helpers/tests/events.rs:54` `assert!(textarea_req.contains("ID: OnTextAreaInput"));`
