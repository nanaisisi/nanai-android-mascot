# SHIORI / SAORI / MAKOTO・FFI・FMO 差異 (`shiori-runtime-and-ffi`)

[目次へ戻る](./index.md)

ゴースト実行の中核である SHIORI・SAORI・MAKOTO・FMO・文字コード変換について、Windows と Android のアーキテクチャおよび実装差異をディレクトリ単位で整理します。

---

## 1. ディレクトリ別実装対照表

| ディレクトリ / モジュール | Windows 実装 | Android 実装 | 差異区分 | 備考 |
| :--- | :--- | :--- | :--- | :--- |
| `crates/nam-shiori-vm/src/dynamic_loader.rs` | ネイティブ DLL ロード（`yaya.dll` / `satori.dll` / `shiori.dll` 等）と組み込み VM 切替に対応 | Android 向け `.so` 動的ロードおよび組み込み VM（YAYA/SATORI/KAWARI 互換経路）に限定。Windows PE 形式 `.dll` はロード不可 | 部分対応 | 既存配布ゴーストの大半が Win32 `.dll` 同梱のため、Android では組み込み VM による代替実行が必須 |
| `crates/nam-shiori-host/src/` (`ffi.rs`, `main.rs`) | 32bit (x86) / 64bit (x64) Win32 SHIORI DLL をプロセス分離ホスト経由で安全に実行 | Windows 専用 (`#[cfg(target_os = "windows")]`)。Android ではビルド・実行対象外 | Windows 専用 | 32bit Win32 DLL の互換実行は Windows デスクトップ固有の強み |
| `src-tauri/src/shiori/dynamic/` (`engine.rs`, `host.rs`, `request.rs`) | プロセス分離ホストおよび直接 DLL ロードによる SHIORI/3.0 リクエスト実行 | `host.rs` / `request.rs` の Win32 経路は無効化され、`engine.rs` の非 Windows 経路（組み込み VM / `.so`）のみ動作 | 部分対応 | SHIORI/3.0 プロトコル整形自体は共通 |
| `src-tauri/src/commands/shiori_lifecycle/` (`load.rs`, `close.rs`, `spawn.rs`, `mod.rs`) | 外部ホストプロセス起動 (`spawn.rs`) を含む全ライフサイクル制御を実行 | 外部ホストプロセス起動は `#[cfg(not(target_os = "android"))]` で除外され、アプリ内プロセス完結でロード・終了 | 代替実装 | Android では別バイナリ `spawn` 権限・ライフサイクル制約を回避 |
| `src-tauri/src/shiori/saori.rs` / `crates/nam-engine/src/saori/` | 組み込み SAORI（`internal_*` 等）を優先実行し、未登録モジュールはネイティブ DLL へフォールバック | 組み込み SAORI のみ実行。ネイティブ DLL フォールバックは `#[cfg(not(target_os = "android"))]` で無効 | 部分対応 | Android での SAORI 互換率は `crates/nam-engine/src/saori/` の組み込み実装網羅率に直結 |
| `src-tauri/src/shiori/makoto.rs` | `#[cfg(target_os = "windows")]` で `makoto.dll`（`GlobalAlloc` / `load` / `request`）を Win32 FFI 実行 | `#[cfg(not(target_os = "windows"))]` で `Err("makoto.dll is only supported on Windows")` を返却 | Windows 専用 | トランスレータ DLL 依存のテキスト変換は Android 非対応（プロトコル構築/パース関数のみ共通） |
| `src-tauri/src/shiori/fmo.rs` | Win32 共有メモリ (`Sakura` FMO) 読み書きおよび Named Mutex (`sakura`, `ssp` 等) の取得・検知を実装 | 共有メモリ FMO・OS Named Mutex は非対応。フォールバック用のプロセス内 Mutex 管理のみ動作 | Windows 専用 / 部分対応 | 他ベースウェア（本家 SSP・外部 SSTP クライアント等）との FMO 連携は Windows 限定 |
| `src-tauri/src/shiori/iconv_shim.rs` | Windows 向け文字コード変換シム（Shift_JIS / CP932 / UTF-8 相互変換） | Android 向けシム分岐（`#[cfg(target_os = "android")]`）で文字コード変換を継続提供 | 代替実装 | ゴースト辞書・`descript.txt` の Shift_JIS 読込互換を維持 |

---

## 2. 互換性への実務インパクト

1. **Android でのゴースト動作可否の境界**
   - 辞書ソース（YAYA `.dic`、SATORI `dic*.txt`、KAWARI `kawarirc.kis` / `kawari.ini`）が同梱され、組み込み VM で解釈可能なゴーストは Android でも動作します。
   - 一方、独自ビルドの Win32 SHIORI DLL、ネイティブ SAORI DLL、`makoto.dll` に強く依存するゴーストは Windows のみ完全動作し、Android では部分動作または非対応となります。
2. **今後の優先ギャップ解消ポイント**
   - `crates/nam-engine/src/saori/` の組み込み SAORI 拡充（`internal_crypto`, `internal_file`, `internal_time`, 定番 SAORI 代替）が、そのまま Android 側の互換性向上に直結します。
   - `makoto.dll` については、OS 制約によりネイティブ実行は対象外としつつ、JS/WASM プラグインまたは組み込みトランスレータ代替の余地を別枠で検討します。
