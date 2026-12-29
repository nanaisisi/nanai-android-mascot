# balloonlist.count

- **規格**: [balloonlist.count.md](https://ukatech.shillest.net/ukadoc-spec/list_propertysystem.html#balloonlist.count) (ukadoc-spec/list/propertysystem/property-system/balloonlist.count.md)
- **検索語**: balloonlist.count
- **対応状況**: ⚠️ 一部対応

## 突合結果

`evaluate_balloonlist_property` (`src-tauri/src/shiori/property/evaluator/mod.rs`) および `get_system_property` (`src-tauri/src/shiori/property/mod.rs`) にて `balloonlist.count` を動的評価する。SSP 2.9.54 に従い、対象ゴーストの専用バルーンと共有バルーンの合計件数を返し、他ゴーストの専用バルーンは含めない。

## 実装箇所

- `src-tauri/src/shiori/property/evaluator/mod.rs` `evaluate_balloonlist_property`
- `src-tauri/src/shiori/property/mod.rs` `get_system_property`
- `src-tauri/src/shiori/property/tests.rs` `test_balloonlist_properties_with_private_balloon_precedence`
