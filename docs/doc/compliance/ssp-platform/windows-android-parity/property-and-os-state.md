# プロパティシステム・OS 状態・環境変数差異 (`property-and-os-state`)

[目次へ戻る](./index.md)

SHIORI プロパティシステム（`system.*` 等）およびさくらスクリプト環境変数（`%...`）における Windows と Android の取得経路・戻り値差異をディレクトリ単位で整理します。

---

## 1. ディレクトリ別実装対照表

| ディレクトリ / モジュール | Windows 実装 | Android 実装 | 差異区分 | 備考 |
| :--- | :--- | :--- | :--- | :--- |
| `src-tauri/src/shiori/property/evaluator/rules/system_os.rs` | Win32 API / レジストリ等から OS バージョン、ビルド番号、OS/アプリテーマモード、DND（集中モード `get_system_dnd_mode`）、ロック状態、時刻・ロケール等を取得 | `getprop`（`ro.build.version.release`, `ro.build.version.sdk`, `ro.product.model`）で Android バージョン・端末名を取得。DND や一部 Win32 レジストリ依存項目は既定値フォールバック | 部分対応 | Windows のみ実装されているヘルパー群（`#[cfg(target_os = "windows")]`）が多数存在 |
| `src-tauri/src/shiori/property/evaluator/rules/system_hardware.rs` | Windows API 経由で物理メモリ・CPU・バッテリー・ディスプレイ等のハードウェア情報を取得 | Android / 非 Windows 分岐（`#[cfg(target_os = "android")]` 等）で `/proc` 系またはフォールバック値を返却 | 部分対応 | 権限・SELinux 制約により一部ハードウェア値は取得制限あり |
| `src-tauri/src/shiori/property/evaluator/rules/system_cpu.rs` / `system.rs` | Windows 固有 API（`#[cfg(target_os = "windows")]`）で CPU 使用率・稼働時間・システム状態を詳細評価 | 非 Windows フォールバックまたは限定値返却 | 部分対応 | 実時間メトリクスの精度にプラットフォーム差あり |
| `src-tauri/src/shiori/property/evaluator/rules/baseware.rs` / `ghost_scope.rs` | ベースウェア情報・ゴースト/スコープ座標・サーフェス状態・バルーン状態を評価 | 共通ロジックで評価するが、複数モニター・マルチウィンドウ座標系に依存する項目は単一画面基準となる | 共通実装 / 部分対応 | モニター数 (`monitor.count` 等) は Android で実質 1 画面前提 |
| `crates/nam-wasm/src/sakura/sakura_script/env.rs` | さくらスクリプト環境変数展開のコア処理（OS 名・環境情報分岐を含む） | `#[cfg(target_os = "android")]` 分岐を含み、基本展開ロジックは共通 | 共通実装 | WASM コア側で展開仕様を一元化 |
| `ui/ts/ghost/command-handler/env.ts` / `ui/ts/ghost/command-handler/system/desktop.ts` | デスクトップ操作コマンド（ごみ箱操作、画面解像度、ファイルオープン、外部ブラウザ等）を Tauri コマンド経由で実行 | Android では OS 制約に該当するデスクトップ操作を無害化またはモバイル向け代替経路（外部 URL オープン等）へフォールバック | 部分対応 / Windows 専用 | Win32 デスクトップ固有操作（ごみ箱・タスクバー・ローカルアプリ起動）は Android 非対応 |

---

## 2. 代表的な挙動差異まとめ

| 項目カテゴリ | Windows の返却値・挙動 | Android の返却値・挙動 | 影響 |
| :--- | :--- | :--- | :--- |
| **OS 識別 (`system.os.*`)** | `Windows` + 実ビルドバージョン | `Android` + `ro.build.version.release` / `ro.product.model` | 正常なプラットフォーム識別差分 |
| **集中モード (`get_system_dnd_mode`)** | Windows フォーカスアシスト / 通知設定から取得 | 未取得（フォールバック値） | DND 連動の自粛トーク等は Android で未連動 |
| **テーマモード (`evaluate_theme_mode`)** | Windows レジストリ (`AppsUseLightTheme` / `SystemUsesLightTheme`) を直接参照 | OS テーマ取得が限定的（既定値フォールバック） | ゴースト側のダーク/ライト自動切替に差異 |
| **OS 状態イベント (`OnDisplayChange`, `OnBatteryLow`, `OnNetworkAdapterChange` 等)** | デスクトップイベント・ポーリング経路が中心 | Android 側の BroadcastReceiver / 電源・ネットワーク通知連携は未整備項目が多い | モバイル固有のバッテリー・画面回転連動は今後の強化対象 |
