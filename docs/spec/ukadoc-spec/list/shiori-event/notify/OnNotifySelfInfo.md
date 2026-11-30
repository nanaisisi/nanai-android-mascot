# OnNotifySelfInfo

- **規格**: [OnNotifySelfInfo.md](https://ukatech.shillest.net/ukadoc-spec/list/shiori-event/notify/OnNotifySelfInfo/) (ukadoc-spec/list/shiori-event/notify/OnNotifySelfInfo.md)
- **検索語**: OnNotifySelfInfo
- **対応状況**: ✅ 実装済

## 突合結果

`OnNotifySelfInfo`（Reference0〜6: ゴースト名 / 本体側名 / 相方側名 / シェル名 / シェル絶対パス / バルーン名 / バルーン絶対パス）を実装済み。起動時（`sendBootNotifyEvents`）およびバルーン・シェル切り替え時に `get_balloon_identity` で `descript.txt` の `name` と絶対パスを取得して送信する。

## 実装箇所

- `ui/ts/ghost/shiori-notify/environment.ts:38` `return await this.sendShioriNotify("OnNotifySelfInfo", [`
- `ui/ts/ghost/shiori-notify/ghost-lifecycle/boot.ts:71` `async sendSelfInfoNotify(this: BootContext)`
- `src-tauri/src/commands/shell/balloon/manifest.rs:148` `pub fn get_balloon_identity(`
