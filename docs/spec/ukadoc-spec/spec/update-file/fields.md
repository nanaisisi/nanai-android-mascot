# update-file : フィールド詳細

- **規格**: [fields.md](https://ukatech.shillest.net/ukadoc-spec/spec_update_file.html#fields) (ukadoc-spec/spec/update-file/fields.md)
- **対応状況**: ✅ 実装済

## 突合結果

`src-tauri/src/commands/update/dau.rs` および UI 側の `parse_update_definition` にて相対パス、MD5、ファイルサイズ、文字コード等のフィールドパース処理を完備。

## 実装箇所

- `crates/nam-engine/src/shiori/protocol/request/parser.rs:77` `let mut fields = first.split_whitespace();`
- `ui/assets/LICENSE-3RD-PARTY.html:307` `boilerplate notice, with the fields enclosed by brackets &quot;[]&quot;`
- `ui/ts/ui/modal/modal-explorer.ts:65` `const fields = [`
- `tests/scripts/generate-release-notes.test.ts:354` `fields: {`
- `crates/nam-engine/src/shiori/protocol/request/parser.rs:78` `let method = fields.next().ok_or_else(|| "empty request".to_string())?;`
- `ui/assets/LICENSE-3RD-PARTY.html:534` `boilerplate notice, with the fields enclosed by brackets &quot;[]&quot;`
