# SHIORI/3.0 request: BaseID [SSP拡張]

- **規格**: [request.md](https://ukatech.shillest.net/ukadoc-spec/spec_shiori3.html#request) (ukadoc-spec/spec/shiori3/request.md)
- **検索語**: BaseID
- **対応状況**: ⚠️ 一部対応

## 突合結果

Rust 通信層として `crates/ui/src/shiori.rs`（SHIORI/3.0 リクエスト/レスポンス モデル・ビルダー・パーサー）で実装。SSP 拡張ヘッダ（SenderType / SecurityLevel / SecurityOrigin / Status / BaseID / X-SSTP-PassThru- / ValueNotify / Marker / ErrorLevel / ErrorDescription / BalloonOffset / Age / MarkerSend）を serde モデル + CR+LF 直列化に対応。34 ユニットテストでサンプル突合確認済み。

## 備考

- 突合は実装コード (src-tauri/src、ui/js) の文字列検索に基づく一次調査です。
- 規格の詳細は参照元ドキュメントを参照してください。

## 実装箇所

- `crates/ui/src/shiori/protocol/request/builder.rs:38` `out.push_str(&format!("BaseID: {}\r\n", base));`
- `crates/ui/src/shiori/protocol/request/tests.rs:205` `assert!(built.contains("BaseID: OnBootBase"));`
- `crates/ui/src/shiori/tests/protocol_extended_tests.rs:33` `assert!(wire.contains("BaseID: base_event_1\r\n"));`
- `crates/ui/src/shiori/tests/request_tests.rs:25` `assert!(text.contains("BaseID: OnBoot\r\n"));`
