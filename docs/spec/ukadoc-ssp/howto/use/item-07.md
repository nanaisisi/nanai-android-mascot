# 2種類のメニュー・ゴーストのメニューの例（メニュー）

- **規格**: [use.md](../../../../ukadoc-ssp/howto/use.md) ([公式版](https://ukatech.shillest.net/ukadoc-ssp/howto-use.html))
- **検索語**: balloon_descript
- **対応状況**: ⚠️ 一部対応

## 突合結果

タッチ/ドラッグ、クリック/ダブルクリック判定、当たり判定、着せ替え。

## 実装箇所

- `crates/nanai-core/src/lib.rs:3` `pub mod balloon_descript;`
- `crates/nanai-core/src/lib.rs:20` `pub use balloon_descript::*;`
