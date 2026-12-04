# activeghostlist.index(ID).ext.拡張プロパティ名

- **規格**: [activeghostlist.index-ID-.ext.md](https://ukatech.shillest.net/ukadoc-spec/list/propertysystem/property-system/activeghostlist.index-ID-.ext/) (ukadoc-spec/list/propertysystem/property-system/activeghostlist.index-ID-.ext.md)
- **検索語**: activeghostlist.index
- **対応状況**: ⚠️ 一部対応

## 突合結果

実装コードに「activeghostlist.index」が見つからない。


## 実装箇所

- `src-tauri/src/shiori/property/tests.rs:150` `assert_eq!(evaluate_property_query("activeghostlist.index(0)"), "");`
- `src-tauri/src/shiori/property/tests.rs:151` `assert_eq!(evaluate_property_query("activeghostlist.index(0).ext"), "");`
- `src-tauri/src/shiori/property/evaluator/dynamic_rules.rs:58` `if q.starts_with("activeghostlist.index(")`
