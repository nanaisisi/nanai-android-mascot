# charset,文字コード

- **規格**: [charset.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/charset/) (ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/charset.md)
- **検索語**: charset
- **対応状況**: ✅ 対応済 (`surfacetable/parser.rs`, `types.rs`)

## 突合結果

`charset,<文字コード>` を解析して `SurfaceTable::charset` に保持し、未指定時は仕様の既定値 `Shift_JIS` を返す `charset_or_default` を提供している。文字コード変換は `nanai_vfs::open_text_file` により読み込み時に行われる。

## 実装箇所

- `crates/ui/src/resources/surfacetable/parser.rs` `"charset"` ハンドラ
- `crates/ui/src/resources/surfacetable/types.rs` `SurfaceTable::charset`, `SurfaceTable::charset_or_default`
- `crates/ui/src/resources/shell/core.rs` `open_text_file` による読み込み
