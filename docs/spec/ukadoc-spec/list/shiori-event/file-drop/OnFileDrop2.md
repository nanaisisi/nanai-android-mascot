# OnFileDrop2

- **規格**: [OnFileDrop2.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#OnFileDrop2) (ukadoc-spec/list/shiori-event/file-drop/OnFileDrop2.md)
- **検索語**: OnFileDrop2
- **対応状況**: ⚠️ 一部対応
- **プラットフォーム**: Desktop専用（OS直接ファイルD&D。AndroidはIntent共有/ファイルピッカーで代替）

## 突合結果

OnFileDrop2 ファイルドロップ/外部連携SHIORIイベント通知処理を実装 (ui/js/ghost/shiori-notify.js -> sendShioriNotify).

## 実装箇所

- `ui/ts/ghost/shiori-protocol.ts:100` `FILE_DROP2: "OnFileDrop2",`
- `ui/ts/ghost/shiori-notify/input-events.ts:32` `| "OnFileDrop2"`
