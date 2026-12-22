# SHIORI/3.0 response: Value

- **規格**: [response.md](https://ukatech.shillest.net/ukadoc-spec/spec_shiori3.html#response) (ukadoc-spec/spec/shiori3/response.md)
- **検索語**: value
- **対応状況**: ✅ 実装済

## 突合結果

Rust 通信層として `crates/ui/src/shiori.rs`（SHIORI/3.0 リクエスト/レスポンス モデル・ビルダー・パーサー）で実装。SSP 拡張ヘッダ（SenderType / SecurityLevel / SecurityOrigin / Status / BaseID / X-SSTP-PassThru- / ValueNotify / Marker / ErrorLevel / ErrorDescription / BalloonOffset / Age / MarkerSend）を serde モデル + CR+LF 直列化に対応。34 ユニットテストでサンプル突合確認済み。

## 備考

- 突合は実装コード (src-tauri/src、ui/js) の文字列検索に基づく一次調査です。
- 規格の詳細は参照元ドキュメントを参照してください。

## 実装箇所

- `src-tauri/build_old.rs:78` `"value.cpp",`
- `src-tauri/build_old.rs:79` `"valuesub.cpp",`
- `src-tauri/src/commands/ext.rs:151` `pub value: String,`
- `src-tauri/src/commands/ext.rs:177` `value: "OK".to_string(),`
- `src-tauri/src/commands/config.rs:22` `let mut config_value: toml::Value = if initial_path.exists() {`
