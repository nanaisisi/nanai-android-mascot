# currentghost.sound(要素名).サウンドプロパティ名

- **規格**: [currentghost.sound.md](https://ukatech.shillest.net/ukadoc-spec/list/propertysystem/property-system/currentghost.sound/) (ukadoc-spec/list/propertysystem/property-system/currentghost.sound.md)
- **検索語**: currentghost.sound
- **対応状況**: ⚠️ 一部対応

## 突合結果

実装コードに「currentghost.sound」が見つからない。


## 実装箇所

- `src-tauri/src/shiori/property/tests.rs:140` `assert_eq!(evaluate_property_query("currentghost.sound.count"), "0");`
- `src-tauri/src/shiori/property/tests.rs:141` `assert_eq!(evaluate_property_query("currentghost.sound"), "");`
- `src-tauri/src/shiori/property/tests.rs:142` `assert_eq!(evaluate_property_query("currentghost.sound.index(0)"), "");`
- `src-tauri/src/shiori/property/evaluator/dynamic_rules.rs:60` `|| q.starts_with("currentghost.sound.index(")`
- `src-tauri/src/shiori/property/evaluator/static_rules.rs:62` `"currentghost.sound.count" => "0",`
