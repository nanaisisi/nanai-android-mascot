# charset,文字コード

- **規格**: [charset.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/charset/) (ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/charset.md)
- **検索語**: charset
- **対応状況**: ✅ 実装済

## 突合結果

`charset,<文字コード>` を解析して `SurfaceTable::charset` に保持し、未指定時は仕様の既定値 `Shift_JIS` を返す `charset_or_default` を提供している。文字コード変換は `nanai_vfs::open_text_file` により読み込み時に行われる。

## 実装箇所

- `crates/nanai-core/src/descript_parser/tests.rs:19` `assert_eq!(manifest.charset(), Some("Shift_JIS"));`
- `src-tauri/src/commands/ext.rs:48` `let _readme_cs = map.get("readme.charset");`
- `ui/assets/LICENSE-3RD-PARTY.html:4` `<meta charset="UTF-8">`
- `ui/balloon.html:4` `<meta charset="UTF-8" />`
- `tests/core/actions/core-coverage-boost/balloon-descript-coverage.test.ts:114` `"readme.charset": "UTF-8",`
- `crates/nanai-core/src/descript_parser/tests.rs:24` `let content = "charset=UTF-8\nmenu.background.bitmap=menu_bg.png\n";`
