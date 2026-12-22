# recommended.balloon.path

- **規格**: [recommended.balloon.path.md](https://ukatech.shillest.net/ukadoc-spec/list_propertysystem.html#recommended.balloon.path) (ukadoc-spec/list/propertysystem/property-system/general-property/recommended.balloon.path.md)
- **検索語**: recommended.balloon.path
- **対応状況**: ⚠️ 一部対応

## 突合結果

実装コード（またはテスト）の一部に「recommended.balloon.path」の参照を確認。

## 実装箇所

- `src-tauri/src/commands/install/archive/postprocess.rs:131` `.and_then(|m| m.get("recommended.balloon.path").cloned());`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:92` `.and_then(|m| m.get("recommended.balloon.path").cloned());`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:276` `/// 「推奨」バルーン: recommended.balloon > recommended.balloon.path`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:282` `.or_else(|| path_leaf(m.get("recommended.balloon.path")))`
- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:291` `/// recommended.balloon > recommended.balloon.path > balloon > default.balloon.p`
