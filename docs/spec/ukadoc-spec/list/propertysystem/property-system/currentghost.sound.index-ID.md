# currentghost.sound.index(ID).サウンドプロパティ名

- **規格**: [currentghost.sound.index-ID.md](https://ukatech.shillest.net/ukadoc-spec/list/propertysystem/property-system/currentghost.sound.index-ID/) (ukadoc-spec/list/propertysystem/property-system/currentghost.sound.index-ID.md)
- **検索語**: currentghost.sound.index
- **対応状況**: ⚠️ 一部対応

## 突合結果

実装コードに「currentghost.sound.index」が見つからない。


## 実装箇所

- `src-tauri/src/shiori/property/tests.rs:142` `assert_eq!(evaluate_property_query("currentghost.sound.index(0)"), "");`
- `src-tauri/src/shiori/property/evaluator/dynamic_rules.rs:60` `|| q.starts_with("currentghost.sound.index(")`
