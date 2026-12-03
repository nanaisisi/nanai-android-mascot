# Tauri v2 全プラグイン移行・活用検討書

- **ステータス**: 検討中（未決定）
- **対象範囲**: Tauri v2 公式プラグイン全 31 種およびプロジェクト固有機能の自作 Tauri プラグイン化
- **関連文書**:
  - [Android マルチランタイム・クレート整理計画](../../developer/design-cache-and-async/android-system-and-crate-cleanup-plan.md)
  - [本体アップデーター仕様](../../developer/release-and-ops/app-updater.md)
  - [Windows 配置先・UserDataRoot 検討書](./windows-install-and-data-directory-study.md)

---

## 1. 検討の目的と「移行できないのか？」に対する結論

本ドキュメントは、現在 `src-tauri/` および `ui/` に存在する独自実装・プラットフォーム連携機能について、**Tauri v2 公式プラグイン全 31 種** への移行可否・代替手段・仕様上の制約を網羅的に検討したものである。

「なぜ一部のプラグインを推奨しないのか、本当に移行できないのか」に対する結論は以下の通り。

1. **技術的に「絶対に不可能」なプラグインは少ない**: `window-state` や `store` や `positioner` も、対象ウィンドウや保存対象を限定すれば技術的には導入できる。
2. **問題になるのは「プロジェクト固有の不変条件（Invariants）との二重管理・仕様衝突」**:
   - 本プロジェクトは、マルチウィンドウ（キャラ複数 + バルーン + メニュー）の `work_area()` 基準配置、スナップ、バルーンの縦境界厳格クランプ、相対オフセット追従という独自仕様を持つ。
   - また、設定やデータ保存は `UserDataRoot`（ポータブルモード `.portable`・別ドライブ移行・人間が編集可能な `config.local.toml`）と密結合している。
   - 汎用プラグインで一部だけを自動化すると「復元後に独自ロジックで再補正する」二重処理や不整合が発生しやすいため、**「技術的に可能だが、保守性・仕様準拠の観点で採用を見送る」** 判断と **「部分導入・段階移行する」** 判断を明確に切り分ける必要がある。

---

## 2. 導入済みプラグインの現状と課題

現在 `src-tauri/Cargo.toml` および `package.json` に宣言されている公式プラグインは 6 種である。

| プラグイン名 | Rust 依存 | JS 依存 | `lib.rs` 初期化 | Capabilities 登録 | 現状と課題 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `tauri-plugin-opener` | あり | あり | あり | `opener:default` | `open_ghost_directory` 等で利用中。CLI ヘルプ起動（`setup/cli/help.rs`）の `cmd`/`open`/`xdg-open` 直叩きは未統一。 |
| `tauri-plugin-dialog` | あり | あり | あり | `dialog:default` | インストール・ゴースト選択・設定モーダルで利用中。 |
| `tauri-plugin-updater` | あり (desktop) | あり | あり (desktop) | `updater:default` | `commands/update/app_updater.rs` で利用中。 |
| `tauri-plugin-cli` | あり (desktop) | あり | あり (全プラットフォーム) | `cli:default` (`desktop.json`) | `lib.rs` で `#[cfg(desktop)]` なしに `.plugin()` 登録されている。`setup/cli/` の `clap` パーサと併用中。 |
| `tauri-plugin-fs` | あり | あり | **未初期化** | **未登録** | `ui/ts/core/host-bridge.ts` の `readFile` が動的 import しているが、未配線のため実動作時は空配列へフォールバックする状態。 |
| `tauri-plugin-os` | あり | あり | **未初期化** | **未登録** | 依存のみ存在し、コード上での実利用が確認されていない（`shiori/property/` は Rust 標準 `std::env::consts` 等を使用）。 |

---

## 3. Tauri v2 公式プラグイン全 31 種 移行・採用可否一覧

### 3.1 移行・活用を推奨するプラグイン（高優先度）

