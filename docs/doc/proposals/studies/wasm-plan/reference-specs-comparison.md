# 参考規格比較：VSCode / Firefox Mobile WebExtension / Sakana Code (`reference-specs-comparison.md`)

- **親目次**: [index.md](./index.md)
- **個別検討**:
  - [vscode-extension-scope.md](./vscode-extension-scope.md)
  - [firefox-webextension-scope.md](./firefox-webextension-scope.md)
  - [sakana-code-wit-scope.md](./sakana-code-wit-scope.md)
  - [other-plugin-specs.md](./other-plugin-specs.md)
- **関連仕様**:
  - [javascript-拡張機能（plugin-system）による可変性・拡張性の維持.md](../../../nam-spec/platform/wasm-and-plugin-extensibility/javascript-拡張機能（plugin-system）による可変性・拡張性の維持.md)
  - [plugin.md](../../../../ukadoc-spec/spec/plugin.md)

## 1. 比較の目的

Nanai の拡張機能設計では、従来 **VSCode Extension** および **Firefox Mobile（WebExtension）** を原案としてきました。これに対し、**今回の WASM プラグインおよび互換ローダー構想では「Sakana Code（フロントエンド非依存 Rust コア + WASM ミドルウェア / プラグイン SDK）」を直接の原案** として据え、3 つの参考規格の採用範囲と限界を比較・整理します（その他の規格は [other-plugin-specs.md](./other-plugin-specs.md) を参照）。

---

## 2. 3 モデル詳細比較

| 比較項目 | 1. VSCode Extension 式 | 2. Firefox Mobile / WebExtension 式 | 3. Sakana Code 式（Rust + WASM） |
| :--- | :--- | :--- | :--- |
| **アーキテクチャ思想** | Extension Host プロセス分離 ＋ Activation Events ＋ Contribution Points | Manifest V2/V3（`manifest.json`） ＋ 明示的 `permissions` ＋ メッセージパッシング | フロントエンド非依存の Rust コア（ハーネス） ＋ 差し替え可能な WASM ミドルウェア / SDK |
| **パッケージ・実装形態** | `package.json` ＋ JS/TS エントリーポイント | `manifest.json` ＋ Background / Content Script / Popup HTML | Rust プラグイン SDK / WASM バイナリ（UI 非依存モジュール） |
| **サンドボックス / 安全性** | プロセス分離により本体クラッシュを防止 | WebWorker / 権限モデルにより最小権限（Least Privilege）を強制 | Rust コア制御＋ WASM 線形メモリ隔離により安全・高速に実行 |
| **UI 拡張の自由度** | 極めて高い（独自 Webview パネル、ツリービュー、ステータスバー） | 高い（独立ポップアップ、オプション画面、DOM 注入） | 低い（コアは UI 非依存。表示はアダプタ経由でバルーン／UI 層へ委譲） |
| **イベント / ライフサイクル** | 遅延ロード（特定コマンド・ファイル種別時のみ起動） | イベント駆動（非アクティブ時はスリープし省メモリ） | ハーネスの制御ループ・フックポイントに対するミドルウェア介入 |
| **Android / モバイル適性** | 拡張ホスト別プロセスが重く、モバイルではオーバースペック | モバイルブラウザ向けに省電力・権限分離が最適化されている | 純 Rust + 軽量 WASM ランタイム（または WebView WASM）で高効率 |
| **SSP 互換性への応用** | なし（Nanai 独自） | なし（Nanai 独自） | コアの WASM 境界に `PLUGIN/2.0` / `SAORI/1.0` アダプタを置くことで互換ローダー（`plugin_wasm.dll`）へ応用可能 |

---

## 3. 各モデルから Nanai へ取り入れる要素

### 3.1 VSCode Extension 式から取り入れる要素

- **遅延ロード（Activation Events）**: 全プラグインを起動時に読み込まず、コマンドやイベント発生時に初期化する設計。
- **宣言的マニフェスト（Contribution Points）**: フック対象やメニュー項目を事前宣言する構造。

### 3.2 Firefox Mobile / WebExtension 式から取り入れる要素

- **明示的権限モデル（`permissions`）**: モバイル環境（Android）向けにネットワーク・ストレージ権限を明示・制限する設計。
- **Worker 隔離・省電力ライフサイクル**: UI スレッドをブロックしない WebWorker 実行とイベント駆動スリープ。

### 3.3 Sakana Code 式から取り入れる要素

- **フロントエンド非依存のコア設計**: WebView（JS）とネイティブ（Rust / `plugin_wasm.dll`）の双方で共通ロジック・共通 ABI を共有できる構造。
- **WASM ミドルウェアによるフック**: 制御フロー（SHIORI / SAORI / PLUGIN のリクエスト・レスポンス処理）を WASM モジュールで安全に差し替える考え方。

---

## 4. 総合方針：Firefox/WebExtension を踏襲した Sakana Code / WIT 統合

これまでの比較を踏まえ、Nanai の WASM プラグイン基盤は **「Firefox Mobile / WebExtension の思想（権限・省電力ライフサイクル・Worker 隔離）を踏襲し、その実行・境界基盤を Sakana Code / WIT 式（フロントエンド非依存 Rust コア ＋ WIT 契約 ＋ WASM ミドルウェア）へ適用する」** 方針を採ります。

| 層 / 責務 | 踏襲・採用するモデル | 具体的な役割 |
| :--- | :--- | :--- |
| **権限・安全性・ライフサイクル** | **Firefox Mobile / WebExtension 式**（＋ VSCode 遅延ロード） | `permissions` による明示的権限宣言、イベント駆動起動、Worker / サンドボックス隔離、プラグイン単位の隔離 VFS（`storage.local` 相当） |
| **コア構造・インターフェース契約** | **Sakana Code / WIT 式** | フロントエンド非依存の Rust コア、WIT による型付き境界契約、WASM ミドルウェアによるパイプライン拡張 |
| **UI 拡張（WebView 専用）** | **WebExtension 式（JS/TS プラグイン）** | HTML/CSS/JS を用いた専用ウィンドウ・設定画面・リッチな Web API 連携 |
| **SSP 互換配布（`PLUGIN/2.0`）** | **さくらコード / `plugin_wasm.dll` アダプタ** | WebView WASM ローダー（基準）と `plugin_wasm.dll`（互換代替）で同一 `.wasm` を実行 |
