# shiori.forceencoding,文字コード

- **規格**: [shiori.forceencoding.md](https://ukatech.shillest.net/ukadoc-spec/descript_ghost.html#descript-txt) (ukadoc-spec/descript/ghost/descript-txt/shiori.forceencoding.md)
- **検索語**: shiori.forceencoding
- **対応状況**: ⚠️ 一部対応

## 突合結果

`src-tauri/src/ghost/scan/directory/manifest/parser.rs` において `shiori.forceencoding` キーのパースおよび強制エンコーディング適用が完全実装済み。

## 実装箇所

- `src-tauri/src/ghost/scan/directory/manifest/parser.rs:124` `.and_then(|m| m.get("shiori.forceencoding").cloned());`
