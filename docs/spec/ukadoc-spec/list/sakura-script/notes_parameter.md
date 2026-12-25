# さくらスクリプトの引数

- **規格**: [notes_parameter.md](https://ukatech.shillest.net/ukadoc-spec/list_sakura_script.html#notes_parameter) (ukadoc-spec/list/sakura-script/notes_parameter.md)
- **検索語**: notes_parameter.md
- **対応状況**: ✅ 実装済

## 突合結果

さくらスクリプトの `[ ]` 内引数（カンマ区切りの位置引数と `--名前=値` / `--フラグ` 形式の名前つきオプション引数）の仕様解説文書。`crates/nam-wasm/src/sakura/sakura_script/parser/helpers.rs` の `parse_bracket_arg` / `split_bracket_args` および `crates/nam-engine/src/script/parser/mod.rs` にて引数分割・パースを実装。

## 実装箇所

- `crates/nam-wasm/src/sakura/sakura_script/parser/helpers.rs:3` `pub fn split_bracket_args(arg: &str) -> Vec<String>`
- `crates/nam-wasm/src/sakura/sakura_script/parser/helpers.rs:26` `pub fn parse_bracket_arg<I: Iterator<Item = char>>(`
- `crates/nam-engine/src/script/parser/mod.rs`
