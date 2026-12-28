# SSP 互換仕様に対する NAM 実装マッピング・設計方針

本ドキュメントは、[docs/doc/ssp-spec/](../../ssp-spec/index.md) に定義された SSP 外部仕様・暗黙仕様に対する Nanai Android Mascot (`nam`) 側の実装方針、CSS 変数マッピング、Android / Tauri 固有の適応ルール、および実装ファイル対応をまとめる。

---

## 1. 実装方針・NAM 固有の管轄

### 1.1 エクスプローラ UI デザインとデータ構造

- **デザイン管轄**: エクスプローラウィンドウ（および各種モーダル、メニュー）の外観デザイン、テーブルレイアウト、配色スキーム（ダークテーマ・アクセントカラー等）は `nam` 側の管轄とする。
- **データ構造・設定キー**:
  - ゴースト情報: `GhostInfo`（`name`, `craftman`, `path`, `install_date`, `update_date`, `update_result`, `sakura_name`, `kero_name`）
  - お気に入り保存キー: `explorer_favorites`（パス単位、未設定時は名前単位）
  - 「♥のみ」フィルタ状態: `explorer_favorites_only`
  - 前回起動リスト: `last_ghosts` / `last_ghost`（起動時選択モード `startupSelectMode` で初期選択）

### 1.2 外部アプリ連携 (`external` / `OnApplicationBoot`) の扱い

- **背景**: Windows 向けの外部プロセス監視・外部アプリ起動機能は、Android や Tauri サンドボックス環境では実プロセスが存在しないか OS 制約により動作しない。
- **方針**:
  1. 常駐プロセス監視・外部アプリ起動は行わない（無効化）。
  2. ゴースト側が `OnApplicationBoot` や `checkApplicationExist` を参照した場合にエラー落ちしないよう、空値または安全なブール値（`false`）を返す互換ダミー応答のみ維持する。

### 1.3 非 Windows 環境でのベースウェア識別 Mutex 代替

- Windows 環境では `CreateMutexA` で `"ssp"` / `"sakura"`（および NAM 独自識別子 `"NanaiFMO"`）を保持する。
- Android 等の非 Windows 環境では、インメモリ Mutex レジストリ（`FALLBACK_MUTEXES`）へ登録し、IPC `check_base_ware_mutex` に対して `ssp: true`, `sakura: true` を返答する。

### 1.4 バルーン・メニューの CSS カスタムプロパティマッピング

| 対象 | `descript.txt` プロパティ等 | `nam` CSS 変数 / 適用方針 |
| :--- | :--- | :--- |
| バルーン文字高さ | `font.height`（既定 `12px`） | `--balloon-font-size` |
| 数値表示フォント | `number.font.height`（既定 `10px`） | `--balloon-number-font-size` |
| SSTP メッセージフォント | `sstpmessage.font.height`（既定 `7px`） | `--balloon-sstp-font-size` |
| スクロール矢印 | `arrow.filename`（`prefix0` / `prefix1`） | `--balloon-arrow0-image`, `--balloon-arrow1-image`, `--balloon-arrow0-x/y`, `--balloon-arrow1-x/y` |
| オーナードローメニュー画像 | `menu.background.bitmap.filename` / `menu.foreground.bitmap.filename` / `menu.sidebar.bitmap.filename` | `--menu-bg-image`, `--menu-fg-image`, `--menu-sidebar-image` |
| オーナードローメニュー配色 | `menu.background.color` / `menu.foreground.color` / `menu.*.font.color.*` | `--balloon-bg`, `--balloon-highlight-bg`, `--balloon-text-color` 等 |
| 選択肢ボタン・インライン画像 | `.balloon-choice-btn` / `\_b[...]` | `display: inline-block; vertical-align: middle; line-height: 1.2;`（インライン画像は `max-height: 1.2em;`） |

### 1.5 デスクトップ・モバイルでのドラッグ追随とスナップ実装方針

