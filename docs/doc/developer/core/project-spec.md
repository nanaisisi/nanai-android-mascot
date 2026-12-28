# Nanai Android Mascot - プロジェクト仕様書

> **AI 関与について**: このドキュメントは GitHub Copilot / Antigravity の支援により作成・更新されました。キャラクター設定・仕様はオーナーユーザーと AI の協議により決定されています。

---

## 1. プロジェクト概要

**Nanai Android Mascot** は、伝統的なデスクトップマスコット規格「伺か（UKAGAKA）」を現代のマルチプラットフォーム環境（Windows / Android）で再現・進化させるためのオープンソース互換ソフトウェアです。

- **コア技術**: Tauri v2 + Rust + Vanilla Web (HTML5 / Modern JS / CSS3)
- **開発戦略**: Windows First（デスクトップ環境で互換コアを完全に実証）→ 段階的 Android 適応
- **主目的**: スマートフォン向けマスコット環境の現代的代替、および Web 標準技術を活用した高アクセシビリティな拡張基盤の提供

---

## 1.1 仕様定義の基本原則：独自仕様と推測仕様の分離

本プロジェクトでは、互換性と拡張性を担保するため、すべての仕様を以下の2つに明確に分類し、ドキュメントおよびコード実装に反映します。

### ① 独自仕様 (Unique Specifications / 管理: `doc-nam-spec`)

- **定義**: モバイル（Android）環境や Tauri/Rust/Web 標準技術への適応、および本プロジェクトが独自に定めたアーキテクチャや機能要件。
- **方針**: 設計判断の根拠やモバイル特上の振る舞い（オーバーレイ制御、WASMエンジン統合、タッチジェスチャーマッピング等）を明確に定義し、独自の拡張基盤として確立する。

### ② 推測仕様 / 明示されていない仕様 (Inferred & Implicit Specifications / 管理: `doc-ssp-inferred-spec`)

- **定義**: 公式ドキュメント（UKADOC等）に明記されていない、既存のSSPや過去のベースウェアの暗黙の挙動。
- **方針**: 「無知の知」の原則に基づき、推測でコードを記述せず、実機検証やリバースエンジニアリングで得られた事実・仮説をまず文面化（ドキュメント化）した上で、互換処理としてコードベースへ安全にフィードバックする。

---

## 2. 実装完了状況（ステータス一覧）

### ✅ 実装完了（Milestone 1〜4 統合済）

1. **ウィンドウ & レンダリング基盤**
   - 透過ウィンドウ表示（Windows 透過 / Android モバイル最適化）
   - マスコットのドラッグ移動 & タッチスワイプ移動
   - 画面端ドッキング退避 & タップ復帰機能
   - ポインタ透過制御（キャラクター非描画領域の `pointer-events: none`）
   - クイック終了ボタン（✖）& 安全なシャットダウンシーケンス

2. **描画 & サーフィス合成 (`surfaces.txt`)**
   - HTML5 Canvas 2D によるベース・オーバーレイ差分画像の合成
   - `surfaces.txt` の Collision（当たり判定領域）パース
   - 表示倍率を逆算した座標マッピングと部位（head, bust, skirt 等）ごとのタッチ判定

3. **さくらスクリプト & バルーンシステム**
   - さくらスクリプトトークナイザ & 非同期キューイング制御
   - `\0` (sakura) / `\1` (kero) スコープ別バルーン独立表示
   - `\s[ID]` によるリアルタイム表情切り替え
   - `\w[N]`, `\_w[N]` ウェイト制御、`\q[ラベル,ID]` 選択肢ボタン生成
   - クリック・タップによる全文早送りスキップ機能
   - バルーンテーマ着せ替え（モダン、アイボリー、コミック、ダーク）

4. **UI & 伺か標準メニューシステム**
   - 伺か標準スタイルの右クリックメニュー（`menu-iframe.html`）
   - 親子双方向通信（postMessage API）による安全な状態同期
   - 多階層サブメニュー対応（シェル倍率、ゴースト一覧、バルーン着せ替え）
   - アクセスキー（括弧内アルファベット）対応
   - シェル倍率（50%, 75%, 100%, 125%, 150%, 200%）リアルタイム拡縮
   - モーダルベース UI（ゴースト一覧、設定、デバッグ、プラグイン等）

5. **ファイルシステム & 文字コード (VFS)**
   - `encoding_rs` による Shift_JIS (CP932) ↔ UTF-8 自動判別・透過読込
   - 大文字・小文字の表記揺れを吸収する仮想パス解決（VFS）
   - 標準公式ゴースト `mock_nanai` の同梱・自動探索

6. **SHIORI 連携 & 多層フォールバック**
   - SHIORI 3.0 プロトコルレイヤー（buildRequest / parseResponse）
   - Web Worker サンドボックスによる非同期 SHIORI 実行環境
   - `OnBoot`, `OnMouseClick`, `OnChoiceSelect`, `OnSecondChange` イベントパイプライン

