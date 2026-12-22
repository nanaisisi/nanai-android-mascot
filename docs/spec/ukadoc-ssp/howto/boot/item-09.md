# 3. インストール画面で確認する

- **規格**: [boot.md](../../../../ukadoc-ssp/howto/boot.md) ([公式版](https://ukatech.shillest.net/ukadoc-ssp/howto-boot.html))
- **検索語**: install
- **対応状況**: ✅ 実装済

## 突合結果

インストール先・ショートカット作成等のインストール画面確認項目。


## 実装箇所

- `crates/nam-engine/src/tests/vfs_files.rs:11` `"/../../assets/ghost/mock_nanai/install.txt"`
- `src-tauri/src/lib.rs:102` `let _ = commands::install::install_ghost_archive(`
- `ui/ts/core/actions/ghost-actions.ts:24` `} from "./ghost-install-action.js";`
- `ui/ts/ui/command-palette.ts:92` `id: "cmd-install-ghost",`
- `tests/core/actions/install-protocol.test.ts:6` `import "./install-protocol/install-constants.test.js";`
- `crates/nam-engine/src/update/parser/install_manifest.rs:33` `.or_else(|| map.get("install.accept").cloned());`
