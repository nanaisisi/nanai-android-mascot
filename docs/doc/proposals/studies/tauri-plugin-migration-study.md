# Tauri v2 全プラグイン移行・活用検討書

- **ステータス**: フェーズ 1〜4 実装済み（Android 実機検証は未実施）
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

## 2. 現在のプラグイン構成（フェーズ 1〜4 実装後の状態）

| プラグイン名                     | 種別    | 対象環境                | 初期化 / Capabilities                                           | 現状・残課題                                                                                                                                                                           |
| :------------------------------- | :------ | :---------------------- | :-------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tauri-plugin-opener`            | 公式    | Desktop / Mobile        | `lib.rs` / `opener:default`                                     | `open_ghost_directory`・`open_path`・`openExternalUrl`・`openLocalPath` で利用中。CLI プリ GUI ヘルプ起動（`setup/cli/help.rs`）は Tauri 起動前のため `std::process::Command` を維持。 |
| `tauri-plugin-dialog`            | 公式    | Desktop / Mobile        | `lib.rs` / `dialog:default`                                     | インストール・ゴースト選択・設定モーダル・`confirmAppDialog`・`showAppMessageDialog`・`saveTextFileWithDialog` で利用中。                                                              |
| `tauri-plugin-updater`           | 公式    | Desktop                 | `lib.rs` / `updater:default` (`desktop.json`)                   | `commands/update/app_updater.rs` で利用中（Android ビルド衝突回避のため `desktop.json` へ分離済み）。                                                                                  |
| `tauri-plugin-cli`               | 公式    | Desktop                 | `lib.rs` (`not(mobile)`) / `cli:default` (`desktop.json`)       | `tauri.conf.json` に `"cli": {}` を追加済み。実際の引数解析は `setup/cli/` (`clap`) が担当しており、将来的な役割整理の余地あり。                                                       |
| `tauri-plugin-fs`                | 公式    | Desktop / Mobile        | `lib.rs` / `fs:default`                                         | `ui/ts/core/host-bridge.ts` の `readFile` および `saveTextFileWithDialog`（`writeTextFile`）で利用中。Shift_JIS・大文字小文字非区別解決は Rust `nanai-vfs` を維持。                    |
| `tauri-plugin-persisted-scope`   | 公式    | Desktop / Mobile        | `lib.rs`                                                        | `dialog` で選択した外部フォルダ等への `fs` アクセススコープを再起動後も自動永続化。                                                                                                    |
| `tauri-plugin-log`               | 公式    | Desktop / Mobile        | `lib.rs` / `log:default`                                        | `common/logging.rs`・`frontend_log.rs` および `@tauri-apps/plugin-log`（`attachConsole`）を統合済み。                                                                                  |
| `tauri-plugin-deep-link`         | 公式    | Desktop / Mobile        | `lib.rs` / `deep-link:default`                                  | `tauri.conf.json` に `ukagaka` / `ghost` / `sstp` を登録し、`setup/mod.rs` から `process_ukagaka_uri` へ接続済み。                                                                     |
| `tauri-plugin-single-instance`   | 公式    | Desktop                 | `lib.rs` (`not(mobile)` / `--bootunlock` 無効時)                | 2つ目のインスタンス引数から URI を転送済み。`shiori/fmo.rs` の SSP 互換 Mutex は維持。                                                                                                 |
| `tauri-plugin-os`                | 公式    | Desktop / Mobile        | `lib.rs` / `os:default`                                         | `system_os.rs`（`system.os.*` プロパティ）および `tauri-helper.ts` の `getOsInfo()` / `env.ts` で利用中。                                                                              |
| `tauri-plugin-clipboard-manager` | 公式    | Desktop / Mobile        | `lib.rs` / `clipboard-manager:allow-write-text`                 | `copyTextToClipboard` 経由でスクリプトログコピー・バルーンテキストコピーに利用中。                                                                                                     |
| `tauri-plugin-notification`      | 公式    | Desktop / Mobile        | `lib.rs` / `notification:default`                               | `sendAppNotification` 経由でトレイバルーン通知・サイレント更新検知通知に利用中。                                                                                                       |
| `tauri-plugin-autostart`         | Desktop | Desktop                 | `lib.rs` (`not(mobile)`) / `autostart:default` (`desktop.json`) | 設定モーダルおよび `desktop-features.html` の自動起動トグルと同期済み。                                                                                                                |
| `tauri-plugin-store`             | 公式    | Desktop / Mobile        | `lib.rs` / `store:default`                                      | `recent_files`（`recent-files.json`）および `shellBalloonHistory`（`ui-cache.json`）の永続化に部分利用中。                                                                             |
| `tauri-plugin-process`           | 公式    | Desktop / Mobile        | `lib.rs` / `process:default`                                    | `restartApplication()`（`relaunch()` 優先、`restart_app` フォールバック）を更新・データフォルダ変更時の再起動に利用中。                                                                |
| `tauri-plugin-websocket`         | 公式    | Desktop / Mobile        | `lib.rs` / `websocket:default`                                  | `\![execute,websocket,URL,...]` コマンドと `OnExecuteWebSocket*` SHIORI イベント通知に利用中。                                                                                         |
| `tauri-plugin-android-overlay`   | 自作    | Mobile / Desktop (Stub) | `lib.rs` / `crates/tauri-plugin-android-overlay`                | `commands/android.rs` と `android_overlay_ipc.rs` の生 JNI 呼び出しを `AndroidOverlayPlugin` + `OverlayHostBridge` へ集約。Android 実機動作検証は次段階。                              |

※ `tauri-plugin-haptics` はマスコット操作での振動が不要と判断したため依存・実装から撤去済み。

---

## 3. Tauri v2 公式プラグイン全 31 種 移行・採用可否一覧

### 3.1 移行・活用済みおよび高優先度プラグイン

| プラグイン        | 対象プラットフォーム | 現状                 | 移行・活用方針                                                                                                                 | 技術的制約・注意点                                                                |
| :---------------- | :------------------- | :------------------- | :----------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------- |
| `log`             | Desktop / Mobile     | **移行済み**         | `common/logging.rs` と `frontend_log.rs` を統一。                                                                              | CLI の `--quiet` / `--log-level=` を `current_log_level_filter()` で反映。        |
| `deep-link`       | Desktop / Mobile     | **移行済み**         | `setup/mod.rs` の `get_current()` / `on_open_url()` で受信。                                                                   | OS 側のスキーム登録失敗時も起動継続するよう `let _ = register_all()` としている。 |
| `single-instance` | Desktop              | **移行済み**         | `--bootunlock` 無効時のみ有効化し、起動引数 URI を転送。                                                                       | SSP 互換 Mutex（`fmo.rs`）は他ベースウェアとの相互検出用に維持。                  |
| `fs`              | Desktop / Mobile     | **導入・活用済み**   | `host-bridge.ts` の `readFile` および `saveTextFileWithDialog`（ログエクスポートの `writeTextFile`）で利用。                   | 外部任意パスを読む場合は `persisted-scope` と併用。                               |
| `cli`             | Desktop              | **配線整理済み**     | `clap` との二重管理を将来的に統一するか判断。                                                                                  | `--offline-dump` 等のプリ GUI 終了処理には `clap` 維持が必須。                    |
| `opener`          | Desktop / Mobile     | **導入・共通化済み** | GUI 起動後の URL（`openExternalUrl` 経由で `\![open,browser]` / `help` / `\q` ジャンプ対応）・フォルダオープンで利用中。       | プリ GUI の `--help-url` は `std::process::Command` 維持。                        |
| `dialog`          | Desktop / Mobile     | **導入・共通化済み** | ファイル選択に加え、`confirmAppDialog` / `showAppMessageDialog` を経由してバルーン切替・設定初期化等の確認ダイアログへ利用中。 | Android でのパス URI 解決は引き続き検証が必要。                                   |
| `updater`         | Desktop              | **導入済み**         | GitHub Releases 連携のアプリ自己更新で利用中。                                                                                 | Microsoft Store 版や Scoop 版の無効化フラグ対応は別途検討。                       |
| `os`              | Desktop / Mobile     | **導入済み**         | `getOsInfo()` 経由で OS 種別・バージョン・アーキテクチャ・ロケールを取得し、`tauri-helper.ts` の判定補助に利用。               | 非 Tauri 環境では `navigator` / `process` へフォールバック。                      |

### 3.2 第 2 陣候補: 用途・機能要件次第で採用可能なプラグイン（中〜低優先度）

| プラグイン          | 対象プラットフォーム | 現状・代替手段                                  | 移行・採用方針                                                                                                | 技術的制約・注意点                                                                                                  |
| :------------------ | :------------------- | :---------------------------------------------- | :------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------ |
| `clipboard-manager` | Desktop / Mobile     | 共通ヘルパー化済み (`copyTextToClipboard`)      | **導入済み**: スクリプトログコピー等から優先利用し、非 Tauri 環境のみ Web API へフォールバック。              | Capabilities (`clipboard-manager:allow-write-text`) 設定済み。                                                      |
| `process`           | Desktop / Mobile     | `restartApplication()` 実装済み                 | **部分導入済み**: `relaunch()` 優先、`restart_app` フォールバックを更新・データフォルダ変更時の再起動に利用。 | `shutdown_application`（`shiori-host32.exe` 終了やオーバーレイ停止）が必要な終了処理は Rust `lifecycle.rs` を維持。 |
| `autostart`         | Desktop              | 設定モーダル & `desktop-features.html` 接続済み | **導入済み**: `enable()` / `disable()` / `isEnabled()` を UI トグルと双方向同期。                             | 起動時オプション（最小化起動や前回ゴースト復元）との連携設計は必要に応じて拡張。                                    |
| `notification`      | Desktop / Mobile     | `sendAppNotification` 共通ヘルパー導入済み      | **導入済み**: `\![set,trayballoon,...]` およびサイレント更新検知時の OS 通知に利用。                          | Android 常駐サービスの継続通知チャネルは Kotlin 側が必須。                                                          |
| `global-shortcut`   | Desktop              | WebView 内 `keydown` (`Ctrl+Shift+F10` / `F12`) | **仕様連動候補**: 設定画面の「ホットキーを登録する（`register-hotkeys`）」を本実装する際に導入候補。          | `Ctrl+Shift+F10` / `F12` は `AGENTS.md` のフォーカス時限定仕様を維持し、グローバル登録と競合させない。              |
| `persisted-scope`   | Desktop / Mobile     | **導入済み** (`lib.rs` 登録)                    | **導入済み**: `dialog` で選んだ外部フォルダへの `fs` アクセス権を再起動後も自動永続化。                       | `fs` スコープ拡張時の権限維持に有効。                                                                               |
| `shell`             | Desktop              | `std::process::Command`（`shiori-host` 等）     | **限定的**: JS 側から外部ツール・サイドカーを起動したい場合のみ。                                             | `shiori-host` 制御や `taskkill` は Rust 側維持が安全（URL/ファイル起動は `opener` を使用）。                        |

### 3.3 「本当にやれないのか？」— 移行に強い制約・トレードオフがあるプラグイン

| プラグイン     | 技術的にできること（部分的移行案）                                                                                                              | 本プロジェクトでの課題・見送り理由                                                                                                                                                                                                                                                                                    |
| :------------- | :---------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `window-state` | `with_denylist` で `balloon_window_*` やメニュー等を除外し、キャラウィンドウ座標の保存・復元のみを委譲する。                                    | 1) バルーンはキャラ相対オフセットと `work_area()` 縦クランプが必須。 2) キャラウィンドウも初期位置・スナップ・HiDPI スケール・マルチキャラ管理と連動しており、復元後の再補正が二重化する。 3) `UserDataRoot` 別ドライブ移行対象に含めにくい。                                                                         |
| `positioner`   | システムトレイ右クリック時のメニュー表示位置計算（`TrayCenter` 等）に部分利用できる。                                                           | キャラ・バルーン配置は `work_area()` 基準・他キャラへのスナップ・キャラ相対配置が要件であり、プリセット位置だけでは仕様を満たせない。                                                                                                                                                                                 |
| `store`        | **部分導入済み**: `recent_files`（`recent-files.json`）および `shellBalloonHistory`（`ui-cache.json`）を `tauri-plugin-store` へ永続化済み。    | メイン設定は人間が編集可能な TOML（`config.initial.toml` / `config.local.toml`）であり、`set_user_data_root` によるファイル単位移行の対象でもある。設定本体を `store` へ移すと互換性・可搬性を損なう。                                                                                                                |
| `http`         | フロントエンドから CORS 回避で外部 URL を取得し、`\![execute,http-get/rss-get/ical-get,...]` の基本取得に利用できる。                           | ネットワーク更新（`updates2.dau` の Shift_JIS パースや `.nar` 展開）は Rust `reqwest` で完結済み。UKADOC の `\![execute,http-*]`（`--param-charset` / `--file` / `--insecure` / `--streaming=sse` / `OnExecuteHTTPProgress`）をフル実装する場合も、Rust `reqwest` コマンドまたは `tauri-plugin-http` との併用が必要。 |
| `upload`       | `\![execute,http-post,...]` / `upload` のファイル送信に部分利用できる。                                                                         | UKADOC 仕様では `--param-charset`（Shift_JIS/EUC-JP）・`--param-input-file`・`--content-type` 切替・`OnExecuteHTTPProgress` が要求されるため、`tauri-plugin-upload` 単独より Rust 側 `reqwest` で統一実装する方が仕様適合性が高い。                                                                                   |
| `websocket`    | **導入済み**: `\![execute,websocket,URL,...]`（`--header` / `--m_websocketProtocol` / `--async=ID`）から `OnExecuteWebSocket*` イベントを配信。 | SSTP 連携等はローカル TCP/HTTP や Rust 側で処理する構造だが、ゴースト向けの `\![execute,websocket]` 仕様要件にはプラグインが適合。                                                                                                                                                                                    |
| `sql`          | 将来的に大量のゴースト履歴・検索インデックス・スケジュールを RDB 管理したい場合に利用できる。                                                   | 現状はファイル・TOML・JSON ベースで十分軽量に動作しており、SQLite 導入は過剰。                                                                                                                                                                                                                                        |
| `stronghold`   | API キーや秘匿トークンを暗号化保存したい場合に利用できる。                                                                                      | 現状シークレット管理要件がない。将来 AI/LLM API キーを扱うフェーズで再検討余地あり。                                                                                                                                                                                                                                  |
| `localhost`    | 本番ビルドでもローカル HTTP サーバー経由でアセットを配信したい場合に使える。                                                                    | Tauri 標準のカスタムプロトコルや Rust コマンドで完結しており、ローカルポート開放リスクを負う必要がない。                                                                                                                                                                                                              |

### 3.4 モバイル専用・ハードウェア系プラグイン

| プラグイン        | 機能概要                                            | 現状の評価                                                                                                                                                                        |
| :---------------- | :-------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `haptics`         | バイブレーション・触覚フィードバック（Android/iOS） | **採用見送り（削除済み）**: マスコット操作での振動は不要と判断し、依存および実装から撤去済み。                                                                                    |
| `biometric`       | 生体認証（FaceID / 指紋）                           | 本アプリの用途に不要。                                                                                                                                                            |
| `barcode-scanner` | カメラによる QR / バーコード読み取り                | 本アプリの用途に不要。                                                                                                                                                            |
| `geolocation`     | 位置情報取得                                        | 設定画面の「センサー/位置情報利用（`location-opt`）」に対応する受け皿。現状 UKADOC 側の必須イベントは無く、将来の地域・天気トーク拡張時に `location-opt` 設定と連動して導入検討。 |
| `nfc`             | NFC タグ読み書き                                    | 本アプリの用途に不要。                                                                                                                                                            |
| `torch`           | フラッシュライト制御                                | 本アプリの用途に不要。                                                                                                                                                            |

---

## 4. 第 2 陣プラグインの導入設計・検討詳細

フェーズ 1〜3 で基盤となるプラグイン（`log`, `deep-link`, `single-instance`, `android-overlay`）を整備した次のステップとして、実装コストが低く UX 改善に直結する候補の設計方針を整理する。

### 4.1 `tauri-plugin-clipboard-manager`（優先度: 高・低リスク）

- **対象箇所**: スクリプトログモーダルのコピーボタン（`script-log-copy-btn`）や、バルーン/トーク内容のクリップボード出力。
- **導入方針**:
  - `Cargo.toml` / `package.json` に `clipboard-manager` を追加し、`capabilities/default.json` に `clipboard-manager:allow-write-text` を付与。
  - ブラウザの `navigator.clipboard.writeText()` は非セキュアコンテキストや WebView フォーカス状態により拒否されることがあるため、Tauri 環境ではプラグイン経由を優先し、非 Tauri 環境のみブラウザ API へフォールバックする。

### 4.2 `tauri-plugin-autostart` + `tauri-plugin-notification`（優先度: 中・機能拡張向け）

- **対象箇所**: 設定モーダル（「OS 起動時に自動起動」トグル）およびバックグラウンド更新通知（`app_updater.rs`）。
- **導入方針**:
  - `autostart` はデスクトップ限定 (`#[cfg(desktop)]`) として `desktop.json` に権限を分離し、Android ビルドと干渉しないようにする。
  - `notification` は更新検知時のデスクトップトースト通知等に活用する。Android 常駐サービスの Foreground Notification 自体は OS 仕様上 `NanaiForegroundService.kt` 側で維持する。

