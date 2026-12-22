# OnArchiveViewerOpen

- **規格**: [OnArchiveViewerOpen.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#OnArchiveViewerOpen) (ukadoc-spec/list/shiori-event/file-drop/OnArchiveViewerOpen.md)
- **検索語**: OnArchiveViewerOpen
- **対応状況**: ⚠️ 一部対応
- **プラットフォーム**: Desktop専用（OS直接ファイルD&D。AndroidはIntent共有/ファイルピッカーで代替）

## 突合結果

OnArchiveViewerOpen ファイルドロップ/外部連携SHIORIイベント通知処理を実装 (ui/js/ghost/shiori-notify.js -> sendShioriNotify).

## 実装箇所

- `ui/ts/ghost/shiori-protocol.ts:105` `ARCHIVE_VIEWER_OPEN: "OnArchiveViewerOpen",`
- `ui/ts/ghost/shiori-notify/input-events.ts:37` `| "OnArchiveViewerOpen"`
