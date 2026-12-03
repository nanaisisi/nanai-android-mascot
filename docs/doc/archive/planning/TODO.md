> **[アーカイブ / 履歴文書]** 本ドキュメントは初期開発時の TODO 記録です。現在の開発ロードマップおよび最新タスクは [implementation-roadmap.md](../../developer/roadmap/implementation-roadmap.md)・[near-term-implementation-plan.md](../../developer/roadmap/near-term-implementation-plan.md) を参照してください。

# Nanai Android Mascot - 開発 TODO

> **AI 関与について**: このドキュメントは GitHub
> Copilot の支援により作成されました。キャラクター設定・仕様はオーナーユーザーと AI の協議により決定されています。

## 🚨 緊急対応が必要な問題

### 1. Tauri アプリ起動エラーの解決

- **現象**: `cargo tauri dev`実行時にアプリが即座に終了（Cargo ビルド確認完了・エラー解消）
- **対応策**:
  - [x] RUST_LOG=debug での詳細ログ確認
  - [x] src-tauri/tauri.conf.json の設定確認
  - [x] 依存関係の問題調査・コンパイル成功（`cargo check` 正常終了）
  - [x] 最小構成での Tauri アプリ動作確認

### 2. setupEventListeners のクリーンアップ

- **現象**: 削除済みメニュー要素への参照が残存
- **対応策**:
  - [x] 古いメニューアイテムのイベントリスナー削除
  - [x] iframe メニュー対応への統一
  - [x] 右クリックメニューの修正

## 🎯 優先度：最高（Phase 2: インタラクション & スクリプト統合）

詳細仕様: [docs/design/implementation-plan-and-spec.md](./implementation-plan-and-spec.md)

### 3. さくらスクリプト再生キューとサーフィスの完全連動

- [x] `\s[ID]` による [src/js/surface.js](../../src/js/surface.js) のリアルタイム表情切り替え接続
- [x] `\w`, `\_w` ウェイトとバルーンタイピング表示の非同期実行
- [x] クリックによる全文スキップ機能のバルーンUI組み込み

### 4. 当たり判定（Collision）からの SHIORI イベント発火

- [x] 各部位タッチ時の `OnMouseClick`（Reference4: 部位ID）生成
- [x] 選択肢 `\q[ラベル,ID]` クリック時の `OnChoiceSelect` イベント返送パイプライン構築
- [x] 定期タイマー（OnSecondChange）とランダムトーク発生

## 🎯 優先度：高

### 5. iframe メニューの完全動作確認

- **現状**: 親子双方向通信（状態同期・アクション返送）実装完了
- **対応策**:
  - [x] 親子ウィンドウ間通信の検証（postMessage 双方向）
  - [x] menu-iframe.html の独立動作確認
  - [x] index.html でのメッセージ受信確認
  - [x] コンソールログでの動作追跡

### 6. 標準伺かメニューへの移行

- **現状**: 伺か標準スタイル＋サブメニュー階層化
- **対応策**:
  - [x] メニュー項目の伺か標準仕様への変更
  - [x] アクセスキー（括弧内文字）の実装
  - [x] メニュー階層構造の実装（シェル倍率、ゴースト一覧）
  - [x] セパレーター（────）の実装

### 7. ゴースト存在確認時のエラーハンドリング

- **現状**: ディレクトリ巡回スキャン & 相対パス解決エラー通知に対応
- **対応策**:
  - [x] デバッグ用の詳細ログ追加
  - [x] ゴーストディレクトリスキャンの確実性向上（サブディレクトリ自動探索）
  - [x] 存在しないゴーストの適切なフォールバック処理（mock_nanai）

### 8. ハードコード廃止と設定・定数モジュール化

- **現状**: `GhostController` や `shiori-worker.js`、パス解決に固定文字列（`mock_nanai`, `../../../assets/ghost`）が存在
- **対応策**:
  - [x] 設定・定数モジュール（`src/js/config.js`）の一元化
  - [x] `GhostController` のパス解決・初期ゴースト選択の動的化
  - [x] `shiori-worker.js` の対話辞書・レスポンスデータのモジュール化
  - [x] `cargo check` & `cargo tauri dev` 動作検証（ビルドチェック完了）

