# OS シェル統合・ライフサイクル・配布差異 (`system-integration-and-lifecycle`)

[目次へ戻る](./index.md)

トレイ・通知・JumpList・CLI 起動オプション・MCP 連携・アーカイブ展開・自動更新・データディレクトリ構造における Windows と Android の実装差異をディレクトリ単位で整理します。

---

## 1. ディレクトリ別実装対照表

| ディレクトリ / モジュール | Windows 実装 | Android 実装 | 差異区分 | 備考 |
| :--- | :--- | :--- | :--- | :--- |
| `src-tauri/src/tray/` (`setup.rs`, `updater.rs`) | タスクトレイ常駐アイコン・右クリックメニュー・ゴースト切替に伴うアイコン動的更新 (`updater.rs`) を実装 | `#[cfg(target_os = "android")]` では Tauri トレイ登録をスキップし、`NanaiForegroundService.kt` の常駐通知および `update_android_notification_tray_icon`（アプリ内メニューボタン連携）で代替 | 代替実装 | ゴースト固有トレイアイコン画像の再利用方針を Android 通知へ橋渡し |
| `src-tauri/src/jumplist.rs` | Windows タスクバーの JumpList（よく使うゴースト・アクション登録）を実装 | Windows 専用 (`#[cfg(target_os = "windows")]`) | Windows 専用 | Android はアプリショートカット (ShortcutManager) 等での将来検討余地あり |
| `src-tauri/src/setup/cli/` (`help.rs`, `runtime.rs`) | SSP 互換起動オプション（`--help`, `/?`, ゴースト指定起動等）および標準 CLI ヘルプを処理 | Windows 専用 (`#[cfg(target_os = "windows")]`)。Android は `MainActivity.kt` の `Intent` (`handleIncomingNarIntent`) で外部ファイル起動を受信 | 代替実装 / Windows 専用 | 起動エントリの仕様が CLI 引数 vs Android Intent で根本的に異なる |
| `src-tauri/src/setup/mcp.rs` / `crates/nam-mcp-bridge/src/main.rs` | デスクトップ向け MCP ブリッジおよび外部エージェント連携サーバーを起動 | `#[cfg(not(target_os = "android"))]` により Android では無効化 | Windows 専用 | モバイル端末でのローカル stdio/ソケット MCP ブリッジは非対象 |
| `src-tauri/src/commands/install/` (`mod.rs`, `archive/extraction.rs`) | `.nar` / `.zip` の Rust 内展開に加え、`#[cfg(target_os = "windows")]` で `expand.exe` による `.cab` アーカイブ展開に対応 | `.nar` / `.zip` のアプリ内展開に対応。`.cab` 展開は `Err("CAB archive extraction is only supported on Windows")` を返却 | 部分対応 | Android は `Intent` 経由の `.nar` インポート (`dispatchPendingNarImport`) を併用 |
| `src-tauri/src/commands/update/app_updater.rs` | Tauri Updater によるアプリ本体自動更新チェック・ダウンロード・適用（Scoop 管理時は `scoop update` 案内へ分岐） | `#[cfg(target_os = "android")]` でアプリ内アップデーター非対応エラーを返却 | Windows 専用 | Android アプリ本体の更新は配布元（APK / Google Play 等）に委譲 |
| `src-tauri/src/common/paths.rs` | ポータブル/Scoop 環境では `<exe_dir>/userData`、通常インストールでは `local_data_dir()/nanai-android-mascot`、追加データルート (`extra_data_roots`) やクロスドライブ移動に対応 | アプリ専用内部ストレージ（`/data/user/0/com.nanai_android_mascot.mascot/files` 等）を既定とし、`MainActivity.kt` の初回起動時にバンドルゴースト・バルーン資産を `filesDir` へ展開 | 代替実装 | Android では Scoped Storage 制約により任意外部ディレクトリ直アクセスに制限あり |
| `src-tauri/src/commands/config.rs` / `src-tauri/src/commands/shell/ghost.rs` | 自動起動 (`plugin-autostart`)・ローカルエクスプローラー起動・Windows パス正規化を含む全設定/シェル操作 | デスクトップ専用設定項目（自動起動・Windows パス操作等）は `#[cfg(not(target_os = "android"))]` で分岐または制限 | 部分対応 | 権限管理やバッテリー最適化除外など Android 固有設定が別途必要 |
| `src-tauri/src/bindings.rs` / `src-tauri/src/events.rs` / `src-tauri/src/lib.rs` | `specta` 型生成・デスクトップ用コマンド登録・全プラグイン初期化 | `#[cfg(target_os = "android")]` / `#[cfg(mobile)]` によりデスクトップ専用コマンド・プラグインを除外しつつ `tauri_plugin_android_overlay` を登録 | 代替実装 | Android ビルド時にデスクトップ専用クレート依存が混入しないよう `cfg` で分離 |

---

## 2. ライフサイクル上の重要な違い

1. **常駐モデルの違い**
   - Windows はタスクトレイ常駐＋通常プロセス生存で長時間バックグラウンド待機できます。
   - Android は OS のバックグラウンドキルおよび Doze モードの対象になるため、`NanaiForegroundService` による常駐通知と権限誘導が成立要件となります。
2. **初回アセット展開の違い**
   - Windows はインストールディレクトリ／ポータブルルートから直接またはシード関数 (`ensure_default_assets_seeded`) で資産を参照します。
   - Android は APK 内 `assets/` から `MainActivity.kt` の `extractBundledGhostIfNeeded()` / `extractBundledBalloonsIfNeeded()` で初回のみ内部ストレージへ展開します。
