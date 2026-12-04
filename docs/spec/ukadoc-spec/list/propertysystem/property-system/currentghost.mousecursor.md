# currentghost.mousecursor

- **規格**: [currentghost.mousecursor.md](https://ukatech.shillest.net/ukadoc-spec/list/propertysystem/property-system/currentghost.mousecursor/) (ukadoc-spec/list/propertysystem/property-system/currentghost.mousecursor.md)
- **検索語**: currentghost.mousecursor
- **対応状況**: ⚠️ 一部対応

## 突合結果

実装コードに「currentghost.mousecursor」が見つからない。


## 実装箇所

- `src-tauri/src/shiori/property/tests.rs:143` `assert_eq!(evaluate_property_query("currentghost.mousecursor"), "");`
- `src-tauri/src/shiori/property/tests.rs:145` `evaluate_property_query("currentghost.mousecursor.arrow"),`
- `src-tauri/src/shiori/property/tests.rs:148` `assert_eq!(evaluate_property_query("currentghost.mousecursor.hand"), "");`
- `src-tauri/src/shiori/property/evaluator/static_rules.rs:64` `"currentghost.mousecursor"`
- `src-tauri/src/shiori/property/evaluator/static_rules.rs:65` `| "currentghost.mousecursor.arrow"`
