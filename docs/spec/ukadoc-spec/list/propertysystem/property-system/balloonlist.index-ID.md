# balloonlist.index(ID).汎用プロパティ名

- **規格**: [balloonlist.index-ID.md](https://ukatech.shillest.net/ukadoc-spec/list_propertysystem.html#balloonlist.index-ID) (ukadoc-spec/list/propertysystem/property-system/balloonlist.index-ID.md)
- **検索語**: balloonlist.index
- **対応状況**: ⚠️ 一部対応

## 突合結果

`evaluate_balloonlist_property` (`src-tauri/src/shiori/property/evaluator/mod.rs`) および `get_system_property` (`src-tauri/src/shiori/property/mod.rs`) にて `balloonlist.index(ID)` を動的評価する。SSP 2.9.54 に従い、対象ゴーストの専用バルーンを先頭に並べ、その後に共有バルーンが続く順序で返す。

## 実装箇所

- `src-tauri/src/shiori/property/evaluator/mod.rs` `evaluate_balloonlist_property`
- `src-tauri/src/shiori/property/mod.rs` `get_system_property`
- `src-tauri/src/shiori/property/tests.rs` `test_balloonlist_properties_with_private_balloon_precedence`
