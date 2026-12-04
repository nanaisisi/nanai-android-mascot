# seriko.dpi,推奨DPI

- **規格**: [seriko.dpi.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell/descript-txt/seriko.dpi/) (ukadoc-spec/descript/shell/descript-txt/seriko.dpi.md)
- **検索語**: seriko.dpi
- **対応状況**: ✅ 実装済

## 実装箇所

- `crates/ui/src/resources/manifest/shell_manifest.rs:14` `/// 推奨 DPI (`seriko.dpi`)`
- `src-tauri/src/ghost/scan/shell/seriko.rs:27` `.get("seriko.dpi")`
- `ui/ts/surface/shell-manifest.ts:733` `* `seriko.dpi` を取得する（未設定・不正値の場合は 96）`
- `tests/surface/seriko-shell-descript.test.ts:18` `getSerikoDpi({ descript: { properties: { "seriko.dpi": "144" } } }),`
- `src-tauri/src/ghost/scan/shell/seriko.rs:104` `props.insert("seriko.dpi".to_string(), "144".to_string());`
- `ui/ts/surface/shell-manifest.ts:738` `const raw = manifest?.descript?.properties?.["seriko.dpi"];`
