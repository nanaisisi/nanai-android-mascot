# OnNarCreating

- **規格**: [OnNarCreating.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#OnNarCreating) (ukadoc-spec/list/shiori-event/file-drop/OnNarCreating.md)
- **検索語**: OnNarCreating
- **対応状況**: ✅ 実装済
- **プラットフォーム**: Desktop専用（OS直接ファイルD&D。AndroidはIntent共有/ファイルピッカーで代替）

## 突合結果

OnNarCreating ファイルドロップ/外部連携SHIORIイベント通知処理を実装 (ui/js/ghost/shiori-notify.js -> sendShioriNotify).

## 実装箇所

- `crates/nam-wasm/src/shiori/shiori_protocol_core/events.rs:27` `OnNarCreating,`
- `ui/ts/core/actions/drag-drop-archive.ts:195` `const creatingRes = await gc?.sendShioriEvent?.("OnNarCreating", [`
- `tests/ghost/ssp-recent-updates-and-pacing.test.ts:267` `assert.ok(shioriEvents.some((e) => e.event === "OnNarCreating"));`
- `crates/nam-wasm/src/shiori/shiori_protocol_helpers/events/system.rs:148` `/// OnNarCreating イベントリクエスト構築`
- `ui/ts/core/wasm/pkg/nam_wasm.d.ts:215` `export type FileDropEvent = "OnFileDrop" | "OnFileDrop2" | "OnFileDropEx" | "OnF`
- `crates/nam-wasm/src/shiori/shiori_protocol_helpers/events/system.rs:153` `event_id: "OnNarCreating",`
