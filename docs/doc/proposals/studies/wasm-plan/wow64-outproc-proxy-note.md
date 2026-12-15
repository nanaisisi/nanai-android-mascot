# 32-bit DLL ブートローダによる 64-bit WASM ホスト呼び出し（アウトプロセス・プロキシ案） (`wow64-outproc-proxy-note.md`)

- **親目次**: [index.md](./index.md)
- **関連検討**:
  - [shiori-wasm-1set-operation.md](./shiori-wasm-1set-operation.md)
  - [sakana-code-wit-scope.md](./sakana-code-wit-scope.md)

## 1. 概要

32-bit SSP（`i686`）上で 64-bit 専用ランタイム（`wasmtime` + Component Model / WIT）を動かすための力技として、**「32-bit DLL をブートローダ（プロキシ）にし、裏で 64-bit 実行ファイル（`wasm_host_x64.exe`）を起動して IPC 通信する」** 手法の技術的成立性と、採用しない理由を整理します。

---

## 2. 同一プロセス内での 64-bit ロードが不可能な理由

- Windows の WoW64 プロセス（32-bit SSP）のアドレス空間は 32-bit に固定されており、64-bit PE バイナリを `LoadLibrary` すると `ERROR_BAD_EXE_FORMAT`（193）で失敗します。
- 同一プロセス内で無理やり 64-bit コードへ切り替える非公開手法を用いたとしても、64-bit 版 `kernel32.dll` や `wasmtime` が前提とする 64-bit TIB / PEB / ヒープ環境が存在しないため正常動作しません。

---

## 3. 技術的に「一応できる」アウトプロセス構成

同一プロセスを諦め、**OS の別プロセスとして 64-bit 実行ファイルを立てる** 形にすれば、プロトコル自体は中継可能です。

```text
[32-bit SSP]
   │  load / request / unload (HGLOBAL, Shift_JIS)
   ▼
[32-bit プロキシ DLL (plugin_wasm.dll / shiori_wasm.dll)]
   │  CreateProcessW("wasm_host_x64.exe") + 名前付きパイプ / stdio IPC
   ▼
[64-bit ホスト EXE (wasm_host_x64.exe)]
   │  wasmtime + Component Model (WIT)
   ▼
[.wasm モジュール]
```

### 実装に必要になる要素
1. **プロセス間通信（IPC）**: 名前付きパイプ（Named Pipe）または匿名パイプ経由で、UTF-8 変換済みの `SHIORI/3.0` / `PLUGIN/2.0` 文字列を往復させる。
2. **ゾンビプロセス防止（Job Object）**: SSP がクラッシュまたは強制終了された場合に `wasm_host_x64.exe` がバックグラウンドに生き残らないよう、Win32 Job Object（`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`）で親プロセスと寿命を結びつける。

---

## 4. なぜ採用しないか（ひどい点）

技術的には成立するものの、以下の理由により実用・配布上のデメリットが大きすぎます。

1. **実行ファイル（`.exe`）の同梱が必須になる**: 「DLL ＋ `.wasm`」で完結するはずが「32-bit DLL ＋ 64-bit `.exe` ＋ `.wasm`」に肥大化し、裏で別 `.exe` を `CreateProcess` する DLL としてアンチウイルスソフトの誤検知対象になりやすい。
2. **純 32-bit Windows 環境で動かない**: 64-bit OS 上の WoW64 環境を前提とするため、32-bit 互換のシンプルさが失われる。
3. **IPC オーバーヘッドと状態管理**: `OnSecondChange` や `request()` のたびにプロセス境界を越える通信が発生し、エラー復旧・タイムアウト処理も二重になる。

---

## 5. 結論

32-bit SSP で動かす以上、別 `.exe` を立てるアウトプロセス・プロキシ案は技術的な面白さこそあれど運用負荷が高すぎるため、**同一プロセス内で完結する `wasmi`（Core WASM）を採用する** のが妥当です。
