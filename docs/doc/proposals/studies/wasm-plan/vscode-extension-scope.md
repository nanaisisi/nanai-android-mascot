# VSCode Extension 規格をどこまで参考にできるか (`vscode-extension-scope.md`)

- **親目次**: [index.md](./index.md)
- **関連比較**: [reference-specs-comparison.md](./reference-specs-comparison.md)

## 1. 概要

VSCode の拡張機能アーキテクチャ（Extension Host 分離、`package.json` による宣言的拡張定義）は、プラグインの安全性と起動パフォーマンスを両立するモデルとして多くの参考に値します。一方で、IDE とデスクトップマスコット（特に Android 環境）の前提差から、取り入れられない領域も明確に存在します。

---

## 2. 参考にできる点（取り入れるべき設計）

| 要素 | VSCode での仕組み | Nanai での適用方法 |
| :--- | :--- | :--- |
| **Activation Events（遅延ロード）** | 全拡張を起動時に読み込まず、特定コマンドやイベント発生時に初めて初期化 | 全プラグインを常駐させず、`OnMenuExec` や `\![raiseplugin]` 時に WASM/JS インスタンスを遅延起動する |
| **Contribution Points（宣言的登録）** | `package.json` でメニュー・コマンド・設定項目を事前宣言し、本体側が UI を構築 | `descript.txt` や `plugin.json` でメニュー項目やフック対象イベントを事前宣言し、未起動でも一覧表示できる |
| **Extension Host 分離** | 本体の UI スレッドと拡張実行プロセスを分離し、フリーズ・クラッシュ波及を防止 | WebView 側では WebWorker（[wasm-shiori-loader.ts](../../../../../ui/ts/ghost/shiori/wasm-shiori-loader.ts) 方式）、Rust 側ではサンドボックス実行へ隔離する |

---

## 3. 参考にできない点・限界（取り入れない設計）

1. **Node.js / ローカル OS 前提の API 群**
   - VSCode 拡張は Node.js ランタイム上で `fs`・`child_process`・任意ポート通信を前提としており、Android のアプリサンドボックスや WebView 環境ではそのまま再現できません。
2. **重厚なマルチプロセス通信コスト**
   - デスクトップ IDE 向けの別プロセス IPC は、Android のバックグラウンド制約・メモリ制限下ではオーバーヘッドが大きすぎます。
3. **エディタ特化のドメインモデル**
   - `TextDocument`・`Workspace`・`LanguageServer` といった概念は、伺か／マスコットアプリ（キャラクター・バルーン・ゴースト辞書）にはそのまま当てはまりません。
4. **SSP との互換性欠如**
   - VSCode 式の API を採用したプラグインは Nanai 専用となり、SSP 等の既存ベースウェアとは一切相互運用できません。

---

## 4. 結論

VSCode 規格からは **「遅延ロード」「宣言的マニフェスト」「UI スレッドからの実行隔離」の 3 原則のみを設計パターンとして採用** し、実行ランタイムや API 体系自体は WebExtension 式およびさくらコード式に委ねるのが妥当です。
