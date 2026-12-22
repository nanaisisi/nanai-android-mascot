# OnTrayBalloonClick

- **規格**: [OnTrayBalloonClick.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#OnTrayBalloonClick) (ukadoc-spec/list/shiori-event/tray-balloon/OnTrayBalloonClick.md)
- **検索語**: OnTrayBalloonClick
- **対応状況**: ⚠️ 一部対応
- **プラットフォーム**: Win32専用（Windows タスクトレイバルーン通知イベント。Androidは常駐通知へ代替）

## 突合結果

実装コードに「OnTrayBalloonClick」が見つからない。

## 実装箇所

- `ui/ts/ghost/command-handler/system/desktop.ts:78` `await handler.app.ghostController.sendShioriEvent("OnTrayBalloonClick", [`