| プラグイン | 対象プラットフォーム | 現状の独自実装 | 移行・活用方針 | 技術的制約・注意点 |
| :--- | :--- | :--- | :--- | :--- |
| `log` | Desktop / Mobile | `common/logging.rs` の独自 `LogLevel` / `println!` マクロ上書き、`frontend_log.rs` | **移行推奨**: Rust と WebView 双方のログ、ファイルローテーション、Android Logcat を統一する。 | CLI の `--quiet` / `--log-level=` 引数に応じた動的レベルフィルタを `tauri_plugin_log::Builder` に渡す設計が必要。 |
| `deep-link` | Desktop / Mobile | `commands/web.rs` の `handle_ukagaka_uri` (`ukagaka://`, `ghost://`, `sstp://`) | **移行推奨**: OS への URI スキーム登録と起動・フォーカス時ペイロード受信をプラグインに委譲する。 | 既存の `ukagaka-install-url` / `sstp-execute-script` イベント発火ロジックはコールバック内へ統合可能。 |
| `single-instance` | Desktop | `shiori/fmo.rs` の Win32 `OpenMutexA` / `CreateMutexA` | **部分移行推奨**: アプリ自身の二重起動防止・2つ目の起動引数（`.nar` や URI）の転送に採用する。 | SSP 等の他ベースウェア互換用 Mutex（`sakura` 等）および `--bootunlock` 仕様は `fmo.rs` 側に残す必要がある。 |
| `fs` | Desktop / Mobile | `commands/file/`、`host-bridge.ts` | **配線整理**: `lib.rs` 初期化と `capabilities` 登録を行うか、Rust コマンド集約方針なら依存を削除する。 | Shift_JIS デコードや大文字小文字非区別解決（`nanai-vfs`）が必要な箇所は Rust 側コマンド維持が必須。 |
| `os` | Desktop / Mobile | `std::env::consts` 等 | **整理**: JS 側で OS 判別したい場合のみ初期化・許可し、不要なら依存を削除する。 | Android / Desktop 分岐は既存の `tauri-helper.ts` と役割が重複しないよう整理する。 |
| `cli` | Desktop | `setup/cli/` (`clap`) と併用 | **整理**: `--offline-dump` 等の CLI 専用終了処理は `clap` に残し、GUI 起動後オプションの役割境界を明確化する。 | `lib.rs` での `.plugin(tauri_plugin_cli::init())` 呼び出しに `#[cfg(not(any(target_os = "android", target_os = "ios")))]` を付与する。 |
| `opener` | Desktop / Mobile | `commands/file/general.rs` 等 | **統一**: `setup/cli/help.rs` 内の `std::process::Command` (`cmd` / `open` / `xdg-open`) のうち GUI 起動後の経路を寄せる。 | `--help-url` 等のプリ GUI 終了パスでは Tauri ランタイム起動前のため標準プロセス起動が必要。 |

### 3.2 用途・機能要件次第で採用可能なプラグイン（中〜低優先度）

| プラグイン | 対象プラットフォーム | 現状・代替手段 | 移行・採用方針 | 技術的制約・注意点 |
| :--- | :--- | :--- | :--- | :--- |
| `global-shortcut` | Desktop | WebView 内 `keydown` イベント（`Ctrl+Shift+F10` / `F12` 等） | **要件次第**: 非フォーカス時でもキャラ・バルーン位置初期化を受け付けたい場合のみ導入する。 | 他アプリとのキー競合（グローバルフック）のリスクがあるため、フォーカス時限定仕様なら現行維持が安全。 |
| `autostart` | Desktop | 未実装 | **新規機能向け**: 将来的に「OS 起動時に自動起動」設定を追加する場合にそのまま採用可能。 | 現行機能に存在しないため、機能追加時に検討。 |
| `notification` | Desktop / Mobile | Android フォアグラウンド通知（Kotlin 側）等 | **部分活用**: デスクトップでの更新通知やバックグラウンド通知に利用可能。 | Android 常駐サービス（Foreground Service）の継続通知チャネル管理自体はネイティブ側が必須。 |
| `process` | Desktop / Mobile | `app_handle.exit()` / `app_handle.restart()` / `lifecycle.rs` | **部分活用**: フロントエンドから直接アプリ再起動・終了を呼びたい場合に利用可能。 | `lifecycle.rs` の終了フック（Android オーバーレイ停止や Windows プロセス後処理）と整合させるため、現状の Rust コマンド経由の方が安全。 |
| `clipboard-manager` | Desktop / Mobile | ブラウザ Clipboard API / 未実装 | **新規機能向け**: スクリプトログのコピーや定型操作を確実にしたい場合に導入可能。 | WebView の権限プロンプトを回避できるメリットがある。 |
| `persisted-scope` | Desktop / Mobile | `UserDataRoot` 配下アクセス | **併用検討**: `dialog` でユーザーが選択した外部フォルダへのアクセス権を再起動後も保持したい場合に有効。 | `fs` プラグインをフロントエンドから本格利用する場合にのみ意味を持つ。 |
| `shell` | Desktop | `std::process::Command`（`shiori-host` 起動・`taskkill` 等） | **限定的**: 外部ツール・サイドカー起動を JS 側から制御したい場合に利用可能。 | セキュリティスコープ管理が厳格になるため、SHIORI ホストやプロセス管理は Rust 側実装維持の方が制御しやすい。注意：`opener` 導入済みのため URL/ファイル起動用途は `opener` を使用する。 |

