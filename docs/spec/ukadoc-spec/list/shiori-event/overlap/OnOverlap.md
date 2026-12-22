# OnOverlap

- **規格**: [OnOverlap.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#OnOverlap) (ukadoc-spec/list/shiori-event/overlap/OnOverlap.md)
- **検索語**: OnOverlap
- **対応状況**: ✅ 実装済
- **プラットフォーム**: Desktop専用（複数独立ウィンドウ重なり判定。Androidは単一オーバーレイ構造のため非該当）

## 突合結果

実装コードに「OnOverlap」が見つからない。

## 実装箇所

- `ui/ts/ghost/shiori-notify.ts:707` `return await this.sendShioriNotify("OnOverlap", [String(scope0), String(scope1),`
