# Sakana Code 式（Rust コア + WASM ミドルウェア）をどこまで参考にできるか (`sakana-code-scope.md`)

- **親目次**: [index.md](./index.md)
- **関連比較**: [reference-specs-comparison.md](./reference-specs-comparison.md)
- **関連実装**:
  - [wasm.rs](../../../../../src-tauri/src/shiori/wasm.rs)
  - [saori.rs](../../../../../src-tauri/src/shiori/saori.rs)
  - [ext.rs](../../../../../src-tauri/src/commands/ext.rs)

## 1. 概要

**Sakana Code**（Sakana AI / Apache 2.0）は、**フロントエンド非依存の Rust コア（ハーネス）** の上に、**Plugin SDK と WebAssembly（WASM）ミドルウェア** を組み合わせて制御ループ・ツールセット・UI を差し替え可能にする拡張アーキテクチャです。

Nanai（`nam-engine` / `src-tauri` + WebView）における WASM プラグイン構想・互換ローダー設計へ、この Sakana Code 式をどこまで取り入れられるかを整理します。

---

## 2. 参考にできる点（取り入れるべき設計）

| 要素 | Sakana Code での仕組み | Nanai での適用方法 |
| :--- | :--- | :--- |
| **フロントエンド非依存の Rust コア** | UI から独立した Rust 製ハーネスが状態・ツール呼び出し・制御ループを統括 | [nam-engine](../../../../../crates/nam-engine/src/saori/mod.rs) やホスト側ローダー（`nam-wasm-loader`）を UI 非依存で構築し、WebView / Desktop / Android / CLI で共有する |
| **WASM ミドルウェアによるフック拡張** | 処理パイプラインの前後へサンドボックス化された WASM モジュールを差し込み可能 | SHIORI リクエスト/レスポンスの加工、SAORI/PLUGIN ディスパッチの前処理・フィルタリングを WASM ミドルウェアとして拡張できるようにする |
| **モジュラーなツールセット / SDK** | 機能単位のツールやミドルウェアを明確な境界（SDK / ABI）越しにプラグイン化 | プラグイン側へ公開するホスト機能（VFS・ログ・HTTP・イベント通知）を明確な Capability 境界として定義する |
| **安全な高速実行** | Rust コア＋ WASM サンドボックスによりネイティブに近い速度とメモリ安全性を両立 | Win32 DLL を直接実行できない Android 環境でも、安全に拡張ロジックを動作させる |

---

## 3. 参考にできない点・限界（補完・割り切りが必要な領域）

1. **AI エージェント制御ループと伺かイベント駆動の違い**
   - Sakana Code は LLM オーケストレーション用の自律ループ・コンテキスト管理が主目的であり、伺かの「クリックや定期タイマー（`OnSecondChange`）に即応してサーフェスとバルーンを描画するイベント駆動」とはループ構造が異なります。
2. **コーディング支援向け OS ツール群の前提**
   - ローカルシェル実行や任意ファイル書き換えを前提とする開発支援ツール群は、Android サンドボックスおよび一般ユーザー向けゴースト配布の安全要件ではそのまま採用できません（VFS 限定の権限制御が必須）。
3. **WebView 基準ローダーとの二重管理リスク**
   - Nanai は WebView 側の `WebAssembly` + WebWorker ローダー（[wasm-shiori-loader.ts](../../../../../ui/ts/ghost/shiori/wasm-shiori-loader.ts)）を基準（正）としつつ、SSP 互換用に `plugin_wasm.dll` を代替提供する方針です。Sakana Code のように Rust ハーネス側だけでプラグインを完結させると WebView 単体（非 Tauri / Web 版）で動かなくなるため、共通の WASM C ABI で揃える必要があります。
4. **SSP / 伺か標準プロトコルとの直接互換はない**
   - Sakana Code 独自の Plugin SDK そのままでは SSP の `PLUGIN/2.0` や `SAORI/1.0` と互換性がないため、境界に `PLUGIN/2.0` / `SAORI/1.0` アダプタ層（[plugin-wasm-scope.md](./plugin-wasm-scope.md)）を挟む必要があります。

---

## 4. 結論

Sakana Code 式からは **「フロントエンド非依存の Rust コア構造」と「WASM ミドルウェアによる差し替え可能なパイプライン拡張」** を強く参考にできます。
これを Nanai の **WebView WASM ローダー（基準）＋ `plugin_wasm.dll`（SSP 互換代替）＋ `PLUGIN/2.0` / `SAORI/1.0` アダプタ** と組み合わせることで、Rust 側と WebView 側の双方で破綻しない WASM プラグイン基盤を構築できます。
