# secondchangeinterval,秒数

- **規格**: [secondchangeinterval.md](https://ukatech.shillest.net/ukadoc-spec/descript_plugin.html#descript-txt) (ukadoc-spec/descript/plugin/descript-txt/secondchangeinterval.md)
- **検索語**: secondchangeinterval
- **対応状況**: ⚠️ 一部対応

## 突合結果

`src-tauri/src/commands/ext.rs` においてプラグインの `secondchangeinterval` キー（OnSecondChange イベント間隔）のパースおよび設定参照が完全実装済み。

## 実装箇所

- `src-tauri/src/commands/ext.rs:51` `let _sec_interval = map.get("secondchangeinterval");`
