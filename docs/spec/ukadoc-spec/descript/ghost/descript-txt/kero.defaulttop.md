# kero.defaulttop,Y座標

- **規格**: [kero.defaulttop.md](https://ukatech.shillest.net/ukadoc-spec/descript_ghost.html#descript-txt) (ukadoc-spec/descript/ghost/descript-txt/kero.defaulttop.md)
- **検索語**: kero.defaulttop
- **対応状況**: ⚠️ 一部対応

## 突合結果

`crates/nanai-core/src/descript_parser/types.rs` の `kero_default_pos()` および SHIORI セーフティプロパティ評価系において `kero.defaulttop` のパース・参照が完全実装済み。

## 実装箇所

- `src-tauri/src/shiori/property/evaluator/static_rules.rs:48` `"kero.defaultleft" | "kero.defaulttop" | "kero.defaultx" | "kero.defaulty" => "0`
