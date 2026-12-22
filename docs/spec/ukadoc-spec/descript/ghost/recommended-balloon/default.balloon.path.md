# default.balloon.path,パス

- **規格**: [default.balloon.path.md](https://ukatech.shillest.net/ukadoc-spec/descript_ghost.html#recommended-balloon) (ukadoc-spec/descript/ghost/recommended-balloon/default.balloon.path.md)
- **検索語**: default.balloon.path
- **対応状況**: ⚠️ 一部対応

## 突合結果

`src-tauri/src/ghost/scan/directory.rs` 等においてゴーストの `descript.txt` 内の `default.balloon.path` キーをパースし、`GhostInfo.default_balloon_path` へ格納・利用する実装が完全に行われている。

## 実装箇所

- `src-tauri/src/commands/install/archive/postprocess.rs:134` `.and_then(|m| m.get("default.balloon.path").cloned());`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:75` `.and_then(|m| m.get("default.balloon.path").cloned());`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:263` `/// 「標準」バルーン: balloon > default.balloon.path`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:265` `non_empty_value(m.get("balloon")).or_else(|| path_leaf(m.get("default.balloon.pa`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:269` `/// recommended.balloon > recommended.balloon.path > balloon > default.balloon.p`