### 3.3 「本当にやれないのか？」— 移行に強い制約・トレードオフがあるプラグイン

以下のプラグインは技術的に導入すること自体は可能だが、本プロジェクトの仕様・アーキテクチャと衝突するため、**全面移行ではなく限定利用または見送り** が妥当である。

| プラグイン | 技術的にできること（部分的移行案） | 本プロジェクトでの課題・見送り理由 |
| :--- | :--- | :--- |
| `window-state` | `with_denylist` で `balloon_window_*` やメニュー等を除外し、メイン／キャラウィンドウのサイズ・座標保存のみを委譲する。 | 1) バルーンはキャラからの相対オフセットと `work_area()` 縦方向クランプが必須であり汎用復元と合わない。 2) キャラウィンドウも初期位置・スナップ・HiDPI スケール・マルチキャラ管理と連動しており、プラグインが復元した直後にアプリ側で再検証・補正すると処理が二重化する。 3) `UserDataRoot` 切り替え時の設定移行対象にも含めにくい。 |
| `positioner` | システムトレイ右クリック時のメニュー表示位置計算（`TrayCenter` 等）に部分利用できる。 | キャラ・バルーン配置は `work_area()` 基準・他キャラへのスナップ・キャラ相対配置が要件であり、画面 8 方向＋トレイ近傍のプリセットだけでは仕様を満たせない。 |
| `store` | `last_ghost` や `recent_files` のような「アプリ内部キャッシュ・履歴」のみを JSON ストアへ分離する。 | メイン設定は人間が編集可能な TOML（`config.initial.toml` / `config.local.toml`）であり、`set_user_data_root` によるファイル単位の別ドライブ移行対象でもある。設定本体を `store` (JSON) へ移すと互換性・可搬性を損なう。 |
| `http` | フロントエンド（TS）から直接外部 URL を取得したい場合に CORS 回避クライアントとして使える。 | ネットワーク更新（`updates2.dau` の Shift_JIS パースや `.nar` 展開）は Rust 側 `reqwest` で完結しており、JS 側へ HTTP 権限を開くメリットが薄い（攻撃面も広がる）。 |
| `upload` | フロントエンドからマルチパートアップロードを行いたい場合に利用可能。 | 現状アップロード機能が主要な要件になく、必要時も Rust 側 `reqwest` で対応可能。 |
| `websocket` | フロントエンドから Rust 経由の WebSocket クライアントを使いたい場合に利用可能。 | SSTP 連携等はローカル TCP/HTTP や Rust 側で処理する構造であり、現行不要。 |
| `sql` | 将来的に大量のゴースト履歴・検索インデックス・スケジュールを RDB 管理したい場合に利用できる。 | 現状はファイル・TOML・JSON ベースで十分軽量に動作しており、SQLite 導入は過剰（バイナリサイズ増）。 |
| `stronghold` | API キーや秘匿トークンを暗号化保存したい場合に利用できる。 | 現状シークレット管理要件がない。将来 AI/LLM API キーを扱うフェーズで再検討余地あり。 |
| `localhost` | 本番ビルドでもローカル HTTP サーバー経由でアセットを配信したい場合に使える。 | Tauri 標準のカスタムプロトコル（`asset://` 等）や Rust コマンドで完結しており、ローカルポート開放のセキュリティリスクを負う必要がない。 |

