# (myballoon)/ バルーンホームディレクトリ

- **規格**: [directory.md](../../../../ukadoc-spec/manual/directory.md) ([公式版](https://ukatech.shillest.net/ukadoc-spec/manual_directory.html))
- **検索語**: scan_balloons, resolve_balloon_dir
- **対応状況**: ✅ 実装済

## 突合結果

`docs/ukadoc-spec/manual/directory.md` の `(myballoon)/`（ベースウェア下で全ゴーストにより共有管理されるバルーンホームディレクトリ）および SSP 2.9.54 のゴースト専用バルーン `(myghost)/balloon/(private_balloon)/` に対応している。`scan_shared_balloons` が共有バルーン格納先（`assets/balloon/`・`balloon/`・`app_data_dir`・`resource_dir`）を走査し、`scan_private_balloons_in_ghost_dir` / `scan_balloons_for_ghost_dir` が対象ゴースト直下の専用バルーンを名前順で先頭に結合する（他ゴーストの専用バルーンは隔離して含めない）。`resolve_balloon_dir_for_ghost` / `resolve_balloon_dir` は対象ゴーストの専用バルーンを最優先で照合し、見つからない場合のみ共有バルーンから解決する。なおバルーンフォルダ内部の個別ファイル仕様の突合は `balloon.md` 配下で管理する。

## 実装箇所

- `src-tauri/src/commands/shell/balloon/info.rs` `scan_private_balloons_in_ghost_dir` / `scan_shared_balloons` / `scan_balloons_for_ghost_dir` / `scan_balloons`
- `src-tauri/src/commands/shell/balloon/info.rs` `resolve_private_balloon_dir_in_ghost` / `resolve_balloon_dir_for_ghost` / `resolve_balloon_dir`
- `ui/ts/ui/menu/submenu-renderer.ts` `invoke("scan_balloons")`
- `ui/ts/ui/renderers/menu-balloon-dressup-renderer.ts` `renderBalloonSubmenu`
- `ui/ts/core/app-actions.ts` `scanBalloons`
