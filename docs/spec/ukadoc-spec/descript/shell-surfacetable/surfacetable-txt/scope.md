# scope,数値

- **規格**: [scope.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/scope/) (ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/scope.md)
- **検索語**: scope
- **対応状況**: ✅ 対応済 (`surfacetable/parser.rs`, `types.rs`, `modal-settings-handlers.ts`)

## 突合結果

グループ内の `scope,<数値>` を `SurfTableGroup::scope` に格納し、サーフィステスト UI でのグループ別スコープ選択・適用に反映している。

## 実装箇所

- `crates/ui/src/resources/surfacetable/types.rs` `SurfTableGroup::scope`
- `crates/ui/src/resources/surfacetable/parser.rs` `"scope"` ハンドラ（グループ内優先）
- `ui/ts/surface/shell-manifest.ts` `RawSurfTableGroup.scope`
- `ui/ts/ui/modal-settings-handlers.ts` `setupSurfaceTestListeners`（`group.scope` を使用）
