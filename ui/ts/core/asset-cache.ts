/**
 * @file asset-cache.ts
 * @brief Nanai アプリ全体の三層アセットキャッシュ・プリロード統合マネージャー
 *
 * 責務分担:
 * - AssetCacheManager (本モジュール):
 *   1. 汎用 LRU 実装 (`LruMap` / `attachLruToMap`) の提供
 *   2. `HTMLImageElement` ベースの三層プリロードキャッシュ (`character` / `balloon` / `menu*`)
 *   3. メモリ逼迫時や一括破棄時のクリアフック統括 (`registerClearHook` / `clearAllCaches`)
 * - ghost-surface-loader.ts:
 *   サーフィス固有の IPC ロード Promise キャッシュ (`_surfaceAssetCache`) および
 *   `SurfaceManager` 上の `chromaKeyCache` / `baseCanvasCache` の LRU 境界・Canvas 解放管理
 *
 * キャッシュ構造規定:
 * 1. CharacterCache: アプリ起動・表示ウィンドウ常時保持系 (Scope 0 / Scope 1+)
 * 2. BalloonCache: アクティブバルーン初期プリロード + スキン切り替えロード系
 * 3. MenuCache: メイン/サブキャラ/各種サブメニュー用の初期一括プリロード系
 */

export type CacheCategory =
	| "character"
	| "balloon"
	| "menu"
	| "menu-main"
	| "menu-sub";

export interface CacheEntry {
	url: string;
	image: HTMLImageElement;
	category: CacheCategory;
	timestamp: number;
}

const lruWrappedMaps = new WeakSet<Map<unknown, unknown>>();

function attachLruBehavior<K, V>(
	map: Map<K, V>,
	maxEntries: number,
	onEvict?: (key: K, value: V) => void,
): Map<K, V> {
	if (lruWrappedMaps.has(map as Map<unknown, unknown>)) {
		return map;
	}
	const limit = Math.max(0, Math.floor(maxEntries));
	const rawGet = Map.prototype.get.bind(map);
	const rawSet = Map.prototype.set.bind(map);
	const rawDelete = Map.prototype.delete.bind(map);
	const rawClear = Map.prototype.clear.bind(map);

	const trimToLimit = (targetSize: number): void => {
		while (map.size > targetSize) {
			const oldest = map.entries().next().value as [K, V] | undefined;
			if (!oldest) break;
			rawDelete(oldest[0]);
			onEvict?.(oldest[0], oldest[1]);
		}
	};

	map.get = (key: K): V | undefined => {
		if (!map.has(key)) return undefined;
		const value = rawGet(key) as V;
		rawDelete(key);
		rawSet(key, value);
		return value;
	};

	map.set = (key: K, value: V): Map<K, V> => {
		if (limit <= 0) {
			return map;
		}
		if (map.has(key)) {
			const prev = rawGet(key) as V;
			rawDelete(key);
			rawSet(key, value);
			if (prev !== value) {
				onEvict?.(key, prev);
			}
			return map;
		}
		trimToLimit(limit - 1);
		return rawSet(key, value);
	};

	map.delete = (key: K): boolean => {
		if (!map.has(key)) return false;
		const prev = rawGet(key) as V;
		const deleted = rawDelete(key);
		if (deleted) {
			onEvict?.(key, prev);
		}
		return deleted;
	};

	map.clear = (): void => {
		if (onEvict && map.size > 0) {
			const entries = Array.from(map.entries());
			rawClear();
			for (const [k, v] of entries) {
				onEvict(k, v);
			}
			return;
		}
		rawClear();
	};

	trimToLimit(limit);
	lruWrappedMaps.add(map as Map<unknown, unknown>);
	return map;
}

/**
 * 既存の `Map` インスタンスの参照を保ったまま LRU 上限・退避フックを付与する
 */
export function attachLruToMap<K, V>(
	map: Map<K, V>,
	maxEntries: number,
	onEvict?: (key: K, value: V) => void,
): Map<K, V> {
	return attachLruBehavior(map, maxEntries, onEvict);
}

/**
 * 件数上限付きの汎用 LRU Map
 */
export class LruMap<K, V> extends Map<K, V> {
	public readonly maxEntries: number;

	constructor(maxEntries: number, onEvict?: (key: K, value: V) => void) {
		super();
		this.maxEntries = Math.max(0, Math.floor(maxEntries));
		attachLruBehavior(this, this.maxEntries, onEvict);
	}
}

const CATEGORY_CACHE_LIMITS: Record<CacheCategory, number> = {
	character: 64,
	balloon: 32,
	menu: 16,
	"menu-main": 16,
	"menu-sub": 16,
};

function isBuildMenuCacheless(): boolean {
	return typeof __CACHELESS_MENU__ !== "undefined" && __CACHELESS_MENU__;
}

function isMenuCategory(category: CacheCategory): boolean {
	return (
		category === "menu" || category === "menu-main" || category === "menu-sub"
	);
}

