# ウィンドウ・オーバーレイ・描画レイヤー差異 (`window-and-overlay`)

[目次へ戻る](./index.md)

Windows の「キャラ・バルーン・メニュー独立マルチウィンドウ」構造と、Android の「単一 Activity ＋ `NanaiForegroundService` 統合オーバーレイ」構造の違いをディレクトリ単位で整理します。

---

## 1. ディレクトリ別実装対照表

| ディレクトリ / モジュール | Windows 実装 | Android 実装 | 差異区分 | 備考 |
| :--- | :--- | :--- | :--- | :--- |
| `src-tauri/src/commands/window/click_through/` | `win32.rs` で `WS_EX_TRANSPARENT` 等 Win32 API によるピクセル単位クリックスルー制御 | `mod.rs` のデスクトップ専用分岐を外れ、`src-tauri/src/commands/android.rs` の `set_click_through` 経由で `NanaiForegroundService` の `FLAG_NOT_TOUCHABLE` を切替 | 代替実装 | Android はオーバーレイ WebView 単位・通知アクションからも切替可能 |
| `src-tauri/src/commands/window/character_window/visibility/` | `geometry.rs` / `handlers.rs` でキャラごとの独立 Tauri ウィンドウ生成・移動・スナップ・`work_area()` 基準リセット | 独立マルチウィンドウ生成は `#[cfg(not(target_os = "android"))]` 側。Android は単一画面＋オーバーレイスロット (`subcharSlots`) で管理 | 代替実装 | `SubActivity.kt` / `SplitInitializer.kt` 等の補助構成も存在 |
| `src-tauri/src/commands/window/balloon_window/` | `preload.rs`, `show/geometry.rs`, `show/handlers/` でキャラ追従の独立バルーンウィンドウを配置・Y 軸 `work_area()` クランプ | デスクトップ向け独立バルーン生成は無効化され、`NanaiForegroundService.kt` の `balloonSlots` またはインアプリ層で表示 | 代替実装 | `show/handlers/params.rs` / `hide.rs` に Android 分岐あり |
| `src-tauri/src/commands/window/menu_window.rs` / `menu_native.rs` | 独立メニューウィンドウ (`menu-iframe.html`) および OS ネイティブメニューを展開 | デスクトップ専用 (`#[cfg(not(target_os = "android"))]`)。Android はインアプリ UI またはオーバーレイ側 `menuSlot` / `submenuSlot` を使用 | 代替実装 | オーバーレイ時のメニュー高さ同期 (`lastMenuHeightByScope`) を Kotlin 側で管理 |
| `src-tauri/src/commands/window/inputbox_window.rs` / `loading_banner_window.rs` | 専用の独立サブウィンドウを生成して入力ボックス・ローディングバナーを表示 | 独立サブウィンドウは無効 (`#[cfg(not(target_os = "android"))]`)。インアプリモーダル / DOM オーバーレイへフォールバック | 代替実装 | 入力フォーカス・IME 制御は Android WebView 制約に依存 |
| `src-tauri/src/commands/window/alignment.rs` | Windows の `work_area()` 取得・他ウィンドウへの整列（おすわり・デスクトップ整列）を実装 | Win32 API (`#[cfg(target_os = "windows")]`) 依存のため非対応 | Windows 専用 | Android は単一画面内の画面端スナップ・ドッキング退避を代替採用 |
| `src-tauri/src/commands/window/taskbar_preview.rs` | Windows タスクバーの DWM プレビュー / サムネイル制御を実装 | 非対応 (`#[cfg(target_os = "windows")]`) | Windows 専用 | Android にタスクバープレビュー概念がないため対象外 |
| `src-tauri/src/commands/window/character_scale.rs` / `lifecycle.rs` | 各独立ウィンドウの物理サイズ・DPI (`scale_factor()`) 連動リサイズとライフサイクル管理 | Android は画面密度 (`displayMetrics.density`) と `resize_overlay_window` で統合オーバーレイサイズを制御 | 代替実装 | HiDPI 換算は Windows (`scale_factor()`) と Android (`density`) で別経路 |
| `src-tauri/src/commands/android.rs` / `src-tauri/src/invoke/android_overlay_ipc.rs` | デスクトップ側スタブ (`crates/tauri-plugin-android-overlay/src/desktop.rs` 経路) | `crates/tauri-plugin-android-overlay/src/mobile.rs` を経由し、Kotlin `AndroidOverlayPlugin` / `MainActivity.kt` / `NanaiForegroundService.kt` と双方向連携 | 代替実装 | `trim_memory_command` のみ Rust 側キャッシュクリアとして共通実行 |
| `src-tauri/gen/android/` (`MainActivity.kt`, `NanaiForegroundService.kt`) | 使用しない | 透過壁紙背景 (`FLAG_SHOW_WALLPAPER`)、初回バンドル展開、`TYPE_APPLICATION_OVERLAY`、通知チャネル、クリック透過切替、連続性同期 (`sync_android_display_continuity`) を実装 | 代替実装 | 実装済みだが端末・OS バージョン別（Android 13+ 通知権限・OEM 省電力）は実機検証が必要 |

---

## 2. 主要な挙動差異と注意点

1. **マルチウィンドウ vs 単一統合オーバーレイ**
   - Windows は `\0`（さくら）・`\1`（うにゅう）・バルーン・メニュー・入力ボックスを独立 OS ウィンドウとして配置できるため、他アプリのウィンドウとの前後関係やマルチモニター跨ぎ配置が自在です。
   - Android は OS 制約上マルチウィンドウ自由配置ができないため、インアプリ表示時は単一 WebView、背面常駐時は `NanaiForegroundService` が管理するオーバーレイ WebView 群（メイン + `subcharSlots` + `balloonSlots` + `menuSlot`）へ切り替えます。
2. **境界クランプ・スナップ・追随ポップアップ**
   - Windows の `AGENTS.md` 規定（バルーン Y 軸 `work_area()` クランプ、シェル自由配置、`Initial/Monitor/Character` 独立軸スナップ、`Ctrl` 無効化、`#coord-popup` 表示）はデスクトップ前提です。
   - Android はステータスバー・ナビゲーションバーの Safe Area（`getOverlayScreenBounds()`）基準でオーバーレイ初期配置・移動範囲を制御します。
3. **メモリ圧迫時のキャッシュ解放**
   - Android のみ `onTrimMemory` 相当の `trim_memory_command`（`nam_surface::GLOBAL_SURFACE_CACHE` および `nam_vfs::clear_vfs_cache()` 解放）を備えています。
