# SSP SHIORI DLL ロード・名前付き Mutex 互換仕様

- **公式参照**:
  - [ukadoc-spec: DLL 仕様 (`loadu` / `load` / `multi_loadu`)](https://ukatech.shillest.net/ukadoc-spec/spec/dll/)
  - [ukadoc-spec: FMO・Mutex 仕様](https://ukatech.shillest.net/ukadoc-spec/spec/fmo-mutex/)

SSP (Sakura Script Player) における SHIORI DLL のエクスポート関数探索順、アーキテクチャ別探索、メモリ受け渡し規約、およびベースウェア識別用の名前付き Mutex 仕様を整理する。

---

## 1. SHIORI DLL エントリポイント探索とライフサイクル

### 1.1 マルチインスタンス API と `loadu` / `load` 優先順

`ukadoc-spec/spec/dll.md` に基づき、DLL がエクスポートする関数は次の役割を持つ。

1. **マルチインスタンス対応 (`multi_loadu` / `multi_load` / `multi_request` / `multi_unload`)**:
   - 同一 DLL から複数インスタンスを安全に生成するための拡張 API。
   - `multi_loadu`（UTF-8 パス）または `multi_load`（既定 OEM コードページ / 日本語環境では CP932）は、成功時に 1 以上のインスタンス ID を返し、失敗時は 0 以下（推奨 `-1`）を返す。
2. **`loadu`（UTF-8 パス受取・SSP 2.6.92+）**:
   - 非マルチインスタンス DLL では `loadu` を優先的に呼び出す。第 1 引数のディレクトリパスは UTF-8 エンコード。
3. **`load`（従来型 ANSI / OEM コードページ）**:
   - `loadu` がエクスポートされていない場合のみ `load` へフォールバックする。
   - 互換性のため、DLL 側で `load` と `loadu` の双方を実装している場合は、`loadu` で初期化済みなら `load` を無視するのが望ましいとされる。

### 1.2 アーキテクチャ別 DLL 探索（64bit / ARM64 環境）

`descript.txt` の `shiori` 指定（例: `yaya.dll`）から拡張子 `.dll` を除いた幹 `<stem>` に対し、64bit 環境ではアーキテクチャ別バイナリを優先探索する。

- Windows x64 環境: `<stem>.x64.dll` → `<stem>.dll`
- Windows arm64 環境: `<stem>.arm64.dll` → `<stem>.x64.dll` → `<stem>.dll`

### 1.3 メモリ管理規約 (`HGLOBAL`)

- ベースウェアから `loadu` / `load` / `request` へ渡すメモリは `GlobalAlloc(GMEM_FIXED, len + 1)` 等で確保し、末尾にヌル終端（`0`）を付与して渡す。
- 渡された `HGLOBAL` の解放（`GlobalFree`）はモジュール（SHIORI DLL）側が行う。レスポンスとして返された `HGLOBAL` の解放はベースウェア側が行う。

---

## 2. ベースウェア識別・名前付き Mutex 仕様

外部ツール・インストーラ・周辺ユーティリティが起動中の伺かベースウェアを検出するため、SSP は Windows の名前付き Mutex を起動中に常時保持する。

- **代表的な識別名**:
  - `"ssp"`: SSP 識別用 Mutex
  - `"sakura"`: Materia / CROW 互換の伺かベースウェア識別用 Mutex
- **挙動**: ベースウェア起動時に `CreateMutexA` でハンドルを生成・保持し、外部プロセスからの `OpenMutexA` による存在確認に応答できるようにする。
- **FMO (`Sakura` 等)**: 起動中ゴーストの `hwnd`・`name`・`keroname`・`path`・`ghostpath`・`sakura.surface`・`kero.surface` 等の状態は、名前付き共有メモリ（File Mapping Object）を通じて外部へ公開される（詳細は `ukadoc-spec/spec/fmo-mutex/` 参照）。