class AssetCacheManager {
	private characterCache = new LruMap<string, CacheEntry>(
		CATEGORY_CACHE_LIMITS.character,
	);
	private balloonCache = new LruMap<string, CacheEntry>(
		CATEGORY_CACHE_LIMITS.balloon,
	);
	private menuCache = new LruMap<string, CacheEntry>(
		CATEGORY_CACHE_LIMITS.menu,
	);
	private menuMainCache = new LruMap<string, CacheEntry>(
		CATEGORY_CACHE_LIMITS["menu-main"],
	);
	private menuSubCache = new LruMap<string, CacheEntry>(
		CATEGORY_CACHE_LIMITS["menu-sub"],
	);
	private menuCachelessOverride: boolean | null = null;
	private clearHooks = new Set<() => void>();

	/**
	 * メモリ逼迫時・一括破棄時に連動してクリアする外部キャッシュフックを登録する
	 */
	public registerClearHook(hook: () => void): () => void {
		this.clearHooks.add(hook);
		return () => {
			this.clearHooks.delete(hook);
		};
	}

	/**
	 * 全カテゴリの画像キャッシュおよび登録済み外部キャッシュ（サーフィス/サムネイル等）を一括破棄する
	 */
	public clearAllCaches(): void {
		this.clear();
		for (const hook of Array.from(this.clearHooks)) {
			hook();
		}
	}

	/**
	 * メニューキャッシュ無効（キャッシュレス）モードかどうかを返す
	 * ビルド時定数 (__CACHELESS_MENU__) を既定値とし、ランタイム上書きも許容する
	 */
	public isMenuCacheless(): boolean {
		return this.menuCachelessOverride !== null
			? this.menuCachelessOverride
			: isBuildMenuCacheless();
	}

	/**
	 * メニューキャッシュレスモードのランタイム上書き（検証・テスト用）
	 */
	public setMenuCacheless(enabled: boolean | null): void {
		this.menuCachelessOverride = enabled;
		if (enabled) {
			this.menuCache.clear();
			this.menuMainCache.clear();
			this.menuSubCache.clear();
		}
	}

	/**
	 * scope に応じたメニューキャッシュカテゴリを返す (Scope 0: メイン, Scope 1+: サブ)
	 */
	public resolveMenuCategory(scope = 0): "menu-main" | "menu-sub" {
		return scope === 0 ? "menu-main" : "menu-sub";
	}

	/**
	 * 単一画像を非同期デコード & メモリ/GPUヘロード
	 */
	public async preload(
		url: string | null,
		category: CacheCategory,
	): Promise<HTMLImageElement | null> {
		if (!url) return null;

		const bypassCache = isMenuCategory(category) && this.isMenuCacheless();
		const targetMap = this.getCategoryMap(category);
		if (!bypassCache) {
			const cached = targetMap.get(url);
			if (cached) {
				cached.timestamp = Date.now();
				return cached.image;
			}
		}

		if (typeof Image === "undefined") return null;

		return new Promise((resolve) => {
			const img = new Image();
			img.onload = () => {
				if (!bypassCache) {
					const entry: CacheEntry = {
						url,
						image: img,
						category,
						timestamp: Date.now(),
					};
					targetMap.set(url, entry);
				}

				if (img.decode) {
					img
						.decode()
						.then(() => resolve(img))
						.catch(() => resolve(img));
				} else {
					resolve(img);
				}
			};
			img.onerror = () => resolve(null);
			img.src = url;
		});
	}

	/**
	 * メニュー系アセット（メインメニュー、サブキャラメニュー、サブメニュー）の一括初期プリロード
	 */
	public async preloadMenuTheme(
		theme: {
			background_bitmap?: string;
			sidebar_bitmap?: string;
			foreground_bitmap?: string;
		},
		scope = 0,
	): Promise<void> {
		const category = this.resolveMenuCategory(scope);
		const tasks: Promise<unknown>[] = [];
		if (theme.background_bitmap)
			tasks.push(this.preload(theme.background_bitmap, category));
		if (theme.sidebar_bitmap)
			tasks.push(this.preload(theme.sidebar_bitmap, category));
		if (theme.foreground_bitmap)
			tasks.push(this.preload(theme.foreground_bitmap, category));
		await Promise.all(tasks);
	}

	/**
	 * キャッシュされているか確認
	 */
	public has(url: string, category: CacheCategory): boolean {
		if (isMenuCategory(category) && this.isMenuCacheless()) return false;
		return this.getCategoryMap(category).has(url);
	}

	/**
	 * キャッシュから取得
	 */
	public get(url: string, category: CacheCategory): HTMLImageElement | null {
		if (isMenuCategory(category) && this.isMenuCacheless()) return null;
		return this.getCategoryMap(category).get(url)?.image ?? null;
	}

	/**
	 * 指定カテゴリ（または全カテゴリ）のキャッシュを破棄
	 */
	public clear(category?: CacheCategory): void {
		if (category) {
			this.getCategoryMap(category).clear();
			return;
		}
		this.characterCache.clear();
		this.balloonCache.clear();
		this.menuCache.clear();
		this.menuMainCache.clear();
		this.menuSubCache.clear();
	}

	/**
	 * 指定カテゴリのキャッシュエントリ数を取得
	 */
	public size(category: CacheCategory): number {
		return this.getCategoryMap(category).size;
	}

	private getCategoryMap(category: CacheCategory) {
		switch (category) {
			case "character":
				return this.characterCache;
			case "balloon":
				return this.balloonCache;
			case "menu":
				return this.menuCache;
			case "menu-main":
				return this.menuMainCache;
			case "menu-sub":
				return this.menuSubCache;
		}
	}
}

export const assetCache = new AssetCacheManager();
