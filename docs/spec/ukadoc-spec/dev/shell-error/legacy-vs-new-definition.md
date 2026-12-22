# 旧定義/新定義がどうこう言われた

- **規格**: [shell-error.md](../../../../ukadoc-spec/dev/shell-error.md) ([公式版](https://ukatech.shillest.net/ukadoc-spec/dev_shell_error.html))
- **検索語**: surfaces.txt
- **対応状況**: ✅ 実装済

## 突合結果

surfaces.txt の旧定義・新定義双方の構文パースに対応。

## 実装箇所

- `crates/nanai-core/src/surface/surfaces_parser/mod.rs:1` `//! `surfaces.txt` (UKADOC / SSP 仕様準拠) 高速パーサーモジュール`
- `src-tauri/src/commands/shell/mod.rs:3` `//! ukadoc-spec のシェル定義（descript.txt / surfaces.txt / surfacetable.txt）`
- `ui/ts/core/config.ts:21` `surfacesTxt: "surfaces.txt",`
- `tests/ghost/conformance-ghost.test.ts:74` `it("3. parses surfaces.txt, verifies collision hit/miss, and computes compositio`
- `crates/nanai-core/src/surface/surfaces_parser/parser/core.rs:1` `//! `surfaces.txt` メイン構造化パース処理`
- `src-tauri/src/setup/cli/offline_dump.rs:244` `let main_path = shell_dir.join("surfaces.txt");`
