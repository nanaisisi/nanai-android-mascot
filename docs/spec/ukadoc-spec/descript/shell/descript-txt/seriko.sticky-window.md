# seriko.sticky-window,スコープID,スコープID,...

- **規格**: [seriko.sticky-window.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell/descript-txt/seriko.sticky-window/) (ukadoc-spec/descript/shell/descript-txt/seriko.sticky-window.md)
- **検索語**: seriko.sticky-window
- **対応状況**: ✅ 実装済

## 実装箇所

- `crates/ui/src/resources/manifest/shell_manifest.rs:20` `/// 連動移動スコープ群 (`seriko.sticky-window`)`
- `src-tauri/src/ghost/scan/shell/seriko.rs:45` `.get("seriko.sticky-window")`
- `ui/ts/surface/shell-manifest.ts:776` `* `seriko.sticky-window` のスコープ ID 列を返す`
- `tests/surface/seriko-shell-descript.test.ts:90` `descript: { properties: { "seriko.sticky-window": "0,1" } },`
- `src-tauri/src/ghost/scan/shell/seriko.rs:110` `props.insert("seriko.sticky-window".to_string(), "0,1".to_string());`
- `ui/ts/surface/shell-manifest.ts:782` `manifest?.descript?.properties?.["seriko.sticky-window"],`
