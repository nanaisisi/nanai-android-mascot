# sakura.name,名前

- **規格**: [sakura.name.md](https://ukatech.shillest.net/ukadoc-spec/descript_ghost.html#descript-txt) (ukadoc-spec/descript/ghost/descript-txt/sakura.name.md)
- **検索語**: sakura.name
- **対応状況**: ✅ 実装済

## 突合結果

`src-tauri/src/ghost/scan/directory/manifest/parser.rs` および `crates/nanai-core/src/descript_parser/types.rs` において本体（\0）表示名 `sakura.name` のパースおよび `GhostInfo.sakura_name` へのバインドが完全実装済み。

## 実装箇所

- `crates/nanai-core/src/descript_parser/types.rs:56` `/// 桜側キャラクター名 (`sakura.name`)`
- `src-tauri/src/commands/install/archive/mod.rs:254` `for key in ["name", "sakura.name"] {`
- `tests/ui/verification-suite.test.ts:43` `const displayName = props.name ?? props["sakura.name"] ?? "";`
- `crates/nanai-core/src/descript_parser/types.rs:58` `self.get("sakura.name")`
- `src-tauri/src/commands/install/archive/mod.rs:316` `// Case-insensitive match on sakura.name`
- `tests/ui/verification-suite.test.ts:46` `"mock_nanai: name or sakura.name should be present",`
