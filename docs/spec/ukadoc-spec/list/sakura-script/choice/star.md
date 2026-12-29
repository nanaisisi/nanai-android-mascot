# \*

- **規格**: [star.md](https://ukatech.shillest.net/ukadoc-spec/list_sakura_script.html#star) (ukadoc-spec/list/sakura-script/choice/star.md)
- **検索語**: \*
- **対応状況**: ✅ 実装済

## 突合結果

`\*` (Star) タグによる選択肢入力待ち制御（スクリプト進行の一時停止および選択肢クリック時の進行再開）をコアエンジン・演奏器にて完全実装。

## 実装箇所

- `crates/nam-engine/src/script/command.rs:43` `Star,         // \*`
- `ui/ts/ui/renderers/modal-dialog-system.ts:190` `const clean = p.trim().replace(/^\*/, "");`
- `tests/scripts/generate-release-notes.test.ts:346` `expect(md).not.toMatch(/^- \*\*Dependency Audit\*\*:\s*$/m);`
- `crates/nam-engine/src/script/env.rs:203` `// %* (%\*) 環境変数展開 [pct-star.md]`
- `crates/nam-engine/src/script/parser/executor.rs:115` `Some('*') => callback(SakuraCommand::Star), // \*`
- `crates/nam-engine/src/script/parser/tests.rs:79` `\\*\\![change,ghost,sakura]\\![call,ghost,kero]\`
