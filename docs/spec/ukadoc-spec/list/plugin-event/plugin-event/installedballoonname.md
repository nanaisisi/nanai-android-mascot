# installedballoonname

- **規格**: [installedballoonname.md](https://ukatech.shillest.net/ukadoc-spec/list_plugin_event.html#installedballoonname) (ukadoc-spec/list/plugin-event/plugin-event/installedballoonname.md)
- **検索語**: installedballoonname
- **対応状況**: ✅ 実装済

## 突合結果

SHIORI 向け `installedballoonname` は `ui/ts/ghost/shiori-notify/ghost-lifecycle/boot.ts` に実装済。なお PLUGIN 向け通知（SSP 2.9.54: ゴースト専用バルーンを含めない共有バルーン一覧のみを `0x01` 区切りで通知）には `scan_shared_balloons` (`src-tauri/src/commands/shell/balloon/info.rs`) を利用する境界として分離済み。

## 実装箇所

- `ui/ts/ghost/shiori-notify/ghost-lifecycle/boot.ts` `await this.sendShioriNotify("installedballoonname", balloonNames);`
- `src-tauri/src/commands/shell/balloon/info.rs` `scan_shared_balloons`
