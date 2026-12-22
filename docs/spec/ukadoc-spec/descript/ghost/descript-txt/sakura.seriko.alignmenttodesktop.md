# sakura.seriko.alignmenttodesktop,位置情報

- **規格**: [sakura.seriko.alignmenttodesktop.md](https://ukatech.shillest.net/ukadoc-spec/descript_ghost.html#descript-txt) (ukadoc-spec/descript/ghost/descript-txt/sakura.seriko.alignmenttodesktop.md)
- **検索語**: sakura.seriko.alignmenttodesktop
- **対応状況**: ✅ 実装済

## 突合結果

`crates/nanai-core/src/descript_parser/types.rs` の `alignment_to_desktop()` において `sakura.seriko.alignmenttodesktop` ディレクティブのパースおよび取得が完全実装済み。

## 実装箇所

- `crates/nanai-core/src/descript_parser/types.rs:220` `/// デスクトップ位置揃え設定 (`seriko.alignmenttodesktop`, `sakura.seriko.alignmenttodesktop`
- `src-tauri/src/ghost/scan/shell/seriko.rs:55` `.get("sakura.seriko.alignmenttodesktop")`
- `ui/ts/surface/shell-manifest.ts:797` `? "sakura.seriko.alignmenttodesktop"`
- `tests/surface/seriko-shell-descript.test.ts:105` `"sakura.seriko.alignmenttodesktop": "bottom",`
- `crates/nanai-core/src/descript_parser/types.rs:223` `.or_else(|| self.get("sakura.seriko.alignmenttodesktop"))`
- `tests/surface/seriko-shell-descript.test.ts:129` `"sakura.seriko.alignmenttodesktop": "bottom",`
