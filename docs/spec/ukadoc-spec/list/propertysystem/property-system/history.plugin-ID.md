# history.plugin(プラグイン名/パス/ID).汎用プロパティ名

- **規格**: [history.plugin-ID.md](https://ukatech.shillest.net/ukadoc-spec/list/propertysystem/property-system/history.plugin-ID/) (ukadoc-spec/list/propertysystem/property-system/history.plugin-ID.md)
- **検索語**: history.plugin
- **対応状況**: ⚠️ 一部対応

## 突合結果

実装コードに「history.plugin」が見つからない。


## 実装箇所

- `src-tauri/src/shiori/property/tests.rs:179` `assert_eq!(evaluate_property_query("history.plugin.count"), "0");`
- `src-tauri/src/shiori/property/evaluator/dynamic_rules.rs:89` `|| q.starts_with("history.plugin")`
