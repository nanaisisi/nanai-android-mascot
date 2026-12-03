import assert from "node:assert/strict";
import { test } from "vitest";
import { assetCache } from "../../ui/ts/core/asset-cache.js";
import {
	BASE_CANVAS_CACHE_LIMIT,
	CHROMA_KEY_CACHE_LIMIT,
	ensureSurfaceCaches,
	type GhostSurfaceLoaderHost,
	ghostSurfaceLoaderMethods,
	SURFACE_ASSET_CACHE_LIMIT,
} from "../../ui/ts/surface/ghost-surface/ghost-surface-loader.js";

test("loadSurfaceAsset evicts rejected promises so subsequent loads retry", async () => {
	const g = globalThis as unknown as Record<string, unknown>;
	const origWindow = g.window;
	const origTauri = g.__TAURI_INTERNALS__;
	let attempts = 0;
	g.window = globalThis;
	g.__TAURI_INTERNALS__ = {
		invoke: async () => {
			attempts += 1;
			if (attempts === 1) {
				throw new Error("transient load failure");
			}
			return "data:image/png;base64,AAAA";
		},
		transformCallback: (cb: unknown) => cb,
	};

	const chromaKeyCache = new Map<string, string>([["k", "v"]]);
	const host = {
		...ghostSurfaceLoaderMethods,
		app: {
			surfaceManager: {
				chromaKeyCache,
			},
		},
	};

	try {
		await assert.rejects(
			() => host.loadSurfaceAsset("load_surface_image", "/ghost", "master", 0),
			/transient load failure/,
		);
		const retryResult = await host.loadSurfaceAsset(
			"load_surface_image",
			"/ghost",
			"master",
			0,
		);
		assert.equal(retryResult, "data:image/png;base64,AAAA");
		assert.equal(attempts, 2);

		host.clearSurfaceAssetCache();
		assert.equal(chromaKeyCache.size, 0);
	} finally {
		if (origWindow === undefined) {
			delete g.window;
		} else {
			g.window = origWindow;
		}
		if (origTauri === undefined) {
			delete g.__TAURI_INTERNALS__;
		} else {
			g.__TAURI_INTERNALS__ = origTauri;
		}
	}
});

test("chromaKeyCache and baseCanvasCache enforce LRU limits and release evicted canvases", () => {
	const chromaKeyCache = new Map<string, string>();
	const baseCanvasCache = new Map<string, HTMLCanvasElement>();
	const host: GhostSurfaceLoaderHost & typeof ghostSurfaceLoaderMethods = {
		...ghostSurfaceLoaderMethods,
		app: {
			surfaceManager: {
				chromaKeyCache,
				baseCanvasCache,
			},
		},
	};

	ensureSurfaceCaches(host);

	// chromaKeyCache: fill to limit, touch key-0, insert one more -> key-1 evicted, key-0 kept
	for (let i = 0; i < CHROMA_KEY_CACHE_LIMIT; i += 1) {
		chromaKeyCache.set(`ck-${i}`, `data:${i}`);
	}
	assert.equal(chromaKeyCache.get("ck-0"), "data:0");
	chromaKeyCache.set(`ck-${CHROMA_KEY_CACHE_LIMIT}`, "data:extra");
	assert.equal(chromaKeyCache.size, CHROMA_KEY_CACHE_LIMIT);
	assert.equal(chromaKeyCache.has("ck-0"), true);
	assert.equal(chromaKeyCache.has("ck-1"), false);

	// baseCanvasCache: fill to limit, touch canvas-0, insert one more -> canvas-1 evicted & released
	const mockCanvases: Array<{ width: number; height: number }> = [];
	for (let i = 0; i < BASE_CANVAS_CACHE_LIMIT; i += 1) {
		const canvas = { width: 100, height: 200 };
		mockCanvases.push(canvas);
		baseCanvasCache.set(`bc-${i}`, canvas as unknown as HTMLCanvasElement);
	}
	assert.ok(baseCanvasCache.get("bc-0"));
	const extraCanvas = { width: 100, height: 200 };
	baseCanvasCache.set(
		`bc-${BASE_CANVAS_CACHE_LIMIT}`,
		extraCanvas as unknown as HTMLCanvasElement,
	);
	assert.equal(baseCanvasCache.size, BASE_CANVAS_CACHE_LIMIT);
	assert.equal(baseCanvasCache.has("bc-0"), true);
	assert.equal(baseCanvasCache.has("bc-1"), false);
	assert.equal(mockCanvases[1].width, 0);
	assert.equal(mockCanvases[1].height, 0);
	assert.equal(mockCanvases[0].width, 100);

	// clearSurfaceAssetCache releases all remaining canvases
	host.clearSurfaceAssetCache();
	assert.equal(chromaKeyCache.size, 0);
	assert.equal(baseCanvasCache.size, 0);
	assert.equal(mockCanvases[0].width, 0);
	assert.equal(mockCanvases[0].height, 0);
	assert.equal(extraCanvas.width, 0);
	assert.equal(extraCanvas.height, 0);
});

test("assetCache.clearAllCaches evicts registered surface caches and _surfaceAssetCache obeys LRU", async () => {
	const g = globalThis as unknown as Record<string, unknown>;
	const origWindow = g.window;
	const origTauri = g.__TAURI_INTERNALS__;
	g.window = globalThis;
	g.__TAURI_INTERNALS__ = {
		invoke: async (_cmd: string, args: { surfaceId: string }) =>
			`data:image/png;base64,${args.surfaceId}`,
		transformCallback: (cb: unknown) => cb,
	};

	const chromaKeyCache = new Map<string, string>([["ck", "val"]]);
	const canvas = { width: 64, height: 64 };
	const baseCanvasCache = new Map<string, HTMLCanvasElement>([
		["bc", canvas as unknown as HTMLCanvasElement],
	]);
	const host: GhostSurfaceLoaderHost & typeof ghostSurfaceLoaderMethods = {
		...ghostSurfaceLoaderMethods,
		app: {
			surfaceManager: {
				chromaKeyCache,
				baseCanvasCache,
			},
		},
	};

	try {
		for (let i = 0; i <= SURFACE_ASSET_CACHE_LIMIT; i += 1) {
			await host.loadSurfaceAsset("load_surface_image", "/ghost", "master", i);
		}
		assert.equal(host._surfaceAssetCache?.size, SURFACE_ASSET_CACHE_LIMIT);
		assert.equal(
			host._surfaceAssetCache?.has("load_surface_image|/ghost|master|0"),
			false,
		);
		assert.equal(
			host._surfaceAssetCache?.has(
				`load_surface_image|/ghost|master|${SURFACE_ASSET_CACHE_LIMIT}`,
			),
			true,
		);

		assetCache.clearAllCaches();
		assert.equal(host._surfaceAssetCache?.size, 0);
		assert.equal(chromaKeyCache.size, 0);
		assert.equal(baseCanvasCache.size, 0);
		assert.equal(canvas.width, 0);
		assert.equal(canvas.height, 0);
	} finally {
		if (origWindow === undefined) {
			delete g.window;
		} else {
			g.window = origWindow;
		}
		if (origTauri === undefined) {
			delete g.__TAURI_INTERNALS__;
		} else {
			g.__TAURI_INTERNALS__ = origTauri;
		}
	}
});
