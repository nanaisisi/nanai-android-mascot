# OnNarCreated

- **規格**: [OnNarCreated.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#OnNarCreated) (ukadoc-spec/list/shiori-event/file-drop/OnNarCreated.md)
- **検索語**: OnNarCreated
- **対応状況**: ✅ 実装済
- **プラットフォーム**: Desktop専用（OS直接ファイルD&D。AndroidはIntent共有/ファイルピッカーで代替）

## 突合結果

OnNarCreated ファイルドロップ/外部連携SHIORIイベント通知処理を実装 (ui/js/ghost/shiori-notify.js -> sendShioriNotify).

## 実装箇所

- `crates/nam-wasm/src/shiori/shiori_protocol_core/events.rs:28` `OnNarCreated,`
- `ui/ts/core/actions/drag-drop-archive.ts:208` `const createdRes = await gc?.sendShioriEvent?.("OnNarCreated", [`
- `tests/ghost/ssp-recent-updates-and-pacing.test.ts:268` `assert.ok(shioriEvents.some((e) => e.event === "OnNarCreated"));`
- `crates/nam-wasm/ui/ts/core/wasm/pkg/nanai_core.d.ts:217` `export type FileDropEvent = "OnFileDrop" | "OnFileDrop2" | "OnFileDropEx" | "OnF`
- `ui/ts/core/wasm/pkg/nam_wasm.d.ts:215` `export type FileDropEvent = "OnFileDrop" | "OnFileDrop2" | "OnFileDropEx" | "OnF`
- `ui/ts/ghost/shiori/shiori-protocol.ts:117` `NAR_CREATED: "OnNarCreated",`
