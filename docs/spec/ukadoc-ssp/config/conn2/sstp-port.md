# SSTPポートの設定

- **規格**: [conn2.md](../../../../ukadoc-ssp/config/conn2.md) ([公式版](https://ukatech.shillest.net/ukadoc-ssp/config-conn2.html))
- **検索語**: sstp, port, loopback
- **対応状況**: ✅ 実装済

## 突合結果

SSTP 待ち受けポートの追加・編集ダイアログ（ポート番号・IPv4/IPv6・受信指定 Local/Global/Custom・CIDR 指定・この PC のネットワーク表示）は未実装。


## 実装箇所

- `crates/nanai-core/src/balloon/balloon_descript.rs:179` `let content = "arrow.filename,arrow.png\nmarker.filename=marker.png\nclickwaitma`
- `src-tauri/tauri.conf.json:65` `"schemes": ["ukagaka", "ghost", "sstp"]`
- `ui/ts/core/app-actions.ts:17` `export * from "./actions/sstp-fmo-actions.js";`
- `ui/css/balloon-window.css:402` `.sstp-marker {`
- `tests/balloon/balloon-assets.test.ts:64` `it("falls back markers.png -> marker.png -> sstp.png for scopeId 0", async () =>`
- `crates/nanai-core/src/balloon/balloon_descript.rs:186` `assert_eq!(opts.sstp_marker_filename(), Some("sstp.png"));`
