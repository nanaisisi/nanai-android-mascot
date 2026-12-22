# descript.txt（Headlineの）

- **規格**: [introduction_descript.txt.md](https://ukatech.shillest.net/ukadoc-spec/descript_headline.html#descript-txt) (ukadoc-spec/descript/headline/descript-txt/introduction_descript.txt.md)
- **検索語**: descript.txt
- **対応状況**: ✅ 実装済

## 突合結果

`src-tauri/src/commands/ext.rs` (`scan_headlines`) においてヘッドラインの `descript.txt` を自動検索・パース・参照する実装が行われている。

## 実装箇所

- `crates/nanai-core/src/balloon/balloon_descript.rs:1` `//! バルーン descript.txt プロパティ検証 & 推薦ゴースト判定エンジン (UKADOC / SSP 準拠)`
- `src-tauri/src/commands/ext.rs:29` `// [descript.txt（Pluginの）]: プラグイン descript.txt 読込`
- `ui/ts/core/config.ts:22` `descriptTxt: "descript.txt",`
- `ui/ts/ui/compliance/balloon-probes.ts:21` `const specName = "descript.txt (validrect/origin/wordwrappoint)";`
- `tests/ghost/conformance-ghost.test.ts:45` `it("2. parses ghost and shell descript.txt and verifies surface assets exist", (`
- `crates/nanai-core/src/descript_parser/mod.rs:1` `//! descript.txt (UKADOC / SSP 仕様準拠) 高速パーサー & プロパティ辞書エンジン`
