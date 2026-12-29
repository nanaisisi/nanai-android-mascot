# installedballoonname

- **規格**: [installedballoonname.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#installedballoonname) (ukadoc-spec/list/shiori-event/notify/installedballoonname.md)
- **検索語**: installedballoonname
- **対応状況**: ✅ 実装済

## 突合結果

`ui/ts/ghost/ghost.ts` (`selectGhost`) が `scan_balloons`（対象ゴーストの専用バルーン先頭・共有バルーン後続、他ゴースト専用バルーン除外）で一覧を同期し、`ui/ts/ghost/shiori-notify/ghost-lifecycle/boot.ts` が SHIORI `NOTIFY installedballoonname` を送信する（SSP 2.9.54 準拠）。

## 実装箇所

- `ui/ts/ghost/ghost.ts` `selectGhost`
- `ui/ts/ghost/shiori-notify/ghost-lifecycle/boot.ts` `await this.sendShioriNotify("installedballoonname", balloonNames);`
- `src-tauri/src/commands/shell/balloon/info.rs` `scan_balloons_for_ghost_dir`
