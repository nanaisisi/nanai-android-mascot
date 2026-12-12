# Contract: Wave 1-3 Feature, UI, IPC & Specification Interfaces

**Feature**: `001-issue-triage-roadmap` | **Date**: 2026-12-06 | **Spec**: [spec.md](../spec.md)

## 1. Wave 1 Contracts (Windows-First UI, Marker & Lifecycle)

### 1.1 `#315` Marker & Marker Chroma-Key Contract

- **事前更新仕様書**: `docs/doc/nam-spec/shiori-script/sakura-script-and-balloon-spec/`
- **入力**:
  - SHIORI レスポンスの `Marker` ヘッダー、またはさくらスクリプト内マーカー指定
  - バルーンのマーカー画像アセット（`sstpmarker` / `onlinemarker` 等）および任意の同名 `.pna` マスク
- **振る舞い契約**:
  1. テキストマーカーは既存の `Marker` 優先ルールと位置補正を維持する。
  2. 画像マーカーに `.pna` が存在する場合は `.pna` アルファ合成を優先する。
  3. `.pna` が存在せず透過色指定または不透明ビットマップ（BMP / 非透過 PNG）の場合は、本体サーフェス・バルーンと同一基準のクロマキー透過処理を適用し、背景矩形が残らないようにする。
  4. 既にアルファチャンネル付き PNG でありクロマキー指定不要な画像は元の透過情報を損なわない。

### 1.2 `#327` Menu Sidebar Aspect Ratio Contract

- **事前更新仕様書**: `docs/doc/ssp-spec/external-specs/menu-bitmap/` および `docs/doc/nam-spec/ui/shell-menu-pictures-spec/`
- **振る舞い契約**:
  1. サイドバー画像はメニュー項目数に応じた高さ変動が発生しても、元画像の縦横比（`naturalWidth / naturalHeight`）を歪めて引き伸ばしてはならない。
  2. コンテナ高さと画像高さの差は、仕様で定めた配置基準（上寄せ・下寄せ・中央）および背景色または自然なクリッピングで処理し、HiDPI スケール変更時も比率を維持する。

### 1.3 `#328` Menu Switching Between Shells Contract

- **事前更新仕様書**: `docs/doc/nam-spec/ui/context-menu-spec/` および `docs/doc/nam-spec/ui/submenu-window-spec/`
- **振る舞い契約**:
  1. シェル切替時およびメニュー表示前処理で、新シェルのメニュー背景画像（`menu.background.*` 等）の読み込み・サイズ確定・レイアウト適用を**ウィンドウ可視化（表示開始）の前**に完了させ、表示開始後に背景画像のサイズ切り替えやチラつきが発生してはならない。
  2. 複数キャラクター（`\0` / `\1` 等）間でコンテキストメニューを開いた際、メニュー背景・対象キャラ依存項目・シェル一覧サブメニューが対象キャラ／現在シェルと一致しなければならない。
  3. 同期メッセージに `sync_revision` を含め、非同期応答の逆転による旧シェル背景や古いメニュー状態の上書きを防ぐ。背景画像読み込みが失敗または上限 `1000ms` を超過した場合はフォールバック表示へ確定させてから表示を開始する。

### 1.4 `#317` Menu Finish Waiting for Ghost Finish Event Contract

- **事前更新仕様書**: `docs/doc/nam-spec/shiori-script/shiori-integration/`
- **振る舞い契約**:
  1. メニューの「終了」操作時、即座にプロセス終了せず SHIORI へ `OnClose`（Reference0: 終了理由）を送信する。
  2. `OnClose` が有効なさくらスクリプトを返した場合、終了タグ（`\-`）到達またはスクリプト再生完了までプロセス終了を待機する。
  3. `OnClose` が空応答・エラー・未実装の場合、または上限タイムアウト（既定 `10000ms`、許容 `5000`〜`30000ms`）超過時は安全にプロセス終了へフォールバックする。
  4. 待機中にユーザーが再度終了を要求した場合は、即時強制終了へ遷移して操作不能（ハング）を防ぐ。

### 1.5 `#316` Util Window Design & Move Contract