### 4.3 `tauri-plugin-store` の部分導入境界（導入済み）

- **分離対象**: `commands/file/general.rs` の `recent_files`（`recent-files.json`）および `ghost.ts` の `shellBalloonHistory`（`ui-cache.json`）を `tauri-plugin-store` で永続化済み。
- **維持対象**: `config.initial.toml` / `config.local.toml`（設定本体・`last_ghost`・`UserDataRoot` 移行対象）は人間による編集とポータブル移行の互換性維持のため TOML のまま維持する。

---

## 5. プロジェクト固有機能の「自作 Tauri プラグイン (`tauri-plugin-*`)」化検討

### 5.1 実装済み・今後の拡張: `tauri-plugin-android-overlay`

- **フェーズ 3 前半で実施した内容**:
  - `crates/tauri-plugin-android-overlay` をワークスペースクレートとして新設。
  - `commands/android.rs` にあった `jni` / `ndk_context` 直接呼び出しを撤去し、`AndroidOverlayExt` 経由で Kotlin `AndroidOverlayPlugin`（`@TauriPlugin` / `@Command`）+ `MainActivity` `OverlayHostBridge` へ移行。
- **フェーズ 3 後半で実施した内容（Service 側独立 WebView `invoke/android_overlay_ipc.rs` の整理）**:
  - `tauri-plugin-android-overlay`（`OverlayHostBridge` / `AndroidOverlayExt`）へ Service 側操作（メニュー／サブメニュー／バルーン／サブキャラ／オーバーレイ非表示・終了）と `dispatch_overlay_event` を集約し、`android_overlay_ipc.rs` に残っていた Rust → Kotlin 間の生 JNI 呼び出し（`call_service_*` 群・`emit_overlay_event` の直呼び）を撤去した。
  - Service 内 WebView からの非同期コールバック入口（`nativeOverlayInvoke` / `nativeOverlayLoadAsset` / `resolveOverlayIpc`）のみ最小限の JNI 入口として残置している。

