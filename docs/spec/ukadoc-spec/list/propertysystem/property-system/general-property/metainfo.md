# metainfo

- **規格**: [metainfo.md](../../../../../../ukadoc-spec/list/propertysystem/property-system/general-property/metainfo.md)
- **検索語**: metainfo
- **対応状況**: ✅ 実装済

## 突合結果

未確認・未実装。


## 実装箇所

- `src-tauri/src/commands/shell/balloon/tests.rs:146` `d.join("metainfo.json"),`
- `tests/ui/verification-suite.test.ts:183` `it("B7: Ghost info view supports metainfo-standard license field (#311)", async `
- `src-tauri/src/commands/shell/balloon/tests.rs:162` `std::fs::write(d.join("metainfo.json"), "{ invalid").unwrap();`
- `src-tauri/src/ghost/scan/descript.rs:26` `path.join("metainfo.json"),`
- `src-tauri/src/ghost/scan/descript.rs:27` `path.join("ghost").join("master").join("metainfo.json"),`
- `src-tauri/src/ghost/scan/descript.rs:40` `"[metainfo-standard] malformed metainfo.json at {:?}: {} (falling back to descri`
