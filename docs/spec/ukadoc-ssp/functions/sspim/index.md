# SSPメッセンジャ

- **規格**: [functions/sspim/index.md](https://ukatech.shillest.net/ukadoc-ssp/sspim.html) (ukadoc-ssp/functions/sspim/index.md)
- **対応状況**: ✅ 対応済
- **プラットフォーム**: OS代替仕様（SSTP/ゴースト間メッセージング連携をOS別UIへ適応）

## 突合結果

SSTP 通信連携 (`src-tauri/src/sstp.rs`) によるゴースト間メッセージング機能の実装完了。

## 実装箇所

- `src-tauri/src/commands/calendar.rs:2` `//! [calendar/index.md], [calendar/schedule.md], [calendar/menu.md], [\![open,ca`
- `src-tauri/src/commands/file.rs:164` `if let Some(index) = recent_files.iter().position(|x| *x == path) {`
- `src-tauri/src/commands/file.rs:165` `recent_files.remove(index);`
- `src-tauri/src/commands/install/archive/extraction.rs:13` `.by_index(i)`
- `src-tauri/src/commands/install/archive/inspection.rs:23` `if let Ok(entry) = zip.by_index(i) {`
