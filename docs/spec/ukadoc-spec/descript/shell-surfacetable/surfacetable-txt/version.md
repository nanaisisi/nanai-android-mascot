# version,数値

- **規格**: [version.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/version/) (ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/version.md)
- **検索語**: version
- **対応状況**: ✅ 対応済 (`surfacetable/parser.rs`, `types.rs`)

## 突合結果

`version,<数値>` を解析し、未指定・不正値時の既定値を仕様通り `1` として保持している。

## 実装箇所

- `crates/ui/src/resources/surfacetable/types.rs` `SurfaceTable::default` (`version: 1`), `SurfaceTable::version`
- `crates/ui/src/resources/surfacetable/parser.rs` `"version"` ハンドラ
- `ui/ts/surface/shell-manifest.ts` `RawSurfaceTable.version`
