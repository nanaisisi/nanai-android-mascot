# feed,URL

- **規格**: [feed.md](https://ukatech.shillest.net/ukadoc-spec/descript_headline.html#feed) (ukadoc-spec/descript/headline/descript-txt/feed.md)
- **検索語**: feed
- **対応状況**: ✅ 実装済

## 突合結果

`src-tauri/src/shiori/headline.rs` にて RSS/Atom フィードの取得・XML パース (`fetch_headline_feed`, `parse_feed_xml`) および `tests/ghost/shiori/shiori-extended-events/headline-rss.test.ts` の RSS テストを実装。なお、`src-tauri/src/commands/ext.rs` の `scan_headlines` における `descript.txt` の `feed` キー直接読み込みは未接続のため要補完。

## 実装箇所

- `src-tauri/src/shiori/headline.rs:110` `println!("📰 [HEADLINE/2.0] Fetching feed from URL: {}", url);`
- `tests/ghost/shiori/shiori-extended-events/headline-rss.test.ts:71` `await notifyObj.sendRssBegin("RSS Site", "https://example.com/feed.xml");`
- `src-tauri/src/shiori/headline.rs:144` `<feed>`
- `tests/ghost/shiori/shiori-extended-events/headline-rss.test.ts:74` `"https://example.com/feed.xml",`
- `src-tauri/src/shiori/headline.rs:149` `</feed>`
