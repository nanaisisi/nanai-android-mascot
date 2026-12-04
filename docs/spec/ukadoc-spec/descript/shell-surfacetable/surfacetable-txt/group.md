# group,グループ名

- **規格**: [group.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/group/) (ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/group.md)
- **検索語**: group
- **対応状況**: ✅ 実装済

## 突合結果

`group,<グループ名> { ... }` ブロックを解析し、`__disabled` グループをサーフィステスト表示対象から除外している。

## 実装箇所

- `crates/ui/src/animation/scheduler/events.rs:97` `for group in raw_options {`
- `src-tauri/src/commands/install/archive/postprocess.rs:124` `let group = meta_map.as_ref().and_then(|m| m.get("group").cloned());`
- `ui/ts/core/wasm-bridge.ts:22` `toggleBind?: (group: string | number) => boolean;`
- `ui/index.html:68` `<div class="android-menu-scale-group">`
- `tests/balloon/balloon-cycle10-typography.test.ts:3` `import { applyGroupProperties } from "../../ui/ts/core/actions/balloon-descript/`
- `crates/ui/src/animation/scheduler/events.rs:98` `for raw_token in group {`