## 🔧 優先度：中

### 9. 設定システムの拡充

- **現状**: シェル・バルーン倍率制御およびLocalStorage永続化に対応
- **対応策**:
  - [x] シェル倍率制御の実装（50%〜200%）
  - [x] バルーン倍率制御の実装（80%〜150%）
  - [x] 表示設定の詳細化（ダークモード、スケール連動）
  - [x] キーボードショートカットの設定（Escape, Ctrl+I, Ctrl+W, アクセスキー）

### 9. モーダルシステムの改善

- **現状**: モーダル状態管理・リセット・ログエクスポート・共通通知に対応
- **対応策**:
  - [x] モーダル間の状態共有（LocalStorage & AppState）
  - [x] リアルタイム更新機能（ゴースト選択即時切替・倍率即時プレビュー）
  - [x] エラー表示の統一化（showNotification ヘルパー導入）
  - [x] ユーザビリティの向上（設定リセット、ログテキストエクスポート）

### 10. SHIORI 連携の完全実装

- **現状**: SHIORI 3.0 プロトコルレイヤーおよび Web Worker 非同期実行パイプライン実装完了
- **対応策**:
  - [x] SHIORI 3.0 プロトコルの完全実装（ShioriProtocol: buildRequest, parseResponse）
  - [x] イベント処理の拡充（OnBoot, OnMouseClick, OnChoiceSelect, OnSecondChange）
  - [x] エラーハンドリングの改善
  - [x] C++ライブラリ / WASM との統合基盤（[src/js/shiori-worker.js](../../src/js/shiori-worker.js) & [src/cpp/yaya_rust_interface.h](../../src/cpp/yaya_rust_interface.h)）

## 🎨 優先度：低

### 11. 複数キャラクター対応

- **現状**: sakura（0 番）および kero（1 番）の同時表示・スコープ別バルーン・掛け合いに対応
- **対応策**:
  - [x] kero（1 番）キャラクターの表示基盤（#kero-display, #kero-character）
  - [x] キャラクター間の連携（\0 / \1 スコープ別バルーン表示 & 掛け合いスクリプト）
  - [x] 独立したドラッグ移動・タップ/なで判定
  - [x] 表示レイアウトの調整（mascot.css スタイル定義）

### 12. 着せ替え・シェル機能

- **現状**: 着せ替えサブメニュー（C）、動的シェル切り替え、surfaces.txt再ロード、OnShellChanged通知に対応
- **対応策**:
  - [x] シェルファイルのスキャン & サブメニュー同期（sync-shells）
  - [x] シェル切り替え機能（GhostController.selectShell）
  - [x] 着せ替え UI の実装（menu-iframe.html シェル階層メニュー）
  - [x] シェル情報の表示（チェックマーク表示 & バルーン通知）

### 13. バルーン管理の詳細化

- **現状**: バルーンテーマ着せ替え（標準モダン、アイボリー、コミック、ダークモダン）および永続化に対応
- **対応策**:
  - [x] バルーンテーマ／スタイルの設定（mascot.css テーマクラス定義）
  - [x] バルーン切り替え機能（ModalManager.renderBalloonList & setBalloonTheme）
  - [x] バルーンモーダルとのリアルタイム連動 & LocalStorage 永続化
  - [x] 自動バルーン表示 & タイピング早送りスキップ連携

### 14. ネットワーク機能

- **現状**: メニュー「ネットワーク更新 (U)」「ヘッドライン/ニュース (H)」および OnUpdate / OnHeadline / OnBIFF イベント送受信連携対応済み
- **対応策**:
  - [x] RSS/ヘッドライン機能（OnHeadline イベントパイプライン・メニュー (H) 連携）
  - [x] ネットワーク更新機能（OnUpdate イベントパイプライン・メニュー (U) 連携）
  - [x] プラグインシステム（拡張機能一覧モーダル・トグル基盤）
  - [x] メールチェック機能（OnBIFF / OnBIFFComplete イベントパイプライン連携）

