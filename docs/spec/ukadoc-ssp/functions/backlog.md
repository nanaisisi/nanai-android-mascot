# バックログ

- **規格**: [functions/backlog.md](https://ukatech.shillest.net/ukadoc-ssp/functions/backlog/) (ukadoc-ssp/functions/backlog.md)
- **対応状況**: ⚠️ 一部対応

## 突合結果

右クリックメニュー「バックログ/発言履歴」（`Ctrl+B`）、コマンドパレット、`\\![open,backlogviewer]` によるバックログモーダル表示に対応。ウインドウモード統合や `descript.txt` の枠色指定（`sakura.icon.frame.color.*` 等）は一部未対応。

## 実装箇所

- `ui/ts/ui/menu/submenu-renderer.ts:377` `{ action: "backlog", label: "バックログ/発言履歴", shortcut: "Ctrl+B" },`
- `ui/ts/core/actions/menu-action-system.ts:38` `if (action === "backlog") {`
- `ui/ts/ui/command-palette.ts:216` `id: "cmd-backlog",`
- `ui/ts/ghost/command-handler/system/target.ts:208` `if (target === "backlogviewer") {`
