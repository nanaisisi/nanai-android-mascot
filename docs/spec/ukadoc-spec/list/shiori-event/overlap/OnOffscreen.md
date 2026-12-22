# OnOffscreen

- **規格**: [OnOffscreen.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#OnOffscreen) (ukadoc-spec/list/shiori-event/overlap/OnOffscreen.md)
- **検索語**: OnOffscreen
- **対応状況**: ✅ 実装済
- **プラットフォーム**: Desktop専用（複数独立ウィンドウ重なり判定。Androidは単一オーバーレイ構造のため非該当）

## 突合結果

実装コードに「OnOffscreen」が見つからない。

## 実装箇所

- `ui/ts/ghost/shiori-notify.ts:711` `return await this.sendShioriNotify("OnOffscreen", [String(scope), rect]);`