- ドラッグ中の `#coord-popup` 更新およびバルーン追従（`sync_character_balloon`）は、固定周期 `setInterval` を使わず **`requestAnimationFrame`**（必要時は 16ms フォールバック）によるフレーム単位のコアレスで実行する。
- ワークスペース基準には `tauri::Monitor::work_area()` / `@tauri-apps/api/window` の `Monitor.workArea` を使用する。
- HiDPI 環境では `scale_factor()` / `scaleFactor`（無効値は `1.0` に正規化）で論理・物理座標を一貫換算し、スナップ閾値は論理 `12px`（物理 `Math.max(1, Math.round(12 * scaleFactor))`）を用いる。

### 1.6 開発モード時の機能サブメニュー配置

- 開発モード有効時（`developerModeEnabled`）に `機能 (F)`（`utility`）サブメニューへ追加される開発者用項目は、`フォルダを選択する (S)`（`open-folder`）の直下・`ゴーストキャッシュ開放 (G)`（`clear-cache`）の前に配置する。
  1. `スクリプトログ (L)`（`script-log`, `Ctrl+L`）
  2. `開発用パレット (D)`（`dev-palette`, `Ctrl+Shift+D`）

---

## 2. 実装ファイル対応一覧

### エクスプローラ

- `ui/ts/ui/templates/ghost-templates.ts`（エクスプローラモーダルのお気に入り列・`♥のみ` フィルタ・フォルダ移動 UI）
- `ui/ts/ui/modal/modal-explorer.ts`（`setupExplorerListeners`：お気に入り切替、`Ctrl+D`、`♥のみ` フィルタ、ソート、永続化、フォルダ移動）
- `ui/ts/ui/templates/settings-templates.ts` / `ui/ts/ui/modal/modal-settings-folder.ts`（SSP 準拠フォルダ設定 UI）
- `ui/ts/core/actions/ghost-install-action.ts`（`resolveTargetInstallFolder`）
- `src-tauri/src/common/config_profiles/folders.rs`（`get_ssp_folder_config` / `save_ssp_folder_config`）
- `src-tauri/src/commands/shell/ghost.rs`（`move_ghost_to_folder`）

### オーナードローメニュー・背景画像

- `ui/ts/ui/menu/submenu-theme.ts`（`applyShellMenuTheme`）
- `ui/ts/ui/menu/submenu.ts`

### ウィンドウ境界・スナップ・位置リセット

- `src-tauri/src/commands/window/balloon_window/show/mod.rs`
- `src-tauri/src/commands/window/balloon_window/position/mod.rs`
- `src-tauri/src/commands/window/character_window/visibility/mod.rs`
- `src-tauri/src/commands/window/character_scale.rs`
- `src-tauri/src/invoke/mod.rs`
- `ui/ts/surface/interaction/drag/snap.ts`
- `ui/ts/surface/interaction/drag/drag-motion.ts`
- `ui/ts/surface/interaction/drag/drag-pointer-up.ts`
- `ui/ts/surface/character.ts`
- `ui/ts/surface/collision-overlay-renderer.ts`
- `ui/ts/ghost/balloon-window/gesture.ts`
- `ui/ts/ghost/balloon-window.ts`
- `ui/ts/core/actions/menu-action-dispatcher.ts`
- `ui/ts/ghost/command-handler/system/desktop.ts`
- `ui/character.html` / `ui/css/character.css` / `ui/balloon.html` / `ui/css/balloon-window.css`

### フォント・アセット・Mutex・DLL・外部イベント

- `ui/ts/core/actions/balloon-descript/font/base.ts`（`applyBaseFontProperties`）
- `ui/ts/core/actions/balloon-descript/font/special.ts`（`applySpecialFontProperties`）
- `ui/ts/core/actions/balloon-descript/assets.ts`（`arrow.filename` 展開）
- `ui/ts/ghost/sakura-script.ts`（`inline_bitmap`）
- `crates/nam-wasm/src/sakura/sakura_script/mod.rs`
- `crates/nam-surface/src/compositor/blend/chromakey.rs`（`seriko.use_self_alpha` 透過処理）
- `src-tauri/src/shiori/fmo.rs`（名前付き Mutex 獲得・保持）
- `src-tauri/src/shiori/dynamic/mod.rs`（`shiori_get_api` / `loadu` 優先動的ロード）
- `ui/ts/ghost/shiori-notify.ts`（`external` イベントの安全スルー処理）
