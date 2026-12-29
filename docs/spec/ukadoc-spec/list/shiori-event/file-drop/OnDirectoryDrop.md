# OnDirectoryDrop

- **規格**: [OnDirectoryDrop.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#OnDirectoryDrop) (ukadoc-spec/list/shiori-event/file-drop/OnDirectoryDrop.md)
- **検索語**: OnDirectoryDrop
- **対応状況**: ✅ 実装済
- **プラットフォーム**: Desktop専用（OS直接ファイルD&D。AndroidはIntent共有/ファイルピッカーで代替）

## 突合結果

OnDirectoryDrop ファイルドロップ/外部連携SHIORIイベント通知処理を実装 (ui/js/ghost/shiori-notify.js -> sendShioriNotify).

## 実装箇所

- `crates/nam-wasm/src/shiori/shiori_protocol_core/events.rs:23` `OnDirectoryDrop,`
- `ui/ts/core/actions/drag-drop-archive.ts:148` `* - その他フォルダ: OnDirectoryDrop 通知`
- `tests/ghost/ssp-recent-updates-and-pacing.test.ts:269` `assert.ok(shioriEvents.some((e) => e.event === "OnDirectoryDrop"));`
- `crates/nam-wasm/ui/ts/core/wasm/pkg/nanai_core.d.ts:217` `export type FileDropEvent = "OnFileDrop" | "OnFileDrop2" | "OnFileDropEx" | "OnF`
- `ui/ts/core/actions/drag-drop-archive.ts:226` `const dirRes = await gc?.sendShioriEvent?.("OnDirectoryDrop", [`
- `ui/ts/core/wasm/pkg/nam_wasm.d.ts:215` `export type FileDropEvent = "OnFileDrop" | "OnFileDrop2" | "OnFileDropEx" | "OnF`
