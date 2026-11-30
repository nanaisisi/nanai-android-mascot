# サーフェスID,名前

- **規格**: [ID.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/ID/) (ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/ID.md)
- **検索語**: サーフェスID,名前
- **対応状況**: ✅ 対応済 (`surfacetable/types.rs`, `shell-manifest.ts`, `modal-settings-handlers.ts`)

## 突合結果

`[サーフェスID],[名前]` のパース、先頭エントリの標準サーフェス取得（`SurfTableGroup::default_entry`）、`__parts` の無指定扱い（`SurfTableEntry::is_parts` / `isPartsSurfaceName`）、および名前省略（空文字）による未定義明示を実装している。

## 実装箇所

- `crates/ui/src/resources/surfacetable/types.rs` `SurfTableEntry`, `SurfTableEntry::display_name`, `SurfTableGroup::default_entry`, `SurfaceTable::name_of`
- `crates/ui/src/resources/surfacetable/parser.rs` `is_parts_name`, グループ内エントリ解析
- `ui/ts/surface/shell-manifest.ts` `isPartsSurfaceName`, `getSurfaceDisplayName`
- `ui/ts/ui/modal-settings-handlers.ts` `setupSurfaceTestListeners`
