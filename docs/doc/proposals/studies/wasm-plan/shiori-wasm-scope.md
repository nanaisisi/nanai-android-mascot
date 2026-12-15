# SHIORI WASM でどこまでできるか (`shiori-wasm-scope.md`)

- **親目次**: [index.md](./index.md)
- **関連実装**:
  - [wasm-shiori-loader.ts](../../../../../ui/ts/ghost/shiori/wasm-shiori-loader.ts)
  - [wasm.rs](../../../../../src-tauri/src/shiori/wasm.rs)
- **関連研究**: [dll-to-wasm-packaging-research.md](../../research/dll-to-wasm-packaging-research.md)

## 1. 現状の実装基盤

nam には WebView 側と Rust 側の双方に SHIORI WASM 実行の受け皿が存在します。

- **WebView 側**: [wasm-shiori-loader.ts](../../../../../ui/ts/ghost/shiori/wasm-shiori-loader.ts) にて、WebWorker 管理・仮想ファイルシステム（`mountVirtualFile`）・タイムアウト制御・サスペンド/レジュームの枠組みが実装済みです。
- **Rust 側**: [wasm.rs](../../../../../src-tauri/src/shiori/wasm.rs) の `WasmShioriEngine` にて、仮想 FS マップおよび `call_saori`（`execute_saori_core` への中継）が定義されています（`request()` は現在 `204 No Content` を返すスタブ状態）。

---

## 2. SHIORI WASM で「できること」

1. **オープンソース SHIORI の安全なマルチプラットフォーム実行**
   - 里々・YAYA・華和梨など C/C++ 製 SHIORI を Emscripten / `wasm32-wasi` で `.wasm` 化し、Android / Desktop で同一バイナリを動作させることが可能です。
2. **サンドボックス化された辞書実行**
   - ゴースト配下の辞書ファイルのみを VFS（MEMFS / IDBFS）にマウントすることで、端末内の他ファイルへの不正アクセスを構造上遮断できます。
3. **Google Play 等ストア規約への適合**
   - 動的ネイティブコード（`.so` / `.dll`）のダウンロード実行を避け、WASM として配布・実行できます。

---

## 3. 限界と技術的課題（どこまでできるか）

| 項目 | 到達ライン（できること） | 限界・ハードル |
| :--- | :--- | :--- |
| **ソース公開 SHIORI** | `load` / `request` / `unload` と標準イベント応答は完全動作可能 | Emscripten 化時のビルド調整（例外処理・スレッド・ファイルパス正規化）が必要 |
| **ソース非公開 DLL** | 理論上は x86 エミュレーションや静的変換で実行検討余地あり | サイズ肥大・速度低下・Win32 API スタブ実装コストが高く、実用上は対象外が現実的 |
| **辞書サイズ・メモリ** | 中小規模の辞書は Worker / WASM 線形メモリ上で高速動作 | 大規模ゴーストの起動時 VFS 展開時間とメモリ消費の最適化が必要 |
| **SAORI 呼び出し** | `WasmShioriEngine::call_saori` 等でホストの `SaoriRouter` へ委譲可能 | WASM 内から直接 Win32 SAORI DLL をロードすることは不可 |
| **文字コード** | ホスト境界での Shift_JIS ↔ UTF-8 変換で吸収可能 | 辞書内の独自バイト列処理や Shift_JIS 2バイト目（`\` 問題）に依存する処理は注意が必要 |

---

## 4. 実務上の位置づけと SSP での面白さ（結論）

- **実務上の必要性は薄い**: nam 自体もデスクトップ版の標準 `.dll` および Android 版のネイティブ `.so`（組み込み SHIORI）で既に事足りており、既存の里々・YAYA 等を無理に WASM 化する実務上のメリットは限定的です。
- **SSP でロードできるかの実験的価値**: 一方で、`plugin_wasm.dll` 用に構築する Rust コア（`wasmi` + VFS + Shift_JIS↔UTF-8 変換）は `SHIORI/3.0` ともプロトコルがほぼ共通であるため、そのまま **`shiori_wasm.dll` としてビルドすれば SSP でも WASM 製 SHIORI（Rust / Go / C 等で書いたオリジナル SHIORI）をロード・実行可能** です。
- **SAORI との接続**: `shiori_wasm.dll` 側に `host_saori_call` ホスト関数を用意すれば、SSP 上では既存 Win32 SAORI DLL を `LoadLibrary` で代理呼び出しし、nam 側では `SaoriRouter` へ流すことで、**Windows（SSP）と Android（nam）で同一の `shiori.wasm` を動かす構成** も技術的には成立します（非公開 Win32 SHIORI DLL の変換は対象外）。
