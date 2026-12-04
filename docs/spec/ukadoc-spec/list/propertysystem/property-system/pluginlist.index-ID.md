# pluginlist.index(ID).汎用プロパティ名

- **規格**: [pluginlist.index-ID.md](https://ukatech.shillest.net/ukadoc-spec/list/propertysystem/property-system/pluginlist.index-ID/) (ukadoc-spec/list/propertysystem/property-system/pluginlist.index-ID.md)
- **検索語**: pluginlist.index
- **対応状況**: ⚠️ 一部対応

## 突合結果

実装コードに「pluginlist.index」が見つからない。


## 実装箇所

- `src-tauri/src/shiori/property/tests.rs:175` `assert_eq!(evaluate_property_query("pluginlist.index(0).ext"), "");`
- `src-tauri/src/shiori/property/evaluator/dynamic_rules.rs:83` `if q.starts_with("headlinelist.index(") || q.starts_with("pluginlist.index(") {`