### 🚧 今後の拡張・継続課題

- C/C++ ネイティブ SHIORI（里々・YAYA）の WebAssembly（WASM）本番バイナリ同梱・最適化
- Android 実機環境での `SYSTEM_ALERT_WINDOW` および常駐サービスのパッケージング・検証
- ネットワーク自動更新（`OnUpdate` による NAR ファイルのダウンロード・展開）

---

## 3. 伺か標準メニュー仕様と実装対比

本ソフトウェアは、伺か標準のメニューツリーを忠実に実装しています。

```text
メインキャラクター (\0 sakura) メニュー構成:
├── おすすめ (R)              → (ゴースト定義 / モーダル)
├── ポータルサイト (T)        → (ゴースト定義 / 外部ブラウザ)
├── ネットワーク更新 (U)      → OnUpdate イベント発火
├── ────────────────
├── ヘッドライン/ニュース (H) → OnHeadline イベント発火
├── プラグイン (P)            → プラグイン管理モーダル表示
├── メールチェック (M)        → OnBIFF イベント発火
├── シェル倍率 (S)            → [50%, 75%, 100%, 125%, 150%, 200%]
├── バルーン倍率 (B)          → [80%, 100%, 120%, 150%]
├── 設定 (O)                  → 設定モーダル表示
├── ────────────────
├── ゴースト切り替え (G)      → 動的探索ゴースト一覧サブメニュー
├── シェル (S) / 着せ替え (C) → インストール済みシェル一覧サブメニュー
├── バルーン (B)              → バルーンテーマ一覧サブメニュー
├── ────────────────
├── 情報 (A)                  → ヘルプ/バージョンモーダル表示
├── アイコン化 (I)            → 最小化 (Ctrl+I)
├── ────────────────
├── 終了 (W)                  → アプリ終了 (Ctrl+W)
└── 全て終了 (X)              → 全プロセス終了 (Ctrl+Q)
```

---

## 4. プロジェクトファイル構成

```text
nanai-android-mascot/
├── src/                      # フロントエンド (Vanilla Web)
│   ├── index.html            # メイン Single Activity Container
│   ├── main.js               # アプリケーションエントリ
│   ├── menu-iframe.html      # 伺か標準右クリックメニュー (独立UI)
│   ├── js/
│   │   ├── surface.js        # Canvas 2D サーフィス合成 & Collision判定
│   │   ├── sakura-script.js  # さくらスクリプトトークナイザ & 文字送り
│   │   ├── ghost.js          # ゴースト状態・タイマー・トーク制御
│   │   ├── interaction.js    # ドラッグ・スワイプ・画面端スナップ
│   │   ├── shiori-protocol.js# SHIORI 3.0 プロトコルパーサー
│   │   ├── shiori-worker.js  # SHIORI 非同期 Web Worker
│   │   └── modal-manager.js  # モーダル管理システム
│   └── css/
│       ├── base.css          # 透過・基本レイアウト
│       ├── mascot.css        # マスコット配置・バルーン装飾
│       ├── menu.css          # 右クリックメニュー装飾
│       └── modal.css         # モーダル共通スタイル
├── src-tauri/                # バックエンド (Rust / Tauri v2)
│   ├── src/
│   │   ├── lib.rs            # コアロジック、VFS、文字コード、Tauriコマンド
│   │   └── main.rs           # エントリポイント
│   └── tauri.conf.json       # ウィンドウ・透過・権限設定
├── assets/                   # アセット
│   ├── ghost/                # ゴースト格納 (mock_nanai等)
│   └── balloon/              # バルーン格納
└── docs/                     # 体系的ドキュメント群
```

---

## 5. ビルド & 実行方法

### 5.1 Windows (開発・検証)

```bash
# 依存関係チェック
cargo check

# 開発モード起動 (デバッグログ付き)
RUST_LOG=debug cargo tauri dev

# リリースインストーラー作成
cargo tauri build
```

### 5.2 Android (ビルド・実機実行)

```bash
# リリースビルド（環境変数・--cfg reqwest_unstable 自動設定）
npm run android:build

# デバッグビルド (aarch64)
cargo tauri android build -d -t aarch64

# 実機実行
cargo tauri android run
```

直接 `cargo tauri android build` を実行する際に `reqwest` (`http3` feature) のエラーや `sccache` 干渉が出る場合は、Nushell 等の `with-env` で `RUSTFLAGS: "--cfg reqwest_unstable"` および `RUSTC_WRAPPER: ""` を指定してください（詳細は [dev-troubleshooting.md](../release-and-ops/dev-troubleshooting.md) を参照）。

---

_最終更新日: 2026年10月24日_
_バージョン: v1.0.0-phase2_