### 5.2 プラグイン化を推奨しない領域: SHIORI / SSTP / サーフェス合成

- **理由**: これらは「OS や WebView との汎用的なブリッジ機能」ではなく本アプリケーションのドメイン中核（コアエンジン）であり、`AppState` や `nanai-vfs` / `nanai-surface` と密に連携する必要がある。`android-system-and-crate-cleanup-plan.md` の方針通り、独立クレートまたは `src-tauri` 内のドメインモジュールとして維持するのが適切である。

---

## 6. 推奨される段階的アクションプラン

1. **フェーズ 1（即時・安全）**: 導入済みプラグインの配線整合（**実施済み**）
   - [x] `lib.rs` の `tauri_plugin_cli::init()` にデスクトップ限定 `#[cfg]` を付与し、`tauri.conf.json` に `"cli": {}` を設定する。
   - [x] `tauri-plugin-fs` を `lib.rs` で初期化・`capabilities/default.json` へ登録し、未利用の `tauri-plugin-os` を依存から削除する。
   - [x] `updater:default` を `capabilities/desktop.json` へ分離し、Android ビルド時の capability エラーを解消する。
2. **フェーズ 2（短期）**: 保守コスト削減に直結する公式プラグイン移行（**実施済み**）
   - [x] `tauri-plugin-log` を導入し、`common/logging.rs` と `frontend_log.rs` を統合する。
   - [x] `tauri-plugin-deep-link` を導入し、`commands/web.rs` の URI 処理を統合する。
   - [x] `tauri-plugin-single-instance` を導入する（`--bootunlock` 無効時のみ登録し、`fmo.rs` の SSP 互換 Mutex は維持）。
3. **フェーズ 3（中期・Android 強化時）**: ネイティブ境界のプラグイン化（**実装済み / 実機未検証**）
   - [x] `commands/android.rs` を `crates/tauri-plugin-android-overlay`（`AndroidOverlayPlugin.kt` + `MainActivity` `OverlayHostBridge`）へ移行する。
   - [x] `invoke/android_overlay_ipc.rs` の Service 側操作・イベント配信を `tauri-plugin-android-overlay` 側ブリッジへ統合する。
   - [ ] Android 実機 / エミュレータで `tauri-plugin-android-overlay` の全コマンド動作を検証する。
4. **フェーズ 4（第 2 陣・機能拡張時）**: UX 向上プラグインの段階導入（**実装済み**）
   - [x] `tauri-plugin-clipboard-manager` を導入し、スクリプトログコピー等を `copyTextToClipboard` へ統一する。
   - [x] `tauri-plugin-autostart` / `tauri-plugin-notification` のプラグイン基盤・Capabilities と UI/コマンド接続（自動起動設定、トレイバルーン・更新通知）を実装する（`haptics` は不要と判断し削除済み）。
   - [x] `npm run generate:licenses` を実行し、新規追加プラグインのサードパーティライセンス表示を最新化する。
