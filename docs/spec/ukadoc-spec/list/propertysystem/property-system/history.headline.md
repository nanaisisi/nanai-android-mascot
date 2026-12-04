# history.headline(ヘッドライン名/パス).汎用プロパティ名

- **規格**: [history.headline.md](https://ukatech.shillest.net/ukadoc-spec/list/propertysystem/property-system/history.headline/) (ukadoc-spec/list/propertysystem/property-system/history.headline.md)
- **検索語**: history.headline
- **対応状況**: ⚠️ 一部対応

## 突合結果

実装コードに「history.headline」が見つからない。


## 実装箇所

- `src-tauri/src/shiori/property/tests.rs:178` `assert_eq!(evaluate_property_query("history.headline.count"), "0");`
- `src-tauri/src/shiori/property/evaluator/dynamic_rules.rs:88` `|| q.starts_with("history.headline")`
