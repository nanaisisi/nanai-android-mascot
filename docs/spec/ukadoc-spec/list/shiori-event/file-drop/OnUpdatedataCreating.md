# OnUpdatedataCreating

- **規格**: [OnUpdatedataCreating.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#OnUpdatedataCreating) (ukadoc-spec/list/shiori-event/file-drop/OnUpdatedataCreating.md)
- **検索語**: OnUpdatedataCreating
- **対応状況**: ⚠️ 一部対応
- **プラットフォーム**: Desktop専用（OS直接ファイルD&D。AndroidはIntent共有/ファイルピッカーで代替）

## 突合結果

OnUpdatedataCreating ファイルドロップ/外部連携SHIORIイベント通知処理を実装 (ui/js/ghost/shiori-notify.js -> sendShioriNotify).

## 実装箇所

- `ui/ts/ghost/shiori-protocol.ts:110` `UPDATEDATA_CREATING: "OnUpdatedataCreating",`
- `ui/ts/ghost/shiori-notify/input-events.ts:42` `| "OnUpdatedataCreating"`
