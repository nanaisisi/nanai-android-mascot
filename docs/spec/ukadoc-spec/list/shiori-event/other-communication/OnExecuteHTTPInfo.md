# OnExecuteHTTPInfo

- **規格**: [OnExecuteHTTPInfo.md](https://ukatech.shillest.net/ukadoc-spec/list/shiori-event/other-communication/OnExecuteHTTPInfo/) (ukadoc-spec/list/shiori-event/other-communication/OnExecuteHTTPInfo.md)
- **検索語**: OnExecuteHTTPInfo
- **対応状況**: ✅ 実装済

## 突合結果

実装コードに「OnExecuteHTTPInfo」が見つからない。


## 実装箇所

- `src-tauri/src/commands/web/execute_http/info.rs:1` `//! `OnExecuteHTTPInfo` イベント用の転送メトリクスと Reference 生成モジュール。`
- `ui/ts/ghost/shiori/shiori-protocol.ts:233` `EXECUTE_HTTP_INFO: "OnExecuteHTTPInfo",`
- `tests/scripts/generate-release-notes.test.ts:61` `expect(categorizeCommit("Implement OnExecuteHTTPInfo")).toBe("Features");`
- `src-tauri/src/commands/web/execute_http/info.rs:41` `/// `OnExecuteHTTPInfo` の値からバイト値1および改行を除去する。`
- `ui/ts/ghost/shiori-notify/input-events.ts:224` `| "OnExecuteHTTPInfo"`
- `src-tauri/src/commands/web/execute_http/info.rs:57` `/// `OnExecuteHTTPInfo` の `Reference0..` 配列を構築する。`
