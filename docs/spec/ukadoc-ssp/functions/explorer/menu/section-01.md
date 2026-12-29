# 共通する項目

- **規格**: [explorer/menu.md](../../../../../../docs/ukadoc-ssp/functions/explorer/menu.md) ([公式版](https://ukatech.shillest.net/ukadoc-ssp/explorer-menu.html))
- **対応状況**: ⚠️ 一部対応

## 突合結果

エクスプローラの「フォルダ（グループ）移動」について、ゴースト（`move_ghost_to_folder`）および共有バルーン（`move_balloon_to_folder`）の移動を実装。SSP 2.9.54 に準拠し、起動中ゴースト・使用中バルーンに加えてゴースト専用バルーンを移動対象外として UI 無効化およびバックエンド拒否で保護する。他の共通コンテキストメニュー項目（配布元 URL・README・アンインストール等の直接メニュー）は一部未実装。

## 実装箇所

- `src-tauri/src/commands/shell/balloon/info.rs` `is_private_balloon_path` / `move_balloon_to_folder`
- `src-tauri/src/commands/shell/ghost.rs` `move_ghost_to_folder`
- `ui/ts/ui/modal/modal-explorer.ts` `updateMoveFolderButtonState`
- `tests/ui/modal/modal-explorer.test.ts` `setupExplorerListeners balloon tab renders private balloon icon and blocks folder move for private/in-use balloons (SSP 2.9.54)`
