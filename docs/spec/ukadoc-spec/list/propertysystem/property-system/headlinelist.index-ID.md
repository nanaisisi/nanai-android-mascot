# headlinelist.index(ID).汎用プロパティ名

- **規格**: [headlinelist.index-ID.md](https://ukatech.shillest.net/ukadoc-spec/list/propertysystem/property-system/headlinelist.index-ID/) (ukadoc-spec/list/propertysystem/property-system/headlinelist.index-ID.md)
- **検索語**: headlinelist.index
- **対応状況**: ⚠️ 一部対応

## 突合結果

実装コードに「headlinelist.index」が見つからない。


## 実装箇所

- `src-tauri/src/shiori/property/tests.rs:174` `assert_eq!(evaluate_property_query("headlinelist.index(0)"), "");`
- `src-tauri/src/shiori/property/evaluator/dynamic_rules.rs:83` `if q.starts_with("headlinelist.index(") || q.starts_with("pluginlist.index(") {`
