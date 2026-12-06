# フロントエンド構造と 3 モード IPC ブリッジ (`frontend-and-ipc-bridge`)

本ドキュメントは、Nanai Android Mascot (`nam`) のフロントエンド（`ui/`）におけるフレームワークレス構成、マルチウィンドウ HTML 設計、およびデスクトップ／Android オーバーレイ／ブラウザ単体の 3 環境を吸収する IPC 抽象化の実態をまとめた開発者向け技術資料です。

> 目次: [docs/doc/developer/core/index.md](./index.md) / 関連: [project-characteristics.md](./project-characteristics.md)

---

## 1. フレームワークレス × 用途別マルチウィンドウ HTML

[package.json](../../../../package.json) のランタイム依存は `@tauri-apps/api` と公式 Tauri プラグイン群のみで構成され、React 等の仮想 DOM ライブラリは導入されていません。

* **最小スケルトン HTML 構成**:
  * [character.html](../../../../ui/character.html)（24 行）や [balloon.html](../../../../ui/balloon.html)（28 行）をはじめ、`index.html`, `inputbox.html`, `loading-banner.html`, `menu-iframe.html`, `submenu-iframe.html`, `test-menu.html`, `windows/desktop-features.html`, `windows/multi-window.html` とウィンドウ種別ごとに HTML を分離しています。
  * キャラクターウィンドウは `?scope=0` 等のクエリパラメータでスコープを識別し、各 HTML が専用の ES モジュールを読み込んで `#subchar-img`, `#coord-popup`, `#balloon-text` 等の DOM 要素を直接制御します。

---

## 2. `tauri-helper.ts` による 3 モード IPC 抽象化

[tauri-helper.ts](../../../../ui/ts/core/tauri-helper.ts)（784 行）は、フロントエンドからバックエンドへの呼び出しとイベント購読を以下の 3 環境で透過的に切り替えます。

1. **デスクトップ Tauri モード**: `@tauri-apps/api` 標準の `invoke` / `emit` / `listen` とウィンドウ API を使用。
2. **Android オーバーレイモード**: システムオーバーレイ上の WebView では Tauri 標準 IPC がそのまま使えないため、`globalThis.__NANAI_OVERLAY_IPC__` 経由の非同期ブリッジを使用。
   * リクエスト応答は `__NANAI_OVERLAY_IPC_RESOLVE__` と `overlayPending` Map で解決。
   * イベント配信は `__NANAI_OVERLAY_EVENT_DISPATCH__` が受け取り、リスナー未登録時は `MAX_BUFFERED_OVERLAY_EVENTS`（20 件）までバッファリングして遅延購読時の取りこぼしを防ぎます。
3. **ブラウザ単体プレビュー / フォールバックモード**: Tauri / オーバーレイ IPC が存在しない環境でも UI 動作確認ができるようフォールバック経路を持ちます。

---

## 3. 直接 DOM 更新の最適化と肥大化トレードオフ

* **高頻度追従の最適化**: ドラッグ中の座標ポップアップ（`#coord-popup`）更新やバルーン追従では、`requestAnimationFrame` コアレス、前フレームとの状態比較による DOM 書き換えスキップ、IPC インフライト制御を組み合わせて低遅延を維持しています。
* **手続き型コードの集中リスク**: 仮想 DOM や状態管理フレームワークを介さないため描画オーバーヘッドは小さい一方、ウィンドウ制御ロジックが単一ファイルへ集積しやすい構造です（例: [character.ts](../../../../ui/ts/surface/character.ts) は 2,305 行）。オーバーレイ描画の低遅延性と、設定・メニュー等管理 UI の保守性をどう切り分けるかが設計上の課題です。

---

## 4. WASM 計算層（`crates/nam-wasm`）との分担

[lib.rs](../../../../crates/nam-wasm/src/lib.rs) に集約された Pure Rust ロジック（さくらスクリプト解析、SERIKO アニメーション、サーフェス合成、当たり判定、バルーンレイアウト、プロトコル解析）をフロントエンドから直接呼び出しています。`wasm-bindgen` に加えて `wasm_alloc` / `wasm_free` / JSON バッファ返却の C-ABI エクスポートを併用し、パーサー・レイアウト計算のたびに Tauri IPC を往復しない設計になっています。
