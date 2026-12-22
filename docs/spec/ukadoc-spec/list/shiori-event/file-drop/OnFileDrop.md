# OnFileDrop

- **規格**: [OnFileDrop.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#OnFileDrop) (ukadoc-spec/list/shiori-event/file-drop/OnFileDrop.md)
- **検索語**: OnFileDrop
- **対応状況**: ✅ 実装済
- **プラットフォーム**: Desktop専用（OS直接ファイルD&D。AndroidはIntent共有/ファイルピッカーで代替）

## 突合結果

OnFileDrop ファイルドロップ/外部連携SHIORIイベント通知処理を実装 (ui/js/ghost/shiori-notify.js -> sendShioriNotify).

## 実装箇所

- `ui/ts/ghost/shiori-notify.ts:241` `| "OnFileDrop"`
- `ui/ts/ghost/shiori-notify.ts:242` `| "OnFileDrop2"`
- `ui/ts/ghost/shiori-notify.ts:243` `| "OnFileDropEx"`
- `ui/ts/ghost/shiori-notify.ts:244` `| "OnFileDropped"`
- `ui/ts/ghost/shiori-notify.ts:245` `| "OnFileDropping"`