- **事前更新仕様書**: `docs/doc/nam-spec/ui/context-menu-spec/` および `docs/doc/ssp-spec/window-snap-inferred-spec.md`
- **対象ウィンドウ範囲**: 設定ウィンドウ（`settings`）、ゴースト情報・規約/ライセンスモーダル（`info` / `terms` / `licenses`）、カレンダーウィンドウ（`calendar`）、開発・コンプライアンス補助ウィンドウ（`dev-tools` / `compliance`）、ローディングバナー（`loading_banner`）などのユーティリティ／補助ウィンドウ群
- **振る舞い契約**:
  1. 対象ユーティリティウィンドウ群は共通のヘッダー構造・余白・操作ボタン・多言語ラベル（`ja` / `en`）へ統一する。
  2. ドラッグ移動は `requestAnimationFrame` コアレス（必要時 16ms フォールバック）およびインフライト制御で行い、終了・`blur`・`touchcancel` 時に必ずループを解放する。
  3. 初期表示・リセット座標は `monitor.work_area()` と `scaleFactor` 基準で算出し、タスクバー下や画面外へ見失わないようにする。

---

## 2. Wave 2 Contract (Standard Specification Support)

### 2.1 `#311` `metainfo-standard` Contract

- **事前更新仕様書**: `docs/doc/nam-spec/ghost/standard-ghost-spec/`
- **振る舞い契約**:
  1. ゴースト・シェル・バルーンの標準メタ情報ファイルを VFS 経由で検出し、妥当なフィールドを構造化データとして読み込む。
  2. 既存の `descript.txt` 読み取りを破壊せず、非空の標準メタ情報フィールド（`name` / `author` / `version` / `license` / `homeurl`）は `metainfo-standard` を優先し、未定義・空フィールドは `descript.txt` へフォールバックして情報モーダル等へ表示する。
  3. 不正・欠損したメタ情報ファイルがあっても起動や読み込みを失敗させず、警告ログを出して `descript.txt` フォールバックで継続動作する。

---

## 3. Wave 3 Contracts (Android Experience & Continuity)

> Android ネイティブ側（`AndroidOverlayPlugin.kt` 等）が未実装・スタブの段階では、Rust コマンド定義と実装済みネイティブ挙動を明確に区別し、実機検証完了まで「実機未検証」と明示する（Constitution Principle II）。

### 3.1 `#295` Android Tray Image Reuse, Persistent Notification & In-App Menu Button

- **事前更新仕様書**: `docs/doc/nam-spec/platform/android-overlay-and-service-spec/`
- **契約**:
  1. デスクトップ向けに管理されているトレイ画像資産（ゴースト固有トレイアイコン、未設定時はアプリ標準トレイアイコン）を Android でも共通の解決経路で再利用する。
  2. 既存のアプリ画面上メニュー起動ボタンを、再利用したトレイ画像ベースのメニュー起動ボタンへ置き換える（ボタン重複配置を避け、ゴースト切替に追従してアイコンを更新する）。
  3. 常駐通知（Foreground Service Notification）にも同じトレイ画像資産を活用し、通知からメニュー呼び出し・オーバーレイ切替・終了の基本操作へアクセスできるようにする。

### 3.2 `#319` In-App / Overlay Continuity Contract

- **事前更新仕様書**: `docs/doc/nam-spec/android-unified-overlay.md`
- **契約**:
  1. インアプリ表示⇔オーバーレイ表示の切替時に `AndroidDisplayContinuitySnapshot`（位置比率・サーフェス ID・着せ替え・バルーン状態）を IPC で引き継ぐ。
  2. 切替後にゴーストの再起動や不必要な SHIORI `OnBoot` 再発火を起こさず、直前の表示状態を復元する。

### 3.3 `#324` Android Background Sound Contract

- **事前更新仕様書**: `docs/doc/nam-spec/platform/android-overlay-and-service-spec/`
- **契約**:
  1. バックグラウンド／オーバーレイ時の音声再生はユーザー設定で ON/OFF 制御可能とする。
  2. Android `AudioManager` のオーディオフォーカス変化（通話・他アプリ再生等）に応じて自動一時停止またはダッキングし、`onTrimMemory` 時はキャッシュを解放する。
