# バックログ

- **規格**: [functions/backlog.md](https://ukatech.shillest.net/ukadoc-ssp/functions/backlog/) (ukadoc-ssp/functions/backlog.md)
- **対応状況**: ✅ 実装済

## 突合結果

右クリックメニュー「バックログ/発言履歴」（`Ctrl+B`）、コマンドパレット、`\\![open,backlogviewer]` によるバックログモーダル表示に対応。ウインドウモード統合や `descript.txt` の枠色指定（`sakura.icon.frame.color.*` 等）は一部未対応。

## 実装箇所

- `src-tauri/src/setup/cli/help.rs:73` `--dump-surface-option <OPTS>     backlog, collision (comma-separated)\n  \`
- `ui/ts/core/actions/menu-action-system.ts:38` `if (action === "backlog") {`
- `ui/ts/ui/command-palette.ts:216` `id: "cmd-backlog",`
- `tests/core/app/app-actions.test.ts:77` `assert.equal(await handle("backlog"), undefined);`
- `src-tauri/src/setup/cli/parser.rs:399` `"backlog" => out.backlog = true,`
- `ui/ts/core/actions/menu-action-system.ts:39` `context.modalManager?.show?.("backlog-modal-content");`
