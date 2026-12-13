# Android 全キャラ単一ウインドウ統合表示

Android オーバーレイで、メイン (scope 0) とサブキャラを 1 つのオーバーレイウインドウにまとめて表示する opt-in モード。

## 設定

- 設定キー: `androidOverlayUnified`（既定 `false`、localStorage に永続化）
- 設定モーダルのチェックボックスで切り替える。
- 保存時に `nam:android:overlay-unified-request` が発火し、`OverlayManager.setUnified` が反映され `nam:android:overlay-unified-changed` が通知される。

## レイアウト

- 実装: `ui/ts/ui/touch/bridge/unified-layout.ts` の `computeUnifiedLayout`
- 可視キャラを左から右へ横並び、下端揃え、間隔 8px。各キャラのサーフェスサイズ × スケールを使用する。
- 合計サイズを Tauri コマンド `resize_overlay_window(width, height)` に渡す。
- 無効時は従来どおり 1 キャラ 1 ウインドウで、挙動は変わらない。

## 関連仕様

- [android-window-architecture.md](../proposals/sensitive/android-window-architecture.md) - Android ウインドウアーキテクチャおよびオーバーレイ提供計画（個別／統合モードの位置づけ、ネイティブオーバーレイ構成、ワークエリア基準、メニュー維持方針）
- [インアプリ・オーバーレイ連続性仕様.md](./platform/android-overlay-and-service-spec/インアプリ・オーバーレイ連続性仕様.md) - インアプリ表示⇔オーバーレイ表示の連続性仕様（`#319`）

## インアプリ表示⇔オーバーレイ表示の連続性（#319）

- インアプリ表示とオーバーレイ表示を切り替える際、最小状態スナップショット（`mode`, `char_positions_ratio`, `surface_ids`, `dressup_state`, `active_balloon_text`, `balloon_visible`, `tray_icon_uri`, `in_app_menu_button_source`）を IPC 経由で引き継ぐ。
- 画面サイズ・向き変化に耐えるため座標はワークエリア比率（`0.0`〜`1.0`）で保持し、モード切替時に不必要な SHIORI `OnBoot` 再発火を起こさずに直前の表示状態を復元する。

## 未実装・注意

- `resize_overlay_window` および `#319` 連続性スナップショットのネイティブ側反映は、Android 実機での動作確認が未実施（実機検証待ち）。
