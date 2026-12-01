# option,オプション1,オプション2,...

- **規格**: [option.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/option/) (ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/option.md)
- **検索語**: option
- **対応状況**: ✅ 対応済 (`surfacetable/types.rs`, `shell-manifest.ts`, `modal-settings-handlers.ts`)

## 突合結果

`option,DisableNoDefineSurfaces` のカンマ区切り解析および、`surfaces.txt` / `surfacetable.txt` のいずれにも未定義のサーフェス ID を無視する判定を実装している。

## 実装箇所

- `crates/ui/src/resources/surfacetable/parser.rs` `"option"` ハンドラ
- `crates/ui/src/resources/surfacetable/types.rs` `SurfaceTable::has_option`, `disable_no_define_surfaces`, `has_surface_id`
- `ui/ts/surface/shell-manifest.ts` `hasDisableNoDefineSurfacesOption`, `isSurfaceAllowedByTable`
- `ui/ts/ui/modal-settings-handlers.ts` `applySurface`
