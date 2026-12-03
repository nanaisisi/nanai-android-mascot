# Nanai アセットキャッシュ & プリロード保持戦略 (Asset Caching Strategy)

本文書では、Nanai Android Mascot アプリケーションにおける画像・グラフィックアセットおよび UI 状態のキャッシュ構造・LRU 上限・ライフサイクル管理について規定します。

関連設計: [cache-system-reassessment.md](../../proposals/sensitive/cache-system-reassessment.md)

---

## 1. キャッシュ分類と保持戦略一覧

アプリケーションで消費される各種アセットおよびサブメニュー状態は、その描画頻度・メモリ消費量・ユーザー体験（UX）への影響度に応じて以下のレイヤーに分類・管理されます。

```mermaid
graph TD
    AppBoot["アプリ起動 (boot) / ゴースト読み込み"] --> C1["1. キャラクター・サーフィス系 (CharacterCache / Surface LRU)"]
    AppBoot --> C2["2. バルーン系 (BalloonCache / ValidRectCache)"]
    AppBoot --> C3["3. メニュー・UI 状態系 (MenuCache / shellThumbnailCache / SubmenuStore)"]

    C1 --> R1["画面常時表示 & アニメーション即時再生 (LRU 制限 + 破棄時 Canvas 解放)"]
    C2 --> R2["セリフ吹き出し表示 & スキン切り替えロード"]
    C3 --> R3["右クリックメニュー・サブメニューの即時展開と状態共有"]
```

| アセット分類                                                                   | 保持ライフサイクル                                                                | プリロードタイミング                           | 主な対象アセット                                                                   | 設計目的                                                                                          |
| :----------------------------------------------------------------------------- | :-------------------------------------------------------------------------------- | :--------------------------------------------- | :--------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------ |
| **1. キャラクター系** (`character` / サーフィス LRU)                           | ゴースト生存期間中保持 + LRU 退避                                                 | アプリ起動時 (`boot`) / サーフィス定義パース時 | 基本サーフィス、PNA マスク、クロマキー済み URL、合成ベース Canvas                  | 立ち絵描画・SERIKO アニメーション時の遅延を抑えつつ、無制限なメモリ膨張を防ぐ。                   |
| **2. バルーン系** (`balloon` / `_validRectCache`)                              | 初期プリロード + オンデマンド                                                     | アプリ起動時 + スキン変更 (`\b[...]`) 時       | アクティブバルーンスキン画像 (`balloon0.png` 等)、DOM レイアウト矩形               | セリフ吹き出し表示の即時性を確保しつつ、未所有バルーンによる無駄なメモリ消費を抑制する。          |
| **3. メニュー・UI 状態系** (`menu-*` / `shellThumbnailCache` / `SubmenuStore`) | 初期プリロード + 共有ストア同期 (`__CACHELESS_MENU__` で画像キャッシュバイパス可) | アプリ起動時 / ゴースト・シェル決定時          | メニューテーマ画像、シェルサムネイル URL、ゴースト・シェル・バルーン・着せ替え一覧 | 右クリックメニューの即時展開と、独立ウィンドウ / インラインサブメニュー間の状態一貫性を確保する。 |

---

## 2. 実装レイヤー構造

TypeScript フロントエンド階層では、[asset-cache.ts](../../../../ui/ts/core/asset-cache.ts) の `AssetCacheManager` (`assetCache`) を中心に、各専門キャッシュが `LruMap` とクリアフック（`registerClearHook()` / `clearAllCaches()`）でライフサイクルを連携します。

### 1) `AssetCacheManager` (`assetCache`)

- [asset-cache.ts](../../../../ui/ts/core/asset-cache.ts) が `LruMap` を用いてカテゴリ別の `HTMLImageElement` キャッシュ（`character`: 上限 64、`balloon`: 上限 32、`menu` / `menu-main` / `menu-sub`: 各上限 16）と `Image.decode()` プリロードを管理します。
- `menu` 系カテゴリはビルドフラグ `__CACHELESS_MENU__` によってバイパス可能です。
- `registerClearHook()` により外部キャッシュ（サーフィス系・サムネイル系）のクリア関数を登録でき、`clearAllCaches()` で一括破棄できます。

### 2) サーフィスキャッシュ (`ghost-surface-loader.ts`)

- [ghost-surface-loader.ts](../../../../ui/ts/surface/ghost-surface-loader.ts) は `ensureSurfaceCaches()` により、`attachLruToMap` を用いた以下の有界 LRU キャッシュを管理します。
  - `_surfaceAssetCache`: サーフィス画像ロード `Promise<string>`（上限 64）
  - `chromaKeyCache`: クロマキー処理済みデータ URL（上限 64）
  - `baseCanvasCache`: 合成ベース `HTMLCanvasElement`（上限 32、退避・クリア時に `width = 0; height = 0` で明示解放）
- `clearSurfaceAssetCache()` は上記 3 キャッシュに加えて `assetCache.clear("character")` を連動クリアし、`WeakRef` 経由で `assetCache.registerClearHook()` にも登録されています。

### 3) シェルサムネイルキャッシュ (`shellThumbnailCache`)

- [menu-ghost-shell-renderer.ts](../../../../ui/ts/ui/renderers/menu-ghost-shell-renderer.ts) の `shellThumbnailCache` は `LruMap`（上限 64）でシェルサムネイル URL を保持します。
- 明示的なクリア関数 `clearShellThumbnailCache()` を公開し、`assetCache.registerClearHook()` へ登録されています。

### 4) 共有サブメニューストア (`SubmenuStore`)

- [submenu-store.ts](../../../../ui/ts/ui/submenu-store.ts) の `submenuStore` シングルトンが、ゴースト一覧・シェル一覧・バルーン一覧・スコープ別着せ替え一覧（`dressupByScope`）・同期済みフラグ（`hasSyncedShells` / `hasSyncedBalloons`）を一元保持します。
- 独立サブメニューウィンドウ（[submenu.ts](../../../../ui/ts/ui/submenu.ts)）とインラインサブメニュー（[context-menu-inline-submenu.ts](../../../../ui/ts/ui/context-menu-inline-submenu.ts)）の双方が `submenuStore` を読み書きすることで、UI 表示モード間の状態不整合を防ぎます。

---

## 3. Rust バックエンド (`crates/` / `src-tauri/`) との連携

- Native OS / Tauri 環境下では、ローカルファイルシステム (`convertFileSrc` 経由) または VFS ([resolver/mod.rs](../../../../crates/nanai-vfs/src/resolver/mod.rs)) からアセットを解決・配信します。
- `AssetCacheManager` が `HTMLImageElement` および `Image.decode()` を用いて明示的に GPU テクスチャデコードをプロンプトするため、UI レンダリングスレッドのブロックを回避します。
- Rust 側では `GLOBAL_SURFACE_CACHE`（20 MB LRU、[cache.rs](../../../../crates/nanai-surface/src/compositor/cache.rs)）、`VfsResolver`（最大 128 ルート）、`BALLOON_SCAN_CACHE` / `BALLOON_DIR_CACHE`（[info.rs](../../../../src-tauri/src/commands/shell/balloon/info.rs)）を保持し、ゴースト切替・アーカイブ展開・ネットワーク更新・低メモリ通知（`trim_memory_command`）に応じて無効化します。
