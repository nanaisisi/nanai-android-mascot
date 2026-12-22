# OnOtherOverlap

- **規格**: [OnOtherOverlap.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#OnOtherOverlap) (ukadoc-spec/list/shiori-event/overlap/OnOtherOverlap.md)
- **検索語**: OnOtherOverlap
- **対応状況**: ✅ 実装済
- **プラットフォーム**: Desktop専用（複数独立ウィンドウ重なり判定。Androidは単一オーバーレイ構造のため非該当）

## 突合結果

実装コードに「OnOtherOverlap」が見つからない。

## 実装箇所

- `ui/ts/ghost/shiori-notify.ts:715` `return await this.sendShioriNotify("OnOtherOverlap", [ghostName, rect]);`
