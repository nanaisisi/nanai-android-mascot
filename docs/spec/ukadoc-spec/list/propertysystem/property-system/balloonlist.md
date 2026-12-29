# balloonlist(バルーン名/パス).汎用プロパティ名

- **規格**: [balloonlist.md](https://ukatech.shillest.net/ukadoc-spec/list_propertysystem.html#balloonlist) (ukadoc-spec/list/propertysystem/property-system/balloonlist.md)
- **検索語**: balloonlist
- **対応状況**: ⚠️ 一部対応

## 突合結果

`evaluate_property_query_with_balloons` (`src-tauri/src/shiori/property/evaluator/mod.rs`) および `get_system_property` (`src-tauri/src/shiori/property/mod.rs`) にて、`balloonlist(KEY).name|path|uuid|craftman|craftmanurl` を動的評価する。SSP 2.9.54 に従い、呼び出し対象ゴーストの専用バルーンを先頭・共有バルーンを後続として照合し、パス・フォルダ名・名前一致後に UUID 照合を行う（同名時は専用バルーン優先、他ゴーストの専用バルーンは取得不可）。

## 実装箇所

- `src-tauri/src/shiori/property/evaluator/mod.rs` `evaluate_balloonlist_property` / `evaluate_property_query_with_balloons`
- `src-tauri/src/shiori/property/mod.rs` `get_system_property`
- `src-tauri/src/shiori/property/tests.rs` `test_balloonlist_properties_with_private_balloon_precedence`
