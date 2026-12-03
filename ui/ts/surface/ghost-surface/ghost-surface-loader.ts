/**
 * @file ghost-surface-loader.ts
 * @brief サーフィスアセット（画像 / PNA）および合成キャッシュの読み込み・LRU ライフサイクル管理モジュール
 *
 * AssetCacheManager (`asset-cache.ts`) と連携し、以下のサーフィス系キャッシュを上限付き LRU で管理する:
 * - `_surfaceAssetCache`: IPC ロード Promise（上限 64）
 * - `surfaceManager.chromaKeyCache`: クロマキー処理済み Data URL（上限 64）
 * - `surfaceManager.baseCanvasCache`: 合成ベース `HTMLCanvasElement`（上限 32、退避/クリア時にサイズ 0 解放）
 */
import { assetCache, attachLruToMap, LruMap } from "../../core/asset-cache.js";
import { invoke } from "../../core/tauri-helper.js";

export const SURFACE_ASSET_CACHE_LIMIT = 64;
export const CHROMA_KEY_CACHE_LIMIT = 64;
export const BASE_CANVAS_CACHE_LIMIT = 32;

export interface GhostSurfaceLoaderHost {
	_surfaceAssetCache?: Map<string, Promise<string>>;
	app?: {
		surfaceManager?: {
			chromaKeyCache?: Map<string, string>;
			baseCanvasCache?: Map<string, HTMLCanvasElement>;
		};
	};
}

const registeredHosts = new WeakSet<GhostSurfaceLoaderHost>();

function releaseCanvas(canvas: HTMLCanvasElement | null | undefined): void {
	if (!canvas) return;
	try {
		canvas.width = 0;
		canvas.height = 0;
	} catch {
		// 読み取り専用モックや既に破棄済みのキャンバスは無視
	}
}

/**
 * ホストおよび `SurfaceManager` 上のサーフィスキャッシュへ LRU 上限と解放フックを適用する
 */
export function ensureSurfaceCaches(host: GhostSurfaceLoaderHost): void {
	if (!host._surfaceAssetCache) {
		host._surfaceAssetCache = new LruMap<string, Promise<string>>(
			SURFACE_ASSET_CACHE_LIMIT,
		);
	} else {
		attachLruToMap(host._surfaceAssetCache, SURFACE_ASSET_CACHE_LIMIT);
	}

	const surfaceManager = host.app?.surfaceManager;
	if (surfaceManager?.chromaKeyCache) {
		attachLruToMap(surfaceManager.chromaKeyCache, CHROMA_KEY_CACHE_LIMIT);
	}
	if (surfaceManager?.baseCanvasCache) {
		attachLruToMap(
			surfaceManager.baseCanvasCache,
			BASE_CANVAS_CACHE_LIMIT,
			(_key, canvas) => releaseCanvas(canvas),
		);
	}

	if (!registeredHosts.has(host)) {
		registeredHosts.add(host);
		const hostRef = new WeakRef(host);
		const unregister = assetCache.registerClearHook(() => {
			const target = hostRef.deref();
			if (!target) {
				unregister();
				return;
			}
			clearSurfaceCachesOnly(target);
		});
	}
}

function clearSurfaceCachesOnly(host: GhostSurfaceLoaderHost): void {
	ensureSurfaceCaches(host);
	host._surfaceAssetCache?.clear();
	host.app?.surfaceManager?.chromaKeyCache?.clear();
	host.app?.surfaceManager?.baseCanvasCache?.clear();
}

export const ghostSurfaceLoaderMethods = {
	/**
	 * サーフィス画像 / PNA の読み込み（ゴースト・シェル・ID 単位で LRU キャッシュ）
	 */
	loadSurfaceAsset(
		this: GhostSurfaceLoaderHost,
		cmd: "load_surface_image" | "load_surface_pna",
		ghostPath: string,
		shellName: string,
		surfaceId: number | string,
	): Promise<string> {
		ensureSurfaceCaches(this);
		const key = `${cmd}|${ghostPath}|${shellName}|${surfaceId}`;
		const cache = this._surfaceAssetCache as Map<string, Promise<string>>;
		let pending = cache.get(key);
		if (!pending) {
			pending = invoke<string>(cmd, {
				ghostPath,
				shellName,
				surfaceId: String(surfaceId),
			}).catch((err) => {
				if (cache.get(key) === pending) {
					cache.delete(key);
				}
				throw err;
			});
			cache.set(key, pending);
		}
		return pending;
	},

	/** ゴースト・シェル切り替え時やメモリ逼迫時にサーフィス関連キャッシュを破棄・解放 */
	clearSurfaceAssetCache(this: GhostSurfaceLoaderHost) {
		clearSurfaceCachesOnly(this);
		assetCache.clear("character");
	},
};
