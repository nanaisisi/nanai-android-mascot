> **[要慎重検討・未決定の検討案]** 本ドキュメントには、一部にキャッシュ統廃合や挙動変更に関わる論調が含まれます。通常の段階的改善と切り分け、実装着手前に方針合意や検証を行う前提で参照してください（位置づけ: [deferred-implementation-plan.md](../../developer/roadmap/deferred-implementation-plan.md)）。

# 全キャッシュシステムの再検討 (Cache System Reassessment)

本文書では、Nanai Android Mascot のフロントエンド（TypeScript / DOM / Canvas）およびバックエンド（Rust / Tauri / Workspace Crates）に存在するすべてのキャッシュ機構を棚卸しし、それぞれの必要性・課題・今後の整理方針（維持 / 統合 / 廃止候補）を再検討します。

## 関連ドキュメント

- [asset-caching-strategy.md](../../archive/rust-migration/asset-caching-strategy.md) - 三層アセットキャッシュ戦略（現行設計）
- [ghost-loading-and-animation-policy.md](../../developer/design-cache-and-async/ghost-loading-and-animation-policy.md) - ゴースト読み込み・サーフィス描画負荷対策
- [build-configuration.md](../../developer/release-and-ops/build-configuration.md) - キャッシュレスビルド（`__CACHELESS_MENU__` / `cacheless-menu`）設定

---

## 1. 現行キャッシュシステムの棚卸し

### 1.1 フロントエンド（TypeScript）

