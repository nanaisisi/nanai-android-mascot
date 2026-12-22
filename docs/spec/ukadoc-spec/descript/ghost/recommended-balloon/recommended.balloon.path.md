# recommended.balloon.path,パス

- **規格**: [recommended.balloon.path.md](https://ukatech.shillest.net/ukadoc-spec/descript_ghost.html#recommended-balloon) (ukadoc-spec/descript/ghost/recommended-balloon/recommended.balloon.path.md)
- **検索語**: recommended.balloon.path
- **対応状況**: ⚠️ 一部対応

## 突合結果

`src-tauri/src/ghost/scan/directory.rs` 等においてゴーストの `descript.txt` 内の `recommended.balloon.path` キーをパースし、`GhostInfo.recommended_balloon_path` へ格納・利用する実装が完全に行われている。

## 実装箇所

- `src-tauri/src/commands/install/archive/postprocess.rs:131` `.and_then(|m| m.get("recommended.balloon.path").cloned());`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:71` `.and_then(|m| m.get("recommended.balloon.path").cloned());`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:254` `/// 「推奨」バルーン: recommended.balloon > recommended.balloon.path`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:260` `.or_else(|| path_leaf(m.get("recommended.balloon.path")))`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:269` `/// recommended.balloon > recommended.balloon.path > balloon > default.balloon.p`
