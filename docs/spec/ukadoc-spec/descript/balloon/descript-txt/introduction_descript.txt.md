# descript.txt（Balloonの）

- **規格**: [introduction_descript.txt.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#introduction_descript.txt) (ukadoc-spec/descript/balloon/descript-txt/introduction_descript.txt.md)
- **検索語**: descript.txt
- **対応状況**: ✅ 実装済

## 突合結果

バルーンディレクトリ内の `descript.txt` 読み込みおよびキー・値のパース処理は、Rust バックエンド `src-tauri/src/commands/shell/balloon.rs` の `balloon_descript_map()` 関数および Tauri IPC コマンド `balloon_manifest()` において Shift_JIS/UTF-8 エンコーディングを自動判別してマップ構造化され、フロントエンド `ui/js/ghost/balloon-window.js` の `applyBalloonDescript()` 経由で各スタイルへ適用される実装が確立されている。

## 実装箇所

- `crates/nanai-core/src/balloon/balloon_descript.rs:1` `//! バルーン descript.txt プロパティ検証 & 推薦ゴースト判定エンジン (UKADOC / SSP 準拠)`
- `src-tauri/src/commands/ext.rs:29` `// [descript.txt（Pluginの）]: プラグイン descript.txt 読込`
- `ui/ts/core/config.ts:22` `descriptTxt: "descript.txt",`
- `ui/ts/ui/compliance/balloon-probes.ts:21` `const specName = "descript.txt (validrect/origin/wordwrappoint)";`
- `tests/ghost/conformance-ghost.test.ts:45` `it("2. parses ghost and shell descript.txt and verifies surface assets exist", (`
- `crates/nanai-core/src/descript_parser/mod.rs:1` `//! descript.txt (UKADOC / SSP 仕様準拠) 高速パーサー & プロパティ辞書エンジン`
