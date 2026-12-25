# シェルオーバーライド

- **規格**: [caption_override.md](https://ukatech.shillest.net/ukadoc-spec/descript_shell.html#caption_override) (ukadoc-spec/descript/shell/descript-txt/caption_override.md)
- **検索語**: シェルオーバーライド
- **対応状況**: ⚠️ 一部対応

## 突合結果

ゴーストの `descript.txt` とシェルの `descript.txt` における項目単位の上書き（シェルオーバーライド）および `name.allowoverride`・全体指定とキャラクターごと指定の優先順位規定。`src-tauri/src/ghost/scan/directory/scan.rs` で `name_allowoverride` を、`src-tauri/src/commands/shell/manifest.rs` でシェル側 `descript.txt` を読み込む処理がある一方、全項目にわたるレイヤー優先順位（全体指定とキャラクター個別指定の順序、方向付き `offsetx`/`offsety` の独立上書き等）の網羅適用は一部未対応。

## 実装箇所

- `src-tauri/src/commands/shell/manifest.rs:38` `let seriko = crate::ghost::scan::read_descript_file(&shell_dir.join("descript.txt"))`
- `src-tauri/src/ghost/scan/directory/scan.rs:127` `name_allowoverride: manifest.name_allowoverride(),`
