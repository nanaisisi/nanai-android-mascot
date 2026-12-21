# \![execute,network,disconnect,名前,オプション...]

- **規格**: [bang-execute-network-disconnect.md](https://ukatech.shillest.net/ukadoc-spec/list/sakura-script/misc/bang-execute-network-disconnect/) (ukadoc-spec/list/sakura-script/misc/bang-execute-network-disconnect.md)
- **検索語**: execute,network,disconnect
- **対応状況**: ✅ 実装済

## 突合結果

実装コードに「execute,network,disconnect」が見つからない。


## 実装箇所

- `crates/nam-engine/src/saori/codec.rs:27` `pub fn execute(args: Vec<String>) -> Self {`
- `src-tauri/src/commands/install/archive/extraction.rs:129` `.map_err(|e| format!("Failed to execute expand.exe: {}", e))?;`
- `ui/ts/core/wasm/pkg/nam_wasm.d.ts:233` `export type SakuraCommandName = "open:inputbox" | "open:passwordinput" | "open:t`
- `ui/ts/ui/modal/modal-settings-handlers.ts:1336` `const execBtn = document.getElementById("execute-script-input-btn");`
- `tests/ghost/command-handler/sakura-command-handler/cycle9-commands.test.ts:141` `it("handles execute commands (execute:*, execute,emptyrecyclebin, filewatch, pin`
- `crates/nam-engine/src/saori/mod.rs:69` `Some(internal::execute(&module, inline_fn.as_deref(), req, env))`
