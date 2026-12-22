# OnOtherObjectDropping

- **規格**: [OnOtherObjectDropping.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#OnOtherObjectDropping) (ukadoc-spec/list/shiori-event/file-drop/OnOtherObjectDropping.md)
- **検索語**: OnOtherObjectDropping
- **対応状況**: ⚠️ 一部対応
- **プラットフォーム**: Desktop専用（OS直接ファイルD&D。AndroidはIntent共有/ファイルピッカーで代替）

## 突合結果

OnOtherObjectDropping ファイルドロップ/外部連携SHIORIイベント通知処理を実装 (ui/js/ghost/shiori-notify.js -> sendShioriNotify).

## 実装箇所

- `ui/ts/ghost/shiori-protocol.ts:112` `OTHER_OBJECT_DROPPING: "OnOtherObjectDropping",`
- `ui/ts/ghost/shiori-notify/input-events.ts:44` `| "OnOtherObjectDropping"`
