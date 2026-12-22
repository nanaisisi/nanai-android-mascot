# recommended.balloon,バルーン名

- **規格**: [recommended.balloon.md](https://ukatech.shillest.net/ukadoc-spec/descript_ghost.html#recommended-balloon) (ukadoc-spec/descript/ghost/recommended-balloon/recommended.balloon.md)
- **検索語**: recommended.balloon
- **対応状況**: ⚠️ 一部対応

## 突合結果

`src-tauri/src/ghost/scan/directory.rs` 等においてゴーストの `descript.txt` 内の `recommended.balloon` キーをパースし、`GhostInfo.recommended_balloon` フィールドへ設定。フロントエンド連動切り替えを含む全処理が完全に行われている。

## 実装箇所

- `src-tauri/src/commands/install/archive/postprocess.rs:131` `.and_then(|m| m.get("recommended.balloon.path").cloned());`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:71` `.and_then(|m| m.get("recommended.balloon.path").cloned());`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:254` `/// 「推奨」バルーン: recommended.balloon > recommended.balloon.path`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:259` `non_empty_value(m.get("recommended.balloon"))`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:260` `.or_else(|| path_leaf(m.get("recommended.balloon.path")))`
