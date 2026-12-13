# QA 実行ガイド (QA Execution Guide)

本ドキュメントは、`nanai-android-mascot` における自動検証・デスクトップ実アプリ確認・Android 実機確認を迷わず最小手順で実施するための QA ガイドです。

---

## 1. まず実行するコマンド（目的別）

| 目的 | コマンド | 検証対象 |
| :--- | :--- | :--- |
| 変更箇所だけの高速チェック | `npm run qa:quick` | Git の変更ファイルに応じた Biome / TypeScript / Vitest / Rust / 仕様リンク検証 |
| 標準の全体自動 QA | `npm run qa` | Biome / `typecheck` / `test`（WASM + Vitest） / `test:rust` / `verify:spec` / `lint:rust` |
| 起動中アプリへのライブスモーク QA | `npm run qa:live` | ローカル MCP サーバー経由でゴースト状態・ウィンドウ座標・バルーン境界を自動検証 |
| Android 実機 / エミュレータ状態確認 | `npm run qa:android` | `adb` 接続端末・インストール状態・オーバーレイ権限・ビルド環境変数を一括確認 |

> - CI やコミット前の軽量ゲートとしては [pre-commit.mjs](../../../../scripts/pre-commit.mjs)（`npm run precommit`）も利用できます。
> - Rust リンター未導入環境で一時的にスキップしたい場合は `node scripts/qa.mjs --skip-lint` を使用してください。

---

## 2. デスクトップ実アプリ QA（`npm run qa:live`）

アプリ（`npm run tauri dev` 等）を起動した状態で実行すると、ローカル MCP サーバー（`mcp.port`）へ接続して以下を自動確認します。

- ロード中ゴースト名および SHIORI エンジンの起動状態（`get_ghost_status`）
- 全ウィンドウの座標・サイズ・`scaleFactor`・モニター `work_area`（`get_window_diagnostics`）
- 可視バルーンウィンドウが `work_area` の縦方向（Y軸）境界内に収まっているかの不変条件チェック

### よく使うオプション

| コマンド | 動作 |
| :--- | :--- |
| `node scripts/qa-live.mjs --smoke-speak` | テスト用の短いさくらスクリプト発話を再生 |
| `node scripts/qa-live.mjs --event OnAITalk` | `OnAITalk` を送信し、SHIORI 応答と発話再生を確認 |
| `node scripts/qa-live.mjs --reset` | キャラ・バルーン位置をリセットし、リセット後の境界を再検証 |
| `node scripts/qa-live.mjs --optional` | アプリ未起動時は失敗にせずスキップ終了 |

---

## 3. Android 実機 / エミュレータ QA（`npm run qa:android`）

| 用途 | コマンド | 内容 |
| :--- | :--- | :--- |
| 端末・権限・環境チェック | `npm run qa:android` | `adb devices`・インストール済パッケージ・`SYSTEM_ALERT_WINDOW` 状態を確認 |
| オーバーレイ権限の即時付与 | `node scripts/qa-android.mjs --grant-overlay` | `adb shell appops` でオーバーレイ権限を許可 |
| 関連ログのみ抽出表示 | `node scripts/qa-android.mjs --logs --clear` | `RustStdoutStderr` / `Tauri` / `AndroidRuntime:E` に絞って `logcat` を表示 |
| Android ビルド | `node scripts/qa-android.mjs --build` | `sccache` 回避込みで `npm run android:build` を実行 |

---

## 4. 人間の目視確認チェックリスト（変更領域別）

自動 QA（`npm run qa` / `npm run qa:live`）で検証できない「見た目・操作感・実機挙動」のみを確認します。

### 4.1 ウィンドウ・バルーン・スナップ変更時

1. キャラウィンドウのドラッグ中に `#coord-popup` が追従表示され、スナップしていない軸は省略されること。
2. `Ctrl` キー押下中はスナップが一時無効化され、タスクバー領域を含む任意位置へ移動できること。
3. バルーンのドラッグ・リサイズ後に縦方向（Y）がワークスペース外へはみ出さないこと（`npm run qa:live` でも自動確認可）。
4. `Ctrl+Shift+F10`（バルーン位置リセット）および `Ctrl+Shift+F12`（シェル位置リセット）が期待通り動作すること。

### 4.2 ゴースト・SHIORI・サーフィス変更時

1. 基準ゴースト（`assets/ghost/mock_nanai`）の切り替え・リロードで画像やバルーンが表示されること。
2. キャラクターへのマウス操作・クリック・選択肢クリックで意図した SHIORI イベントが発火し、応答が表示されること。

### 4.3 Android オーバーレイ変更時

1. `npm run qa:android` で `SYSTEM_ALERT_WINDOW` が許可状態であること。
2. アプリからオーバーレイ表示へ切り替えた際、他アプリ上でキャラクター表示・ドラッグ・タップ反応が継続すること。
3. Kotlin / Java 側ハンドラが未実装のコマンドがある場合は、スタブ状態と実機検証済み範囲を切り分けて記録すること。
