# OnOtherSurfaceChange

- **規格**: [OnOtherSurfaceChange.md](https://ukatech.shillest.net/ukadoc-spec/list_plugin_event.html#OnOtherSurfaceChange) (ukadoc-spec/list/plugin-event/plugin-event/OnOtherSurfaceChange.md)
- **検索語**: OnOtherSurfaceChange
- **対応状況**: ✅ 実装済

## 突合結果

`crates/nam-wasm/src/shiori/shiori_protocol_core/events.rs`、`ui/ts/ghost/shiori/shiori-protocol.ts`、`ui/ts/ghost/shiori-notify/balloon-surface.ts` およびテスト (`tests/ghost/shiori/shiori-notify/dialog-balloon-surface.test.ts`) にて `OnOtherSurfaceChange` イベント定義・送出処理を実装。なお、PLUGIN/2.0 側の `descript.txt` (`othersurfacechange,1`) と連動したプラグイン配信経路は未接続のため要補完。

## 実装箇所

- `crates/nam-wasm/src/shiori/shiori_protocol_core/events.rs:109` `OnOtherSurfaceChange,`
- `ui/ts/core/wasm/pkg/nam_wasm.d.ts:207` `export type BalloonSurfaceEvent = "OnSurfaceChange" | "OnOtherSurfaceChange" | "`
- `tests/ghost/shiori/shiori-notify/dialog-balloon-surface.test.ts:60` `assert.equal(calls.at(-1)?.args.event, "OnOtherSurfaceChange");`
- `crates/nam-wasm/ui/ts/core/wasm/pkg/nanai_core.d.ts:209` `export type BalloonSurfaceEvent = "OnSurfaceChange" | "OnOtherSurfaceChange" | "`
- `ui/ts/ghost/shiori/shiori-protocol.ts:147` `OTHER_SURFACE_CHANGE: "OnOtherSurfaceChange",`
- `ui/ts/ghost/shiori-notify/balloon-surface.ts:16` `| "OnOtherSurfaceChange"`