### 15. アーカイブファイル取り込み・導入（NAR / ZIP）

- **現状**: メニュー「ファイル取り込み・導入 (I)」、専用モーダル、安全な解凍（Zip Slip防止）・install.txt解析・自動再スキャン・即時切り替えに対応
- **対応策**:
  - [x] `.nar` / `.zip` アーカイブの解凍と安全な展開（`install_ghost_archive`）
  - [x] `install.txt` 自動パース（Shift_JIS / UTF-8 両対応）
  - [x] 右クリックメニューへの「ファイル取り込み・導入 (I)」項目追加 & ショートカットキー（I）
  - [x] 取り込みモーダル UI（ファイル選択・進捗ステータス・自動ロード・バルーン通知）

### 16. コア解析・プロトコル処理の Rust 移行（二重実装の解消）

- **方針**: DOM/UI非依存の解析・プロトコル処理を `../../../crates/ui` / Tauri コマンドに一元化
- **対応策**:
  - [x] `surface-parser.js` / `shell-manifest.js` の解析処理を Rust（`crates/ui::surfaces`, `manifest`）へ移譲（`parse_surfaces_text` / `shell_manifest`）
  - [x] `sakura-parser.js`（さくらスクリプト構文解析）の Rust 側（`crates/ui::script`）一元化（`parse_sakura_script`）
- [x] `shiori-protocol.js` の Rust 側（`crates/ui::shiori`）統合と IPC 連携（JS は Rust 解析済みレスポンス変換のみに一本化・レガシー自前パース廃止）
- [x] アニメーションタイムライン計算（`crates/ui::animation`）とフロントエンド描画の連携整理（`animation_timeline` コマンド新設・pattern ウェイト `min-max` 範囲指定対応）

## 🧪 検証・テスト項目

### 現在の実装の動作確認

- [x] メニューボタンのクリック応答
- [x] iframe メニューの表示・非表示
- [x] モーダルの開閉動作
- [x] ゴーストスキャン機能（ディレクトリ巡回 & フォールバック）
- [x] 設定の保存・読み込み（シェル倍率・バルーン倍率・リセット）
- [x] キーボードショートカット（Ctrl+I, Ctrl+W, Escape, アクセスキー）

### 新機能の動作確認

- [x] 伺か標準メニューの動作（階層サブメニュー、動的ゴースト一覧同期）
- [x] さくらスクリプト再生 & 表情連動（\w, \s, \q, 早送りスキップ）
- [x] 部位当たり判定（surfaces.txt Collision パース & タップ/なで判定）
- [x] 複数キャラクター表示（sakura / kero 連動 & スコープ別バルーン）
- [x] シェル切り替え（着せ替え）機能
- [x] バルーン着せ替え機能
- [x] 本格 C++/WASM SHIORI 3.0 プロトコル連携（ShioriProtocol / Web Worker 非同期サンドボックス）

## 📋 完了済み項目

### ✅ UI 基盤の実装

- [x] 透過ウィンドウの基本実装
- [x] 右上メニューボタンの実装
- [x] 右上クイック終了ボタン（✖）の実装 & 安全なシャットダウンフロー
- [x] iframe ベースメニューシステム（伺か標準右クリックメニュー）
- [x] モーダルベース UI
- [x] CSS スタイリング

### ✅ ゴースト管理基盤

- [x] ゴーストスキャン機能
- [x] ゴースト選択機能
- [x] ゴースト表示制御
- [x] LocalStorage 状態管理

### ✅ 設定システム基盤

- [x] 設定の保存・読み込み
- [x] UI 設定の適用
- [x] デバッグモーダル
- [x] ログ出力機能

### ✅ ドキュメント整備

- [x] プロジェクト仕様書の作成
- [x] 伺か標準メニュー仕様の整理
- [x] 現在の実装状況の文書化
- [x] TODO リストの作成

---

- 全マイルストーン（Milestone 1〜4: UI・スクリプト・当たり判定・着せ替え・SHIORI 3.0・Android基盤）統合完了
- Rust バックエンドビルド検証（`cargo check`）正常終了

更新日: 2026 年 10 月 24 日
