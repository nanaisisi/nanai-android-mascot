# フロントエンド UI・操作系・ブリッジ差異 (`ui-interaction-and-bridge`)

[目次へ戻る](./index.md)

TypeScript フロントエンド（`ui/ts/`）における、Windows（マウス・キーボード・マルチウィンドウ前提）と Android（タッチ・シングル WebView / オーバーレイブリッジ前提）の実装差異をディレクトリ単位で整理します。

---

## 1. ディレクトリ別実装対照表

| ディレクトリ / モジュール | Windows 実装 | Android 実装 | 差異区分 | 備考 |
| :--- | :--- | :--- | :--- | :--- |
| `ui/ts/ui/touch/` (`android-bridge.ts`, `android-bridge-state.ts`, `android-bridge-cleanup.ts`, `bridge/overlay.ts`, `bridge/platform.ts`, `bridge/constants.ts`) | `isAndroid` 判定で非アクティブ化（デスクトップ操作経路を使用） | Android 判定時にオーバーレイ権限・透明度・クリックスルー・リサイズ・連続性同期・低メモリ解放イベントをネイティブ側へ橋渡し | 代替実装 | Android 固有の状態管理・クリーンアップ責務を `ui/ts/ui/touch/` に集約 |
| `ui/ts/surface/interaction/drag/` (`drag-motion.ts`, `alignment.ts`, `alignment-apply.ts`, `osuwari-loop.ts`) | Tauri 独立ウィンドウ移動・`requestAnimationFrame` コアレスによる `#coord-popup` 更新・バルーン追従・`Ctrl` スナップ一時無効化・ウィンドウおすわりループ | タッチドラッグによる画面内移動・画面端スナップ/ドッキング退避。デスクトップ用マルチウィンドウ整列・おすわりループはプラットフォーム判定で制御 | 代替実装 / 部分対応 | Windows の `Ctrl+Shift+F10/F12` ショートカットおよび追随座標ポップアップはデスクトップ主軸 |
| `ui/ts/core/tauri-helper.ts` / `ui/ts/core/app-settings.ts` / `ui/ts/core/wasm/host-bridge.ts` | デスクトップ Tauri IPC・ローカルパスオープン・設定永続化・WASM ホスト連携 | Android プラットフォーム判定・モバイル向け IPC ガード・ローカルパス操作の制約対応 | 共通実装 / 部分対応 | 共通 API 層で OS 差を吸収する設計 |
| `ui/ts/core/actions/ghost-install-action.ts` | ファイルダイアログ／ドラッグ＆ドロップによる `.nar` / `.zip` / `.cab` インストール | ファイル選択または Android `Intent` 受信による `.nar` / `.zip` インストール（`.cab` 非対応） | 部分対応 | Android は `MainActivity.kt` からの遅延ディスパッチ (`dispatchPendingNarImport`) 経路あり |
| `ui/ts/ui/modal/modal-settings-handlers.ts` / `ui/ts/ui/modal/modal-ghost-handlers.ts` | デスクトップ設定項目（自動起動、トレイ、アップデーター、データディレクトリ選択等）を表示・操作 | Android 固有設定（オーバーレイ権限、フォアグラウンドサービス、透過度等）の表示切替およびデスクトップ専用項目の抑制 | 代替実装 | プラットフォーム別の設定項目表示制御を混在管理しているため保守時に差分確認が必要 |
| `ui/ts/ui/renderers/menu-theme-renderer.ts` | 独立メニューウィンドウ (`menu-iframe.html`) でのオーナードロー・テーマ描画 | インアプリまたはオーバーレイ側 `menuSlot` WebView でのテーマ描画・高さ計測連携 | 代替実装 | 描画ロジックは共通だが、展開先コンテナ（独立ウィンドウ vs オーバーレイスロット）が異なる |

---

## 2. インタラクション設計上の差異

| 操作 | Windows（デスクトップ） | Android（モバイル） |
| :--- | :--- | :--- |
| **キャラクター移動** | 左ドラッグ（独立ウィンドウ移動 + 軸別スナップ + `#coord-popup`） | タッチドラッグ（画面内移動 + 画面端スナップ / タブ退避） |
| **メニュー展開** | 右クリック（独立メニューウィンドウ / ネイティブメニュー） | ロングプレスまたはアプリ内メニューボタン（オーバーレイ `menuSlot` / インアプリ） |
| **撫でる・つつく・ホイール** | マウスホバー・ダブルクリック・マウスホイール | タッチ移動（撫で判定）・ダブルタップ（ホイール相当は非該当またはジェスチャー代替） |
| **位置リセット** | `Ctrl+Shift+F12`（シェル）/ `Ctrl+Shift+F10`（バルーン）またはメニュー操作 | メニュー操作（ハードウェアキーボード非前提） |
| **ファイルドロップ (`.nar` / 画像等)** | OS ファイルマネージャからの直接 D&D | Intent 共有 (`ACTION_VIEW` / `ACTION_SEND`) またはファイルピッカー |
