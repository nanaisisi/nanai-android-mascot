# OnOtherOffscreen

- **規格**: [OnOtherOffscreen.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#OnOtherOffscreen) (ukadoc-spec/list/shiori-event/overlap/OnOtherOffscreen.md)
- **検索語**: OnOtherOffscreen
- **対応状況**: ✅ 実装済
- **プラットフォーム**: Desktop専用（複数独立ウィンドウ重なり判定。Androidは単一オーバーレイ構造のため非該当）

## 突合結果

実装コードに「OnOtherOffscreen」が見つからない。

## 実装箇所

- `ui/ts/ghost/shiori-notify.ts:719` `return await this.sendShioriNotify("OnOtherOffscreen", [ghostName, rect]);`
