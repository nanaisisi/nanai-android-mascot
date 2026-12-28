# SHIORI DLL ロード・アウトオブプロセスプロキシ・SHIORI4 拡張仕様

本ドキュメントは、Nanai Android Mascot (`nam`) における SHIORI DLL / `.so` のロード優先順位、Windows アーキテクチャ別アウトオブプロセスプロキシ、および `nam` が対応する SHIORI4 C ABI (`shiori_get_api`) の仕様を定義する。

SSP 標準の SHIORI/3.0 DLL ロード仕様（`multi_loadu` / `loadu` / `load`、`GlobalAlloc` 等）については [docs/doc/ssp-spec/implicit-specs/shiori-dll-and-mutex.md](../../../ssp-spec/implicit-specs/shiori-dll-and-mutex.md) を参照。

---

## 1. エントリポイント発見順序

DLL / `.so` のロード時、`nam` は以下の優先順でエントリポイントを探索する。

1. **`shiori_get_api`（SHIORI4 C ABI / `nam` 拡張対応）**:
   - まず `abi_version = 4`（ヘッダのみ・UTF-8 固定・双方向 `host` コールバック対応）を要求し、非対応（`NULL`）なら `abi_version = 3`（SHIORI3 互換モード・UTF-8 固定）を要求する。
   - `shiori_get_api` が存在し、かつ両版とも非対応だった場合はロード失敗とし、`loadu` / `load` へはフォールバックしない。
2. **`loadu`（SHIORI/3.0 UTF-8）**: SSP 2.6.92+ 規格に準拠し、UTF-8 パス受取関数 `loadu` を優先取得する。
3. **`load`（SHIORI/3.0 ANSI / CP932）**: `loadu` が存在しない場合のみ従来型 `load` へフォールバックする。

---

## 2. アーキテクチャ別 DLL 探索とアウトオブプロセスプロキシ（Windows）

- **接尾辞優先選択**: `descript.txt` の `shiori` 指定（またはフォールバック候補）の拡張子 `.dll` を除いた幹 `<stem>` に対し、ホストアーキテクチャに応じて以下の順で探索する。
  - Windows x64: `<stem>.x64.dll` → `<stem>.dll`
  - Windows arm64: `<stem>.arm64.dll` → `<stem>.x64.dll` → `<stem>.dll`
- **プロキシバイナリ**: Windows 環境では PE ヘッダのマシンタイプ（`0x014C` = x86 / `0x8664` = x64 / `0xAA64` = arm64）を判定し、対応する `nam-shiori-host.x86.exe` / `nam-shiori-host.x64.exe` / `nam-shiori-host.arm64.exe` 経由で読み込む。
- **DLL 検索パス**: プロキシ側では `LoadLibraryExW` に `LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_DEFAULT_DIRS` を指定して読み込み、SHIORI DLL と同一ディレクトリおよび OS 既定ディレクトリからのみ依存 DLL を解決する（環境変数 `PATH` 依存を排する）。

---

## 3. SHIORI4 ホストプロトコル（v4）

- **同期リクエスト (`host.request`)**:
  - `ID: getproperty` / `Reference0: <プロパティ名>` に対し、存在すれば `200 OK` + `Value: <値>`、存在しなければ `204 No Content` を返す。
  - `ID: setproperty` / `Reference0: <プロパティ名>` / `Reference1: <値>` に対し、反映できたら `204 No Content`、不正・拒否時は `400 Bad Request` を返す。
- **非同期通知 (`host.post`)**:
  - キューへ積んで即座に `204 No Content`（終了中は `SHIORI_E_SHUTDOWN`）を返し、`Tag` 付き要求には完了時イベント（`OnHostComplete`）を配送可能とする。

---

## 4. 実装箇所

- `src-tauri/src/shiori/dynamic/mod.rs`
