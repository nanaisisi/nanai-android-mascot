# fmo-mutex : Mutex

- **規格**: [mutex.md](https://ukatech.shillest.net/ukadoc-spec/spec_fmo_mutex.html#mutex) (ukadoc-spec/spec/fmo-mutex/mutex.md)
- **対応状況**: ⚠️ 一部対応
- **プラットフォーム**: Win32専用（Win32 共有メモリ Sakura FMO / Named Mutex。非Windowsはアプリ内フォールバックのみ）

## 突合結果

ベースウェア識別用の名前付き Mutex なし。

## 実装箇所

- `tests/sakura-play/sync-object.test.ts:29` `const sync = new SyncObject("mutex");`
