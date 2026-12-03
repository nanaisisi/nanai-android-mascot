import assert from "node:assert/strict";
import { test } from "vitest";
import {
	assetCache,
	attachLruToMap,
	LruMap,
} from "../../../ui/ts/core/asset-cache.js";
import {
	clearShellThumbnailCache,
	getShellThumbnailCacheSize,
	menuGhostShellRenderer,
	SHELL_THUMBNAIL_CACHE_LIMIT,
} from "../../../ui/ts/ui/renderers/menu-ghost-shell-renderer.js";

test("LruMap evicts least-recently-used entries and triggers onEvict on eviction, delete, and clear", () => {
	const evicted: Array<[string, number]> = [];
	const cache = new LruMap<string, number>(3, (k, v) => evicted.push([k, v]));

	cache.set("a", 1);
	cache.set("b", 2);
	cache.set("c", 3);

	// Touch "a" so "b" becomes LRU
	assert.equal(cache.get("a"), 1);

	// Inserting "d" should evict "b"
	cache.set("d", 4);
	assert.deepEqual(Array.from(cache.keys()), ["c", "a", "d"]);
	assert.deepEqual(evicted, [["b", 2]]);

	// Overwriting existing key with a new value invokes onEvict for previous value
	cache.set("c", 30);
	assert.deepEqual(evicted, [
		["b", 2],
		["c", 3],
	]);

	// Deleting invokes onEvict
	assert.equal(cache.delete("a"), true);
	assert.deepEqual(evicted, [
		["b", 2],
		["c", 3],
		["a", 1],
	]);

	// Clearing invokes onEvict for remaining entries
	cache.clear();
	assert.equal(cache.size, 0);
	assert.deepEqual(evicted, [
		["b", 2],
		["c", 3],
		["a", 1],
		["d", 4],
		["c", 30],
	]);
});

test("attachLruToMap preserves Map identity and trims oversized existing maps", () => {
	const raw = new Map<string, string>([
		["k1", "v1"],
		["k2", "v2"],
		["k3", "v3"],
	]);
	const evicted: string[] = [];
	const wrapped = attachLruToMap(raw, 2, (k) => evicted.push(k));

	assert.equal(wrapped, raw);
	assert.equal(raw.size, 2);
	assert.deepEqual(evicted, ["k1"]);
	assert.equal(raw.get("k2"), "v2");
	raw.set("k4", "v4");
	assert.equal(raw.has("k3"), false);
	assert.equal(raw.has("k2"), true);
	assert.deepEqual(evicted, ["k1", "k3"]);
});

test("AssetCacheManager.clearAllCaches invokes registered clear hooks and preserves __CACHELESS_MENU__", () => {
	let hookCalls = 0;
	const unregister = assetCache.registerClearHook(() => {
		hookCalls += 1;
	});

	try {
		assetCache.clearAllCaches();
		assert.equal(hookCalls, 1);

		assetCache.setMenuCacheless(true);
		assert.equal(assetCache.isMenuCacheless(), true);
	} finally {
		unregister();
		assetCache.setMenuCacheless(null);
	}
});

test("shellThumbnailCache enforces LRU limit and supports explicit and global clear", async () => {
	const g = globalThis as unknown as Record<string, unknown>;
	const origWindow = g.window;
	const origDocument = g.document;
	const origTauri = g.__TAURI_INTERNALS__;

	let invokeCount = 0;
	const invokedShells: string[] = [];

	const createMockElement = () => ({
		type: "",
		className: "",
		dataset: {} as Record<string, string>,
		innerHTML: "",
		isConnected: false,
		src: "",
		alt: "",
		addEventListener() {},
		appendChild() {},
		querySelector() {
			return null;
		},
		insertBefore() {},
	});

	const mockContainer = createMockElement();

	g.window = globalThis;
	g.document = {
		getElementById(id: string) {
			return id === "shell-submenu" ? mockContainer : null;
		},
		createElement() {
			return createMockElement();
		},
	};
	g.__TAURI_INTERNALS__ = {
		invoke: async (_cmd: string, args: { shellName: string }) => {
			invokeCount += 1;
			invokedShells.push(args.shellName);
			return `data:image/png;base64,${args.shellName}`;
		},
		transformCallback: (cb: unknown) => cb,
	};

	const ctx = { dispatcher: { dispatchAction: async () => {} } };

	try {
		clearShellThumbnailCache();
		assert.equal(getShellThumbnailCacheSize(), 0);

		const shells = Array.from(
			{ length: SHELL_THUMBNAIL_CACHE_LIMIT },
			(_, i) => `shell-${i}`,
		);
		menuGhostShellRenderer.renderShellSubmenu.call(ctx, shells, null, "ghostA");
		await new Promise((r) => setTimeout(r, 20));
		assert.equal(getShellThumbnailCacheSize(), SHELL_THUMBNAIL_CACHE_LIMIT);
		assert.equal(invokeCount, SHELL_THUMBNAIL_CACHE_LIMIT);

		// Touch shell-0 so it stays MRU, then insert one more shell to evict shell-1
		menuGhostShellRenderer.renderShellSubmenu.call(
			ctx,
			["shell-0"],
			null,
			"ghostA",
		);
		await new Promise((r) => setTimeout(r, 10));
		assert.equal(invokeCount, SHELL_THUMBNAIL_CACHE_LIMIT);

		menuGhostShellRenderer.renderShellSubmenu.call(
			ctx,
			["shell-extra"],
			null,
			"ghostA",
		);
		await new Promise((r) => setTimeout(r, 20));
		assert.equal(getShellThumbnailCacheSize(), SHELL_THUMBNAIL_CACHE_LIMIT);
		assert.equal(invokeCount, SHELL_THUMBNAIL_CACHE_LIMIT + 1);

		// shell-0 should still be cached (no IPC), while shell-1 was evicted (triggers IPC)
		const before = invokeCount;
		menuGhostShellRenderer.renderShellSubmenu.call(
			ctx,
			["shell-0"],
			null,
			"ghostA",
		);
		await new Promise((r) => setTimeout(r, 10));
		assert.equal(invokeCount, before);

		menuGhostShellRenderer.renderShellSubmenu.call(
			ctx,
			["shell-1"],
			null,
			"ghostA",
		);
		await new Promise((r) => setTimeout(r, 20));
		assert.equal(invokeCount, before + 1);

		// Explicit clear empties cache
		clearShellThumbnailCache();
		assert.equal(getShellThumbnailCacheSize(), 0);

		// Global memory-pressure clear also empties shellThumbnailCache
		menuGhostShellRenderer.renderShellSubmenu.call(
			ctx,
			["shell-after-clear"],
			null,
			"ghostA",
		);
		await new Promise((r) => setTimeout(r, 20));
		assert.equal(getShellThumbnailCacheSize(), 1);
		assetCache.clearAllCaches();
		assert.equal(getShellThumbnailCacheSize(), 0);
	} finally {
		clearShellThumbnailCache();
		if (origWindow === undefined) delete g.window;
		else g.window = origWindow;
		if (origDocument === undefined) delete g.document;
		else g.document = origDocument;
		if (origTauri === undefined) delete g.__TAURI_INTERNALS__;
		else g.__TAURI_INTERNALS__ = origTauri;
	}
});
