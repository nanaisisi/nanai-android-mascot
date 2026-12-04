# seriko.zorder,スコープID,スコープID,...

- **規格**: [seriko.zorder.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell/descript-txt/seriko.zorder/) (ukadoc-spec/descript/shell/descript-txt/seriko.zorder.md)
- **検索語**: seriko.zorder
- **対応状況**: ✅ 実装済

## 実装箇所

- `crates/ui/src/resources/manifest/shell_manifest.rs:18` `/// スコープ Z オーダー (`seriko.zorder`)`
- `src-tauri/src/ghost/scan/shell/seriko.rs:40` `.get("seriko.zorder")`
- `ui/ts/surface/shell-manifest.ts:767` `* `seriko.zorder` のスコープ ID 列を返す`
- `tests/surface/seriko-shell-descript.test.ts:76` `descript: { properties: { "seriko.zorder": "1, 0, 2, 1" } },`
- `src-tauri/src/ghost/scan/shell/seriko.rs:109` `props.insert("seriko.zorder".to_string(), "1, 0, 2, 1".to_string());`
- `ui/ts/surface/shell-manifest.ts:772` `return parseScopeIdList(manifest?.descript?.properties?.["seriko.zorder"]);`
