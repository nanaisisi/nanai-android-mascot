# group,グループ名

- **規格**: [group.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/group/) (ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/group.md)
- **検索語**: group
- **対応状況**: ✅ 対応済 (`surfacetable/parser.rs`, `shell-manifest.ts`, `modal-settings-handlers.ts`)

## 突合結果

`group,<グループ名> { ... }` ブロックを解析し、`__disabled` グループをサーフィステスト表示対象から除外している。

## 実装箇所

- `crates/ui/src/resources/surfacetable/parser.rs` `"group"` ハンドラ
- `crates/ui/src/resources/surfacetable/types.rs` `SurfTableGroup::is_disabled`, `SurfaceTable::visible_entries`
- `ui/ts/surface/shell-manifest.ts` `getVisibleSurfaceTableGroups`
- `ui/ts/ui/modal-settings-handlers.ts` `setupSurfaceTestListeners`
