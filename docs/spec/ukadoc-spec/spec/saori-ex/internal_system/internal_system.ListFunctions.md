# ListFunctions

- **規格**: [internal_system.ListFunctions.md](https://ukatech.shillest.net/ukadoc-spec/spec_saori_ex.html#internal_system.ListFunctions) (ukadoc-spec/spec/saori-ex/internal_system/internal_system.ListFunctions.md)
- **検索語**: ListFunctions
- **対応状況**: ⚠️ 一部対応

## 突合結果

実装コード内に「ListFunctions」を確認（`internal_system` の基本返却のみ）。互換モジュールの命令名返却および `Argument0` 非命令名モジュール（SSP 2.9.53 で `freeze` 追加）に対する空 204 応答は未対応。

## 実装箇所

- `crates/nam-engine/src/saori/internal/mod.rs:55` `functions: &["ListModules", "ListFunctions"],`
