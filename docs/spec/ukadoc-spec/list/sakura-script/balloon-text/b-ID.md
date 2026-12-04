# \b[ID番号]

- **規格**: [b-ID.md](https://ukatech.shillest.net/ukadoc-spec/list/sakura-script/balloon-text/b-ID/) (ukadoc-spec/list/sakura-script/balloon-text/b-ID.md)
- **検索語**: \b
- **対応状況**: ✅ 実装済

## 突合結果

`\b[n]`, `\b[-1]`, `\b0`～`\b9` などのバルーン切り替え・非表示制御コマンドのパースおよび `Balloon(i32)` コマンド処理を完備 (`crates/ui/src/script/parser/mod.rs`, `src-tauri/src/commands/window/balloon_window/show.rs`)。

## 実装箇所

- `crates/nanai-core/src/sakura/sakura_player.rs:16` `/// バルーンの切り替え (\b[0])`
- `src-tauri/src/commands/window/balloon_window/show/handlers/mod.rs:50` `/// 独立バルーン（スコープ N）ウィンドウ非表示コマンド (\b[-1])`
- `ui/ts/core/events/setup.ts:166` `const clsMatch = /\bchar-balloon-(\d+)\b/.exec(balloonEl.className || "");`
- `ui/ts/ui/compliance/balloon-probes.ts:160` `const specName = "\\p[2] / \\s[20] / \\b[0] タグトークナイズ";`
- `tests/balloon/balloon-choice-dispatch.test.ts:83` `return { status: 200, value: "\\b[-1]\\e" };`
- `crates/nanai-core/src/sakura/sakura_script/tests.rs:20` `let script = "\\q[選択肢,id1]\\_a[anchor_id]リンク文字\\_a\\b[0]\\i[10]";`
