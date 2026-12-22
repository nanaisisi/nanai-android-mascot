# kero.seriko.alignmenttodesktop,位置情報

- **規格**: [kero.seriko.alignmenttodesktop.md](https://ukatech.shillest.net/ukadoc-spec/descript_ghost.html#descript-txt) (ukadoc-spec/descript/ghost/descript-txt/kero.seriko.alignmenttodesktop.md)
- **検索語**: kero.seriko.alignmenttodesktop
- **対応状況**: ✅ 実装済

## 突合結果

`crates/nanai-core/src/descript_parser/types.rs` の `kero_alignment_to_desktop()` において `kero.seriko.alignmenttodesktop` ディレクティブのパースおよび取得が完全実装済み。

## 実装箇所

- `crates/nanai-core/src/descript_parser/types.rs:220` `/// デスクトップ位置揃え設定 (`seriko.alignmenttodesktop`, `sakura.seriko.alignmenttodesktop`
- `src-tauri/src/ghost/scan/shell/seriko.rs:61` `.get("kero.seriko.alignmenttodesktop")`
- `ui/ts/surface/shell-manifest.ts:799` `? "kero.seriko.alignmenttodesktop"`
- `tests/surface/seriko-shell-descript.test.ts:106` `"kero.seriko.alignmenttodesktop": "top",`
- `crates/nanai-core/src/descript_parser/types.rs:224` `.or_else(|| self.get("kero.seriko.alignmenttodesktop"))`
- `src-tauri/src/ghost/scan/shell/seriko.rs:112` `"kero.seriko.alignmenttodesktop".to_string(),`
