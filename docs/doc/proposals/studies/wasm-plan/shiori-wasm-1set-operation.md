# 32-bit `shiori_wasm.dll` + `shiori.wasm` による SHIORI 1 セット運用案 (`shiori-wasm-1set-operation.md`)

- **親目次**: [index.md](./index.md)
- **関連検討**:
  - [shiori-wasm-scope.md](./shiori-wasm-scope.md)
  - [plugin-shiori-loading-impossibility.md](./plugin-shiori-loading-impossibility.md)
- **関連実装**:
  - [wasm.rs](../../../../../src-tauri/src/shiori/wasm.rs)
  - [saori.rs](../../../../../src-tauri/src/shiori/saori.rs)
  - [wasm-shiori-loader.ts](../../../../../ui/ts/ghost/shiori/wasm-shiori-loader.ts)

## 1. 概要

[plugin-shiori-loading-impossibility.md](./plugin-shiori-loading-impossibility.md) で整理した通り、`PLUGIN/2.0` プラグイン経由で SHIORI をロードすることは構造上不可能です。
一方で、**ゴースト側の `ghost/master/` に「32-bit SHIORI 型 WASM ローダー DLL（`shiori_wasm.dll`）＋ `shiori.wasm` ＋ 辞書群」を 1 セットとして同梱する運用** であれば、SSP 上でも正統な `SHIORI/3.0` として完全に成立します。

---

## 2. 32-bit (`i686`) 前提とランタイム・ABI の確定

SSP 互換の実環境では 32-bit（x86）版 SSP が広く使われているため、ローダー DLL のビルドターゲットは **`i686-pc-windows-msvc`** が前提となります。この制約により、採用する技術スタックは一意に定まります。

| 項目 | 採用構成 | 理由 |
| :--- | :--- | :--- |
| **ターゲット** | 32-bit Windows `cdylib` (`i686-pc-windows-msvc`) | 32-bit SSP から `LoadLibrary` して `load` / `request` / `unload` をエクスポートするため |
| **WASM ランタイム** | **`wasmi`**（純 Rust インタプリタ） | `wasmtime` は 32-bit Windows 非対応のため、`i686` で動作する `wasmi` を採用 |
| **WASM 形式 / ABI** | **Core WASM**（UTF-8 `SHIORI/3.0` 文字列渡し C ABI） | `wasmi` 前提となるため、Component Model (WIT) 直接実行ではなく軽量な Core WASM に落とす |

---

## 3. 1 セット構成と環境別の動作

ゴーストの `ghost/master/` フォルダを以下の 1 セット構成にします。

```text
ghost/master/
  ├── descript.txt    # shiori,shiori_wasm.dll (または shiori.dll にリネーム)
  ├── shiori_wasm.dll # 32-bit SSP 向け WASM ローダー DLL
  ├── shiori.wasm     # ゴーストの頭脳本体（Rust / Go / C 等から生成）
  └── dic/            # 辞書・設定・セーブデータ
```

- **SSP（Windows）での動作**:
  - SSP は `shiori_wasm.dll` を通常の `SHIORI/3.0` DLL としてロードし、`load()` で `ghost/master/` の物理パスを渡す。
  - `shiori_wasm.dll` が同一フォルダ内の `shiori.wasm` を `wasmi` で起動し、SSP との間の `HGLOBAL` メモリ受け渡しと Shift_JIS ↔ UTF-8 変換を吸収する。
- **nam（Android / Desktop）での動作**:
  - `shiori_wasm.dll` は使わず、本体内蔵の WASM ローダー（[wasm.rs](../../../../../src-tauri/src/shiori/wasm.rs) / [wasm-shiori-loader.ts](../../../../../ui/ts/ghost/shiori/wasm-shiori-loader.ts)）が `ghost/master/shiori.wasm` を直接ロードして実行する。

---

## 4. 最小 C ABI と SAORI 代理呼び出し

`plugin_wasm.dll` と共通化できる極小の Core WASM ABI を採用します。

- `shiori_alloc(len: i32) -> i32` / `shiori_free(ptr: i32, len: i32)`
- `shiori_load(dir_ptr: i32, dir_len: i32) -> i32`
- `shiori_request(req_ptr: i32, req_len: i32) -> i64`（UTF-8 `SHIORI/3.0` 文字列を受け渡し、`(ptr << 32) | len` を返却）
- `shiori_unload() -> i32`

### ホスト関数（VFS と SAORI 橋渡し）
- **VFS（`ghost/master/` 限定）**: `shiori_wasm.dll` が受け取った `ghost/master/` 配下のみを WASM 側へ公開し、辞書読込とセーブデータ保存を行う。
- **`host_saori_call`**: WASM 内の SHIORI から SAORI を呼ぶためのホスト関数を用意し、SSP 上では `shiori_wasm.dll` が既存 Win32 SAORI DLL を `LoadLibrary` で同期実行し、nam 上では `SaoriRouter`（[saori.rs](../../../../../src-tauri/src/shiori/saori.rs)）へ中継する。

---

## 5. この運用で得られること・割り切り

- **得られること**: `PLUGIN/2.0` 経由では不可能だった `OnMouseClick` / `OnChoiceSelect` / `OnTranslate` / `Status` / `SecurityLevel` / `311`・`312` 制御がすべてそのまま機能し、**1 つの `shiori.wasm` で Windows（SSP）と Android（nam）の双方で動くゴースト** が成立する。
- **割り切り**: 既存の実用ゴースト（里々・YAYA 等）は nam でも標準 `.dll` / `.so` で事足りるため、本運用は主に **「Rust や Go 等でオリジナル SHIORI を書いてクロスプラットフォーム配布したい場合」** 向けの選択肢となる。
