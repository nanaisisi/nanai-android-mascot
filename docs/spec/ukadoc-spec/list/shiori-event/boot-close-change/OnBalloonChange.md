# OnBalloonChange

- **規格**: [OnBalloonChange.md](https://ukatech.shillest.net/ukadoc-spec/list/shiori-event/boot-close-change/OnBalloonChange/) (ukadoc-spec/list/shiori-event/boot-close-change/OnBalloonChange.md)
- **検索語**: OnBalloonChange
- **対応状況**: ✅ 実装済

## 突合結果

バルーン切り替え時に `OnBalloonChange` SHIORI イベントを送信。Reference0 には `descript.txt` の `name`（取得できない場合はディレクトリ名）を渡す。Reference1（切り替え先バルーンパス）は未設定。

## 実装箇所

- `ui/ts/core/actions/balloon-theme-apply.ts:386` `.then(() => gc.sendShioriEvent?.("OnBalloonChange", [balloonDisplayName]))`
- `ui/ts/ghost/command-handler/ghost.ts:76` `await gc.sendShioriEvent("OnBalloonChange", [name, fromBalloon]);`