| キャッシュ名称                                                       | 実装箇所                                                                                    | 保持内容・上限                                                                                                | クリア / 無効化条件                                                                                                                                    |
| :------------------------------------------------------------------- | :------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AssetCacheManager` (`characterCache`)                               | [asset-cache.ts](../../../../ui/ts/core/asset-cache.ts)                                     | `HTMLImageElement`（`LruMap` 上限 64）                                                                        | `assetCache.clear("character")` / `clearAllCaches()`                                                                                                   |
| `AssetCacheManager` (`balloonCache`)                                 | [asset-cache.ts](../../../../ui/ts/core/asset-cache.ts)                                     | `HTMLImageElement`（`LruMap` 上限 32）                                                                        | `assetCache.clear("balloon")` / `clearAllCaches()`                                                                                                     |
| `AssetCacheManager` (`menuCache` / `menuMainCache` / `menuSubCache`) | [asset-cache.ts](../../../../ui/ts/core/asset-cache.ts)                                     | メニューテーマ画像 `HTMLImageElement`（`LruMap` 各上限 16）                                                   | シェル切替時・`clearAllCaches()`・`__CACHELESS_MENU__` でバイパス可                                                                                    |
| `_surfaceAssetCache`                                                 | [ghost-surface-loader.ts](../../../../ui/ts/surface/ghost-surface-loader.ts)                | サーフィス画像ロード `Promise<string>`（`attachLruToMap` 上限 64）                                            | `clearSurfaceAssetCache()` / `assetCache.clearAllCaches()`                                                                                             |
| `chromaKeyCache` / `baseCanvasCache`                                 | [ghost-surface-loader.ts](../../../../ui/ts/surface/ghost-surface-loader.ts)                | クロマキー処理済み URL（上限 64）/ 合成ベース `HTMLCanvasElement`（上限 32、退避時 `width=0; height=0` 解放） | `clearSurfaceAssetCache()` / `assetCache.clearAllCaches()`                                                                                             |
| `_validRectCache`                                                    | [balloon-theme.ts](../../../../ui/ts/core/actions/balloon-theme.ts)                         | バルーン `ValidRectLayoutResult`（DOM 計測結果）                                                              | `clearValidRectCache()`（テーマ変更時等）                                                                                                              |
| `shellThumbnailCache`                                                | [menu-ghost-shell-renderer.ts](../../../../ui/ts/ui/renderers/menu-ghost-shell-renderer.ts) | シェルサムネイル URL `string \| null`（`LruMap` 上限 64）                                                     | `clearShellThumbnailCache()` / `assetCache.clearAllCaches()`                                                                                           |
| `cachedMenuCaptions`                                                 | [app-menu.ts](../../../../ui/ts/ui/app-menu.ts)                                             | SHIORI 取得メニューキャプションマップ                                                                         | 次回同期時に上書き                                                                                                                                     |
| `SubmenuStore` (`submenuStore`)                                      | [submenu-store.ts](../../../../ui/ts/ui/submenu-store.ts)                                   | 共有サブメニュー状態（`ghosts`, `shells`, `balloons`, `dressupByScope`, 同期済みフラグ）                      | [submenu.ts](../../../../ui/ts/ui/submenu.ts) / [context-menu-inline-submenu.ts](../../../../ui/ts/ui/context-menu-inline-submenu.ts) 双方から同期更新 |

### 1.2 バックエンド（Rust / Workspace Crates）

| キャッシュ名称                                           | 実装箇所                                                                   | 保持内容・上限                                                    | クリア / 無効化条件                                                                                     |
| :------------------------------------------------------- | :------------------------------------------------------------------------- | :---------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------ |
| `GLOBAL_SURFACE_CACHE` (`SurfaceLruCache`)               | [cache.rs](../../../../crates/nanai-surface/src/compositor/cache.rs)       | 合成済み `SurfaceFrameBuffer`（20 MB LRU）                        | 容量超過時 LRU 退避・ゴースト終了/切替/削除・`trim_memory_command` で `clear()`                         |
| `VfsResolver` (`GLOBAL_VFS_RESOLVERS`)                   | [mod.rs](../../../../crates/nanai-vfs/src/resolver/mod.rs)                 | VFS 大文字小文字無視パス解決・ディレクトリ索引（最大 128 ルート） | `clear_vfs_cache()` / `invalidate_vfs_cache(path)`（アーカイブ展開・更新・削除・`trim_memory_command`） |
| `BALLOON_SCAN_CACHE` / `BALLOON_DIR_CACHE`               | [info.rs](../../../../src-tauri/src/commands/shell/balloon/info.rs)        | スキャン済みバルーン一覧・パス解決マップ                          | `invalidate_balloon_cache()` / `update_balloon_scan_cache()`（再スキャン・インストール・更新・削除）    |
| `LAST_MAIN_MENU_WIDTH_BITS` / `LAST_SUB_MENU_WIDTH_BITS` | [menu_window.rs](../../../../src-tauri/src/commands/window/menu_window.rs) | Scope 0 / Scope 1+ 別のメニュー論理幅                             | `cacheless-menu` feature で無効化可                                                                     |

---

## 2. 構造上の課題・問題点

1. **三層キャッシュ設計 (`AssetCacheManager`) と実利用の乖離**
   - [asset-caching-strategy.md](../../archive/rust-migration/asset-caching-strategy.md) では `AssetCacheManager` が全アセットを一元管理する設計になっていますが、実際のサーフィス画像・合成キャンバスは [ghost-surface-loader.ts](../../../../ui/ts/surface/ghost-surface-loader.ts) 側の `_surfaceAssetCache` / `chromaKeyCache` / `baseCanvasCache` に分散しています。
   - その結果、`AssetCacheManager` の `characterCache` / `balloonCache` の一部が形骸化し、キャッシュ戦略が二重化しています。
2. **サイズ上限のないメモリ保持の混在**
   - `chromaKeyCache`、`baseCanvasCache`、`shellThumbnailCache` にはエントリ数・バイト数の上限（LRU 等）がありません。多数のゴーストやシェルを切り替えた場合、`clearSurfaceAssetCache()` が呼ばれない経路やサムネイル群がメモリを圧迫し続けるリスクがあります。
3. **OS / WebView 標準キャッシュとの重複**
   - メニュー背景・サイドバー画像（`menuMainCache` / `menuSubCache`）やウィンドウ幅キャッシュは、ローカルファイル配信および WebView キャッシュが効く環境では「体感差に対して管理コストや状態混在リスクの方が大きい」可能性があります。
   - 現在 `__CACHELESS_MENU__` / `cacheless-menu` ビルド分岐で実測比較できる状態になっています。
4. **メニューデータキャッシュの二重定義**
   - 独立サブメニューウィンドウ（[submenu.ts](../../../../ui/ts/ui/submenu.ts)）とインラインサブメニュー（[context-menu-inline-submenu.ts](../../../../ui/ts/ui/context-menu-inline-submenu.ts)）がそれぞれ独立して `cachedGhosts` / `cachedShells` / `cachedBalloons` 等を保持しており、同期タイミングの差異による不整合が起きやすい構造です。
5. **ファイル変更時の無効化境界の曖昧さ**
   - `VfsResolver` や `BALLOON_SCAN_CACHE` は、ネットワーク更新・NAR インポート・シェル再読み込みなど「ディスク上のファイルが変化したタイミング」で確実にクリアされる契約を明文化する必要があります。

---

## 3. 推定レスポンス比較（あり vs なし）

以下は実測値ではなく、各キャッシュの処理経路（I/O・IPC・画像合成・DOM 計測の有無）から見積もった推定レスポンスの比較です。

| キャッシュ対象                                                                 | キャッシュあり（推定）                 | キャッシュなし（推定）                                                                    | 体感への影響度                                        |
| :----------------------------------------------------------------------------- | :------------------------------------- | :---------------------------------------------------------------------------------------- | :---------------------------------------------------- |
| サーフィス合成系 (`GLOBAL_SURFACE_CACHE`, `chromaKeyCache`, `baseCanvasCache`) | 1ms 未満〜数 ms（メモリ／Canvas 参照） | 数十 ms〜数百 ms / 回（PNG デコード＋エレメント合成＋クロマキーのピクセル走査）           | 極大（まばたき・口パク・着せ替えでコマ落ち）          |
| VFS・スキャン系 (`VfsResolver`, `BALLOON_SCAN_CACHE`)                          | 0.1ms 未満（`HashMap` 参照）           | 数 ms〜数十 ms × 解決回数（`read_dir` 反復、Android ストレージではさらに増大）            | 大（起動・ゴースト／シェル切替が重くなる）            |
| DOM レイアウト系 (`_validRectCache`)                                           | 0.1ms 未満                             | 数 ms〜十数 ms / 回（強制同期レイアウト／リフロー発生）                                   | 中〜大（バルーン表示・連続トーク時に引っかかり）      |
| サムネイル解決 (`shellThumbnailCache`)                                         | 0.1ms 未満                             | 数十 ms〜数百 ms（シェル数に応じたサムネイル探索・IPC）                                   | 中（シェル一覧メニューの展開が遅れる）                |
| メニュー画像 (`menuMainCache` / `menuSubCache`)                                | 1〜5ms（即時表示）                     | PC: 数 ms〜十数 ms / Android: 数十 ms〜100ms 前後（`load_shiori_menu_bitmap` IPC 経由時） | 小〜中（PC では軽微だが環境により初回チラつく可能性） |
| メニュー幅 (`LAST_*_MENU_WIDTH_BITS`)                                          | 追加リサイズなし                       | 1〜2フレーム分のリサイズ（`220px` から実測幅へ変化）                                      | 小（展開直後に一瞬幅が変わって見える程度）            |

### 本家 SSP（Win32 ネイティブ）との推定レスポンス対比

本家 SSP（Win32 ネイティブ C++）は単一プロセス内で Win32 API / GDI を直接呼び出すため、IPC・WebView・DOM リフロー・case-sensitive FS 対策の中間層がなく、以下のように 1 桁ほど低いレイテンシになりやすい構造です（Win32 ネイティブ実装としての構造に基づく推定）。

| 処理領域               | SSP（Win32 ネイティブ推定）                            | Nanai（キャッシュあり推定）     | Nanai（キャッシュなし推定）                  | 差が出る主な理由                                                                                          |
| :--------------------- | :----------------------------------------------------- | :------------------------------ | :------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| サーフィス合成・描画   | 1ms 前後（DIBSection 合成＋`UpdateLayeredWindow`）     | 1ms 未満〜数 ms                 | 数十 ms〜数百 ms                             | SSP も展開済みビットマップ保持が基本だが、Nanai は IPC＋PNG デコード＋Canvas 転送を挟むため悪化幅が大きい |
| メニュー表示・描画     | 1ms 未満〜数 ms（Win32 メニュー / GDI オーナードロー） | 1〜5ms                          | PC: 数 ms〜十数 ms / Android: 数十 ms〜100ms | SSP は IPC や WebView 描画パイプラインがなくローカル BMP/PNG を直接 `BitBlt` できる                       |
| バルーン文字送り・矩形 | 0.1〜1ms 未満（GDI `DrawText` 直接描画）               | 0.1ms 未満（`_validRectCache`） | 数 ms〜十数 ms（DOM リフロー）               | SSP には DOM レイアウト再計算（リフロー）自体が存在しない                                                 |
| ファイルパス解決       | 0.1ms 未満（Win32 直接参照）                           | 0.1ms 未満（`VfsResolver`）     | 数 ms〜数十 ms × 回数                        | Windows (NTFS) は大文字小文字を区別しないため Android/Linux のようなディレクトリ走査キャッシュが不要      |

### 削減可否の目安

- **維持必須の層**: サーフィス合成系・VFS 系・`_validRectCache`。これらを外すとアニメーションや文字送り・ファイル解決で体感できる遅延が発生します。
- **環境次第で削減可能な候補**: メニュー画像キャッシュとメニュー幅キャッシュ。Windows (SSD) 環境では OS / WebView キャッシュが効くため違和感なく動く可能性が高い一方、Android 環境では `load_shiori_menu_bitmap` 等の IPC 往復によるワンテンポ遅れ・チラつきが出やすいため、`cacheless-menu` ビルドでの実機比較が判断基準になります。

---

## 4. 推定使用メモリ（キャッシュ別 & 全体）

以下は実測値ではなく、各キャッシュの上限設定（コード値）、非圧縮画像サイズ（`幅 × 高さ × 4 bytes`）、およびプロセス・ウィンドウ構成から見積もった推定メモリ使用量です。

### キャッシュ別の推定メモリ消費量

| レイヤー        | キャッシュ対象                                                      | 上限設定（コード上）                            | 推定メモリ消費量（通常時） | 備考・増加リスク                                                                     |
| :-------------- | :------------------------------------------------------------------ | :---------------------------------------------- | :------------------------- | :----------------------------------------------------------------------------------- |
| Rust            | `GLOBAL_SURFACE_CACHE` (`SurfaceLruCache`)                          | 20 MB（厳格上限）                               | 数 MB 〜 最大 20 MB        | 300×500 RGBA ≈ 0.6 MB、500×800 RGBA ≈ 1.6 MB 換算で 12〜30 サーフィス相当            |
| Rust            | `VfsResolver` / `BALLOON_SCAN_CACHE` / メニュー幅                   | なし（パス・メタ情報のみ）                      | 数百 KB 〜 2 MB            | 文字列・`PathBuf` 中心のため軽量                                                     |
| TS (画像)       | `AssetCacheManager` (`character` 64 / `balloon` 32 / `menu-*` 16×3) | エントリ数上限あり                              | 約 10 〜 60 MB             | 実利用は主にメニュー系（数 MB 〜 十数 MB）。フル使用時はデコード済みテクスチャで増加 |
| TS (サーフィス) | `_surfaceAssetCache` (64) / `chromaKeyCache` / `baseCanvasCache`    | `_surfaceAssetCache` のみ 64、他 2 つは上限なし | 約 15 〜 60 MB             | 上限がないため、切替を繰り返すと 100〜300 MB+ へ膨らむリスクあり                     |
| TS (UI/状態)    | `_validRectCache` / `shellThumbnailCache` / メニュー同期キャッシュ  | なし（軽量データ）                              | 数十 KB 〜 数 MB           | レイアウト数値・メタ情報中心                                                         |

### アプリ全体の推定メモリ使用量（ランタイム基盤含む）

| 内訳                           | Windows（マルチウィンドウ）                                         | Android（単一 WebView / オーバーレイ）          | 本家 SSP（Win32 ネイティブ推定）         |
| :----------------------------- | :------------------------------------------------------------------ | :---------------------------------------------- | :--------------------------------------- |
| UI ランタイム基盤              | 約 120 〜 220 MB（WebView2 基盤＋複数ウィンドウ分 Renderer）        | 約 80 〜 150 MB（Android WebView 単一プロセス） | 数 MB 〜 十数 MB（Win32 API / GDI のみ） |
| Rust / ネイティブ本体＋SHIORI  | 約 30 〜 80 MB（Tokio / Tauri / SHIORI 辞書規模次第）               | 約 25 〜 60 MB（ネイティブ層＋SHIORI VM）       | 約 20 〜 80 MB（SSP 本体＋SHIORI DLL）   |
| 各種キャッシュ合計（通常時）   | 約 50 〜 140 MB（`GLOBAL_SURFACE_CACHE` 最大 20MB＋TS 画像/Canvas） | 約 40 〜 100 MB（同左）                         | 約 10 〜 40 MB（展開済み DIBSection 等） |
| 全体合計（通常時）             | 約 200 〜 440 MB                                                    | 約 145 〜 310 MB                                | 約 30 〜 130 MB                          |
| 最悪時（無制限キャッシュ蓄積） | 500 〜 700 MB+                                                      | 350 MB+（OS のメモリ回収・強制終了リスク増）    | —                                        |

### メモリ面のポイント

- WebView2 / Android WebView のランタイム基盤だけで 100〜200 MB 前後を消費するため、キャッシュをゼロにしても構造上 SSP 並み（30〜130 MB 台）には下がらず、通常 150〜400 MB 台が現実的なレンジになります。
- `cacheless-menu` で減るメモリは数 MB〜十数 MB 程度にとどまるため、メモリ最適化の主対象はサーフィス系（`chromaKeyCache` / `baseCanvasCache` への上限導入と `GLOBAL_SURFACE_CACHE` との二重保持整理）です。
- 特に Android の常駐オーバーレイでは OS による強制終了（LMK / `onTrimMemory`）を避けるため、サーフィス系キャッシュの上限管理とメモリ逼迫時の一括解放が重要になります。

---

## 5. 再検討方針（維持・統合・廃止候補）

| 分類               | 対象キャッシュ                                                                             | 方針                   | 理由・対応内容                                                                                                                                    |
| :----------------- | :----------------------------------------------------------------------------------------- | :--------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------ |
| **維持・強化**     | `GLOBAL_SURFACE_CACHE` (`SurfaceLruCache`)                                                 | **維持**               | 20 MB 上限の LRU とバイト数管理があり、SERIKO 合成コスト削減に直結するため維持。Android 低メモリ時 (`onTrimMemory`) の `clear()` 連携を徹底する。 |
| **維持・強化**     | `VfsResolver` (`resolve_cache` / `dir_entries_cache`)                                      | **維持（無効化徹底）** | 伺かの大文字小文字揺れ解決に伴う `read_dir` 削減に必須。アーカイブ展開・ゴースト更新・アンインストール時の `clear_cache()` 呼び出し漏れを防ぐ。   |
| **維持・強化**     | `_validRectCache`                                                                          | **維持**               | DOM リフロー計測の反復を避けるため有効。スケール変更・バルーン切替時のクリア経路を維持する。                                                      |
| **統合・改善**     | `ghost-surface-loader.ts` 内の `chromaKeyCache` / `baseCanvasCache` と `AssetCacheManager` | **統合・LRU 化**       | `AssetCacheManager`（またはサーフィス専用 LRU）へ容量上限・ライフサイクル管理を寄せ、無制限 `Map` をなくす。                                      |
| **統合・改善**     | `submenu.ts` と `context-menu-inline-submenu.ts` の状態キャッシュ                          | **共通化**             | サブメニュー用同期ストアを 1 つのモジュールへ抽出し、UI 表示モード（独立ウィンドウ / インライン）を問わず同一ストアを参照する。                   |
| **統合・改善**     | `BALLOON_SCAN_CACHE` / `BALLOON_DIR_CACHE`                                                 | **無効化経路整理**     | バルーンインストール・削除・再スキャン時の更新経路を統一する。                                                                                    |
| **廃止・縮小候補** | `menuMainCache` / `menuSubCache` / `LAST_*_MENU_WIDTH_BITS`                                | **計測のうえ判断**     | `__CACHELESS_MENU__` / `cacheless-menu` ビルドでデスクトップ・Android 実機でのチラつき・遅延を検証し、問題なければ廃止してコードを簡素化する。    |
| **廃止・縮小候補** | `shellThumbnailCache`                                                                      | **上限追加または廃止** | 現状無制限保持のため、LRU 上限を設けるか、必要なときだけ解決する方式へ縮小する。                                                                  |

---

## 6. 段階的アクションプラン

1. **実測評価（メニュー系キャッシュの要否判定）** — 実機検証待ち
   - `NANAI_CACHELESS_MENU=1` + `--features cacheless-menu` でメニュー表示時のチラつき・サイズ追従を実機検証し、メニュー系キャッシュを維持するか完全廃止するかを確定する。
2. **無制限キャッシュの上限導入** — 実装済み
   - `_surfaceAssetCache`（64）、`chromaKeyCache`（64）、`baseCanvasCache`（32、退避時 Canvas 解放）、`shellThumbnailCache`（64）に `LruMap` / `attachLruToMap` による上限を導入し、`GLOBAL_VFS_RESOLVERS` を最大 128 ルートへ制限。
3. **フロントエンドキャッシュ窓口の一本化** — 実装済み
   - `AssetCacheManager` に `registerClearHook()` / `clearAllCaches()` を追加し、`ghost-surface-loader.ts` および `shellThumbnailCache` と連携。サブメニュー状態は [submenu-store.ts](../../../../ui/ts/ui/submenu-store.ts) へ統合し、[asset-caching-strategy.md](../../archive/rust-migration/asset-caching-strategy.md) を更新。
4. **キャッシュ無効化イベントの監査** — 実装・チェックリスト化済み
   - ゴースト切替、シェル切替、NAR インポート、ネットワーク更新、バルーン追加/削除、メモリ逼迫（Android）の各イベントに対する無効化経路を整理（下表）。

---

## 7. キャッシュ無効化イベントチェックリスト

各ライフサイクルイベント発生時にクリア・更新される対象キャッシュと実装経路を以下に定義します。

| イベント                                         | 対象キャッシュ（Rust / TS）                                                                                                                                                    | 実装経路・確認状況                                                                                                                                                                                                                                                                                                                                                                                                                 |
| :----------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ゴースト切替 / 終了 / アンインストール**       | `GLOBAL_SURFACE_CACHE`, `VfsResolver`, `BALLOON_SCAN_CACHE` / `BALLOON_DIR_CACHE`, `_surfaceAssetCache`, `chromaKeyCache`, `baseCanvasCache`, `AssetCacheManager("character")` | Rust: [load.rs](../../../../src-tauri/src/commands/shiori_lifecycle/load.rs) / [close.rs](../../../../src-tauri/src/commands/shiori_lifecycle/close.rs) / [ghost.rs](../../../../src-tauri/src/commands/shell/ghost.rs) でクリア。TS: `clearSurfaceAssetCache()` が `assetCache.clear("character")` と連動。                                                                                                                       |
| **シェル切替**                                   | `AssetCacheManager("menu" / "menu-main" / "menu-sub")`, `shellThumbnailCache`, サーフィスキャッシュ                                                                            | TS: シェル切替時の `clearSurfaceAssetCache()` / `assetCache.clear("menu")` および `clearShellThumbnailCache()` で破棄。                                                                                                                                                                                                                                                                                                            |
| **NAR / ZIP / CAB インポート（アーカイブ展開）** | `VfsResolver`, `BALLOON_SCAN_CACHE` / `BALLOON_DIR_CACHE`                                                                                                                      | Rust: [install/mod.rs](../../../../src-tauri/src/commands/install/mod.rs) / [install/archive/mod.rs](../../../../src-tauri/src/commands/install/archive/mod.rs) で `invalidate_vfs_cache()` および `invalidate_balloon_cache()` を呼び出し。                                                                                                                                                                                       |
| **ネットワーク更新**                             | `VfsResolver`                                                                                                                                                                  | Rust: [execute.rs](../../../../src-tauri/src/commands/update/network/commands/execute.rs) で更新対象パスの VFS キャッシュを無効化。                                                                                                                                                                                                                                                                                                |
| **バルーンインストール / 削除 / 再スキャン**     | `BALLOON_SCAN_CACHE`, `BALLOON_DIR_CACHE`, `_validRectCache`, `AssetCacheManager("balloon")`                                                                                   | Rust: [info.rs](../../../../src-tauri/src/commands/shell/balloon/info.rs) の `invalidate_balloon_cache()` / `update_balloon_scan_cache()` で統一更新。TS: テーマ変更時に `clearValidRectCache()` を実行。                                                                                                                                                                                                                          |
| **Android 低メモリ通知**                         | `GLOBAL_SURFACE_CACHE`, `VfsResolver`, TS 全アセットキャッシュ                                                                                                                 | Rust: [android.rs](../../../../src-tauri/src/commands/android.rs) の `trim_memory_command`（[android_overlay_ipc.rs](../../../../src-tauri/src/invoke/android_overlay_ipc.rs) 登録済み）で `GLOBAL_SURFACE_CACHE` と `clear_vfs_cache()` をクリア。TS: `assetCache.clearAllCaches()` で登録済みフックを一括解放。なお Android ネイティブ側の `MainActivity.kt` `onTrimMemory` 呼び出し連携は未実装（スタブ状態）であり実機未検証。 |