### 3.4 モバイル専用・ハードウェア系プラグイン（現状用途なし）

| プラグイン | 機能概要 | 現状の評価 |
| :--- | :--- | :--- |
| `haptics` | バイブレーション・触覚フィードバック（Android/iOS） | 将来的に Android でキャラクターをつついた際の触覚フィードバックとして導入余地あり（低優先度）。 |
| `biometric` | 生体認証（FaceID / 指紋） | 本アプリの用途に不要。 |
| `barcode-scanner` | カメラによる QR / バーコード読み取り | 本アプリの用途に不要。 |
| `geolocation` | 位置情報取得 | 本アプリの用途に不要（将来的な天気・地域トーク拡張時のみ検討）。 |
| `nfc` | NFC タグ読み書き | 本アプリの用途に不要。 |
| `torch` | フラッシュライト制御 | 本アプリの用途に不要。 |

---

## 4. プロジェクト固有機能の「自作 Tauri プラグイン (`tauri-plugin-*`)」化検討

公式プラグインへの置き換えだけでなく、プロジェクト内部のプラットフォーム境界モジュールを自作の Tauri v2 プラグインとして切り出す選択肢を検討した。

### 4.1 プラグイン化を推奨する領域: Android オーバーレイ・常駐連携

- **現状**:
  - `src-tauri/src/commands/android.rs` で `jni` と `ndk_context` を直接扱い、`MainActivity` の static メソッドを呼び出している。
  - `src-tauri/src/invoke/android_overlay_ipc.rs` で `OnceLock<tauri::AppHandle>` を保持する独自 IPC ブリッジを実装している。
- **自作プラグイン（例: `tauri-plugin-android-overlay`）化のメリット**:
  - Tauri v2 の正式な Mobile Plugin 仕様（Rust 側 `Plugin<R>` + Kotlin 側 `Plugin` クラス + `@Command` / `trigger`）に準拠できる。
  - 生の JNI シグネチャ記述や `find_main_activity_class` のようなボイラープレートを排除し、コンパイル時・型安全性を高められる。
  - Capabilities による権限管理とイベント通知のライフサイクルが Tauri 標準と一致する。

### 4.2 プラグイン化を推奨しない領域: SHIORI / SSTP / サーフェス合成

- **理由**: これらは「OS や WebView との汎用的なブリッジ機能」ではなく本アプリケーションのドメイン中核（コアエンジン）であり、`AppState` や `nanai-vfs` / `nanai-surface` と密に連携する必要がある。`android-system-and-crate-cleanup-plan.md` の方針通り、独立クレートまたは `src-tauri` 内のドメインモジュールとして維持するのが適切である。

---

## 5. 推奨される段階的アクションプラン

1. **フェーズ 1（即時・安全）**: 導入済みプラグインの配線整合（**実施済み**）
   - [x] `lib.rs` の `tauri_plugin_cli::init()` にデスクトップ限定 `#[cfg]` を付与する。
   - [x] `tauri-plugin-fs` を `lib.rs` で初期化・`capabilities/default.json` へ登録し、未利用の `tauri-plugin-os` を依存から削除する。
2. **フェーズ 2（短期）**: 保守コスト削減に直結する公式プラグイン移行（**実施済み**）
   - [x] `tauri-plugin-log` を導入し、`common/logging.rs` と `frontend_log.rs` を統合する。
   - [x] `tauri-plugin-deep-link` を導入し、`commands/web.rs` の URI 処理を統合する。
   - [x] `tauri-plugin-single-instance` を導入する（`--bootunlock` 無効時のみ登録し、`fmo.rs` の SSP 互換 Mutex は維持）。
3. **フェーズ 3（中期・Android 強化時）**: ネイティブ境界のプラグイン化（**クレート・Kotlin 実装済み / Android 実機ビルド未検証**）
   - [x] `commands/android.rs` を `crates/tauri-plugin-android-overlay`（`AndroidOverlayPlugin.kt` + `MainActivity` `OverlayHostBridge`）へ移行する。
   - [ ] `invoke/android_overlay_ipc.rs`（Service 側独立 WebView の双方向 JNI ブリッジ）は将来的にプラグイン内または専用サービス連携層へ統合するか検討する。
