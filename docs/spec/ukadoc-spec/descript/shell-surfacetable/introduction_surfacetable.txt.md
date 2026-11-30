# surfacetable.txt

- **規格**: [introduction_surfacetable.txt.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell-surfacetable/introduction_surfacetable.txt/) (ukadoc-spec/descript/shell-surfacetable/introduction_surfacetable.txt.md)
- **検索語**: surfacetable.txt
- **対応状況**: ✅ 対応済

## 突合結果

`crates/ui/src/resources/surfacetable/parser.rs` にて `surfacetable.txt`（`//` コメント、インデント、`group` ブロック、各種ヘッダ・ID 定義）を解析し、`Shell::load` から読み込まれる。

## 実装箇所

- `crates/ui/src/resources/surfacetable/parser.rs` `parse_surface_table`
- `crates/ui/src/resources/surfacetable/types.rs` `SurfaceTable`, `SurfTableGroup`, `SurfTableEntry`
- `crates/ui/src/resources/shell/core.rs` `resolve_vfs_path(directory, "surfacetable.txt")`
- `ui/ts/surface/shell-manifest.ts` `RawSurfaceTable`
- `ui/ts/ui/modal-settings-handlers.ts` `setupSurfaceTestListeners`
