# rateofuselist(名前).bootminuteweekly

- **規格**: [rateofuselist-.bootminuteweekly.md](https://ukatech.shillest.net/ukadoc-spec/list/propertysystem/property-system/rateofuselist-.bootminuteweekly/) (ukadoc-spec/list/propertysystem/property-system/rateofuselist-.bootminuteweekly.md)
- **検索語**: rateofuselist
- **対応状況**: ⚠️ 一部対応

## 突合結果

実装コードに「rateofuselist」が見つからない。


## 実装箇所

- `src-tauri/src/shiori/property/tests.rs:181` `evaluate_property_query("rateofuselist.index(0).bootminute"),`
- `src-tauri/src/shiori/property/tests.rs:185` `evaluate_property_query("rateofuselist.index(0).percent"),`
- `src-tauri/src/shiori/property/tests.rs:188` `assert_eq!(evaluate_property_query("rateofuselist.index(0).name"), "");`
- `src-tauri/src/shiori/property/evaluator/dynamic_rules.rs:98` `if q.starts_with("rateofuselist") {`
