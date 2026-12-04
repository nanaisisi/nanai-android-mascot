# developer.log.ログ種別(名前).count

- **規格**: [developer.log.-.count-2.md](https://ukatech.shillest.net/ukadoc-spec/list/propertysystem/property-system/developer.log.-.count-2/) (ukadoc-spec/list/propertysystem/property-system/developer.log.-.count-2.md)
- **検索語**: developer.log.
- **対応状況**: ⚠️ 一部対応

## 突合結果

実装コードに「developer.log.」が見つからない。


## 実装箇所

- `src-tauri/src/shiori/property/tests.rs:172` `assert_eq!(evaluate_property_query("developer.log.error.count"), "0");`
- `src-tauri/src/shiori/property/tests.rs:173` `assert_eq!(evaluate_property_query("developer.log.error.index(0)"), "");`
