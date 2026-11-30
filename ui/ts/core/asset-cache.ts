/**
 * @file asset-cache.ts
 * @brief Nanai アプリ全体の三層アセットキャッシュ・プリロード統合マネージャー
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
	private characterCache = new Map<string, CacheEntry>();
	private balloonCache = new Map<string, CacheEntry>();
	private menuCache = new Map<string, CacheEntry>();
	private menuMainCache = new Map<string, CacheEntry>();
	private menuSubCache = new Map<string, CacheEntry>();
	private menuCachelessOverride: boolean | null = null;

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
				targetMap.delete(url);
				targetMap.set(url, cached);
				return cached.image;
			}
		}

		if (typeof Image === "undefined") return null;

		return new Promise((resolve) => {
			const img = new Image();
			img.onload = () => {
				if (!bypassCache) {
					const limit = CATEGORY_CACHE_LIMITS[category];
					while (targetMap.size >= limit) {
						const oldestKey = targetMap.keys().next().value;
						if (oldestKey === undefined) break;
						targetMap.delete(oldestKey);
					}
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
