# history.ghost(ゴースト名/パス).汎用プロパティ名

- **規格**: [history.ghost.md](https://ukatech.shillest.net/ukadoc-spec/list/propertysystem/property-system/history.ghost/) (ukadoc-spec/list/propertysystem/property-system/history.ghost.md)
- **検索語**: history.ghost
- **対応状況**: ⚠️ 一部対応

## 突合結果

実装コードに「history.ghost」が見つからない。


## 実装箇所

- `src-tauri/src/shiori/property/tests.rs:176` `assert_eq!(evaluate_property_query("history.ghost.count"), "0");`
- `src-tauri/src/shiori/property/tests.rs:177` `assert_eq!(evaluate_property_query("history.ghost.index(0)"), "");`
- `src-tauri/src/shiori/property/evaluator/dynamic_rules.rs:87` `if q.starts_with("history.ghost")`
