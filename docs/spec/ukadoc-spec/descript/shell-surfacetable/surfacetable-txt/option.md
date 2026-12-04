# option,オプション1,オプション2,...

- **規格**: [option.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/option/) (ukadoc-spec/descript/shell-surfacetable/surfacetable-txt/option.md)
- **検索語**: option
- **対応状況**: ✅ 実装済

## 突合結果

`option,DisableNoDefineSurfaces` のカンマ区切り解析および、`surfaces.txt` / `surfacetable.txt` のいずれにも未定義のサーフェス ID を無視する判定を実装している。

## 実装箇所

- `crates/nanai-core/src/sakura/sakura_script/tests.rs:154` `let script = "\\_b[images\\long.png,inline,--option=opaque]テスト\\_x[arg]終了";`
- `src-tauri/src/ghost/scan/directory/filter.rs:17` `println!("🛠️ Developer option entry: {}", trimmed);`
- `ui/assets/LICENSE-3RD-PARTY.html:9172` `the Larger Work may, at their option, further distribute the Covered`
- `ui/ts/ui/command-palette.ts:616` `const options = listbox.querySelectorAll<HTMLLIElement>('[role="option"]');`
- `tests/android/touch/motion/raf-snap.test.ts:27` `it("supports throttleWithRaf option for move handling", () => {`
- `crates/nanai-core/src/sakura/sakura_script/tests.rs:164` `options: vec!["--option=opaque".to_string()],`
