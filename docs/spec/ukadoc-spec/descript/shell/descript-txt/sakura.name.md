# sakura.name,名前

- **規格**: [sakura.name.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell/descript-txt/sakura.name/) (ukadoc-spec/descript/shell/descript-txt/sakura.name.md)
- **検索語**: sakura.name
- **対応状況**: ✅ 実装済

## 突合結果

ghost/scan.rs 等で descript の値を読込している。表示・動作への反映は個別未確認。

## 実装箇所

- `crates/nanai-core/src/descript_parser/types.rs:56` `/// 桜側キャラクター名 (`sakura.name`)`
- `src-tauri/src/commands/install/archive/mod.rs:254` `for key in ["name", "sakura.name"] {`
- `tests/ui/verification-suite.test.ts:43` `const displayName = props.name ?? props["sakura.name"] ?? "";`
- `crates/nanai-core/src/descript_parser/types.rs:58` `self.get("sakura.name")`
- `src-tauri/src/commands/install/archive/mod.rs:316` `// Case-insensitive match on sakura.name`
- `tests/ui/verification-suite.test.ts:46` `"mock_nanai: name or sakura.name should be present",`
