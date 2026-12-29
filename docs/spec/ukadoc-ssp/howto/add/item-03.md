# パッケージファイルについて

- **規格**: [add.md](../../../../ukadoc-ssp/howto/add.md) ([公式版](https://ukatech.shillest.net/ukadoc-ssp/howto-add.html))
- **検索語**: install_ghost_archive
- **対応状況**: ✅ 実装済

## 突合結果

.nar / .zip のドラッグ＆ドロップ、ファイル選択、Ghost/Balloon 自動仕分け。

## 実装箇所

- `src-tauri/src/lib.rs:102` `let _ = commands::install::install_ghost_archive(`
- `ui/ts/core/actions/ghost-install-action.ts:327` `"install_ghost_archive",`
- `tests/ghost/ssp-recent-updates-and-pacing.test.ts:209` `if (cmd === "install_ghost_archive") {`
- `src-tauri/src/commands/install/mod.rs:41` `install_ghost_archive(`
- `tests/ghost/ssp-recent-updates-and-pacing.test.ts:253` `i.cmd === "install_ghost_archive" &&`
- `src-tauri/src/commands/install/mod.rs:53` `pub async fn install_ghost_archive(`
