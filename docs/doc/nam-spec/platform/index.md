# プラットフォーム・VFS・WASM 仕様目次 (`doc/nam-spec/platform/`)

文字コード変換 (`Shift_JIS` ↔ `UTF-8`) と仮想ファイルシステム (VFS)、Android システムオーバーレイ・`ForegroundService` 常駐、WASM 化・JS 拡張基盤など **OS 依存層・I/O・実行基盤仕様** をまとめたディレクトリです。

## 仕様一覧

| 仕様                                                                                     | タイトル / 概要                                  |
| :--------------------------------------------------------------------------------------- | :----------------------------------------------- |
| [android-overlay-and-service-spec/index.md](./android-overlay-and-service-spec/index.md) | Android オーバーレイ & 常駐生存仕様              |
| [encoding-and-vfs-spec/index.md](./encoding-and-vfs-spec/index.md)                       | 文字コード変換 & 仮想ファイルシステム (VFS) 仕様 |
| [local-reference-and-test-spec/index.md](./local-reference-and-test-spec/index.md)       | ローカル環境接続・外部参照アダプタ仕様           |
| [startup-options/index.md](./startup-options/index.md)                                   | `nam` 起動オプション・CLI 設計仕様               |
| [wasm-and-plugin-extensibility/index.md](./wasm-and-plugin-extensibility/index.md)       | WASM 化指針 & JavaScript 拡張システム仕様        |
