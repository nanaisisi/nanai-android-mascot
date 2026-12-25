# type,種別

- **規格**: [type.md](https://ukatech.shillest.net/ukadoc-spec/descript_headline.html#type) (ukadoc-spec/descript/headline/descript-txt/type.md)
- **検索語**: type
- **対応状況**: ⚠️ 一部対応

## 突合結果

`src-tauri/src/commands/ext.rs` の `scan_headlines` にてヘッドライン `descript.txt` の `type` キーを読み取り `headline` 種別を判別する実装がある。ただし `type,rss`（ベースウェア自身が RSS/Atom フィードを取得・解析する方式）の分岐は未対応。

## 実装箇所

- `src-tauri/src/commands/ext.rs:97` `if map.get("type").is_some_and(|t| !t.trim().eq_ignore_ascii_case("headline"))`
