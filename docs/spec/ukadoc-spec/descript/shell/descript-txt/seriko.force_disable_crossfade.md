# seriko.force_disable_crossfade,値

- **規格**: [seriko.force_disable_crossfade.md](https://ukatech.shillest.net/ukadoc-spec/descript/shell/descript-txt/seriko.force_disable_crossfade/) (ukadoc-spec/descript/shell/descript-txt/seriko.force_disable_crossfade.md)
- **検索語**: seriko.force_disable_crossfade
- **対応状況**: ✅ 実装済

## 実装箇所

- `crates/ui/src/resources/manifest/shell_manifest.rs:16` `/// クロスフェード強制無効化 (`seriko.force_disable_crossfade`)`
- `src-tauri/src/ghost/scan/shell/seriko.rs:32` `.get("seriko.force_disable_crossfade")`
- `ui/ts/surface/shell-manifest.ts:754` `* `seriko.force_disable_crossfade` が有効（`1` または `true`）か判定する`
- `tests/surface/seriko-shell-descript.test.ts:47` `descript: { properties: { "seriko.force_disable_crossfade": "1" } },`
- `src-tauri/src/ghost/scan/shell/seriko.rs:106` `"seriko.force_disable_crossfade".to_string(),`
- `ui/ts/surface/shell-manifest.ts:760` `manifest?.descript?.properties?.["seriko.force_disable_crossfade"];`
