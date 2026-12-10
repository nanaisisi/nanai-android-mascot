import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test, vi } from "vitest";
import {
	buildAlphaMaskFromRgba,
	clearAlphaMaskCache,
} from "../../../ui/ts/surface/interaction/alpha-hit-mask.js";
import {
	clearWindowHitMask,
	collectVisibleElementRects,
	isElementVisibleForHitTest,
	readConfiguredAlphaThreshold,
	resetWindowHitSyncState,
	setWindowHitLock,
	syncBalloonHitMask,
	syncCharacterHitMask,
} from "../../../ui/ts/surface/interaction/window-hit-sync.js";

describe("window-hit-sync IPC client", () => {
	let origWindow: unknown;
	let origDocument: unknown;
	let origLocalStorage: unknown;
	let origTauriInternals: unknown;
	let origOverlayIpc: unknown;
	let origLocation: unknown;
	let invokeCalls: Array<{ cmd: string; args: Record<string, unknown> }>;

	beforeEach(() => {
		clearAlphaMaskCache();
		resetWindowHitSyncState();
		invokeCalls = [];

		origWindow = globalThis.window;
		origDocument = globalThis.document;
		origLocalStorage = globalThis.localStorage;
		origTauriInternals = (globalThis as Record<string, unknown>)
			.__TAURI_INTERNALS__;
		origOverlayIpc = (globalThis as Record<string, unknown>)
			.__NANAI_OVERLAY_IPC__;
		origLocation = globalThis.location;

		globalThis.window = globalThis as unknown as Window & typeof globalThis;
		(globalThis as Record<string, unknown>).__NANAI_OVERLAY_IPC__ = undefined;
		(globalThis as Record<string, unknown>).__TAURI_INTERNALS__ = {
			invoke: async (cmd: string, args: Record<string, unknown> = {}) => {
				invokeCalls.push({ cmd, args });
				return undefined;
			},
		};
		const store = new Map<string, string>();
		globalThis.localStorage = {
			getItem: (k: string) => store.get(k) ?? null,
			setItem: (k: string, v: string) => {
				store.set(k, String(v));
			},
			removeItem: (k: string) => {
				store.delete(k);
			},
			clear: () => {
				store.clear();
			},
			key: () => null,
			length: 0,
		} as unknown as Storage;
	});

	afterEach(() => {
		globalThis.window = origWindow as Window & typeof globalThis;
		globalThis.document = origDocument as Document;
		globalThis.localStorage = origLocalStorage as Storage;
		(globalThis as Record<string, unknown>).__TAURI_INTERNALS__ =
			origTauriInternals;
		(globalThis as Record<string, unknown>).__NANAI_OVERLAY_IPC__ =
			origOverlayIpc;
		if (origLocation !== undefined) {
			Object.defineProperty(globalThis, "location", {
				value: origLocation,
				configurable: true,
				writable: true,
			});
		}
		clearAlphaMaskCache();
		resetWindowHitSyncState();
		vi.restoreAllMocks();
	});

	test("readConfiguredAlphaThreshold defaults to 0 (SSP) and clamps stored values", () => {
		assert.equal(readConfiguredAlphaThreshold(), 0);

		globalThis.localStorage.setItem("hitTestAlphaThreshold", "127");
		assert.equal(readConfiguredAlphaThreshold(), 127);

		globalThis.localStorage.setItem("hitTestAlphaThreshold", "-50");
		assert.equal(readConfiguredAlphaThreshold(), 0);

		globalThis.localStorage.setItem("hitTestAlphaThreshold", "999");
		assert.equal(readConfiguredAlphaThreshold(), 254);

		globalThis.localStorage.setItem("hitTestAlphaThreshold", "not-a-number");
		assert.equal(readConfiguredAlphaThreshold(), 0);
	});

	test("isElementVisibleForHitTest and collectVisibleElementRects filter hidden, zero-size, and duplicate nodes", () => {
		const visibleBtn = {
			style: { display: "block", visibility: "visible" },
			getBoundingClientRect: () => ({
				left: 10,
				top: 20,
				width: 80,
				height: 24,
			}),
		} as unknown as HTMLElement;
		const hiddenEl = {
			style: { display: "none", visibility: "visible" },
			getBoundingClientRect: () => ({
				left: 0,
				top: 0,
				width: 50,
				height: 20,
			}),
		} as unknown as HTMLElement;
		const invisibleEl = {
			style: { display: "block", visibility: "hidden" },
			getBoundingClientRect: () => ({
				left: 0,
				top: 0,
				width: 50,
				height: 20,
			}),
		} as unknown as HTMLElement;
		const zeroEl = {
			style: { display: "block", visibility: "visible" },
			getBoundingClientRect: () => ({
				left: 5,
				top: 5,
				width: 0,
				height: 20,
			}),
		} as unknown as HTMLElement;
		const popupEl = {
			style: { display: "block", visibility: "visible" },
			getBoundingClientRect: () => ({
				left: 120,
				top: 30,
				width: 90,
				height: 36,
			}),
		} as unknown as HTMLElement;

		assert.equal(isElementVisibleForHitTest(null), false);
		assert.equal(isElementVisibleForHitTest(hiddenEl), false);
		assert.equal(isElementVisibleForHitTest(invisibleEl), false);
		assert.equal(isElementVisibleForHitTest(zeroEl), false);
		assert.equal(isElementVisibleForHitTest(visibleBtn), true);

		const root = {
			querySelectorAll: (selector: string) => {
				if (selector === ".btn") return [visibleBtn, hiddenEl, zeroEl];
				if (selector === ".dup") return [visibleBtn, invisibleEl];
				return [];
			},
		} as unknown as ParentNode;

		const rects = collectVisibleElementRects(
			root,
			[".btn", ".dup"],
			[visibleBtn, popupEl, hiddenEl],
		);
		assert.deepEqual(rects, [
			{ x: 10, y: 20, width: 80, height: 24 },
			{ x: 120, y: 30, width: 90, height: 36 },
		]);
	});

	test("syncCharacterHitMask sends base64 mask, deduplicates identical syncs, and includes visible protected elements", async () => {
		const rgba = new Uint8ClampedArray(2 * 2 * 4);
		rgba[(1 * 2 + 1) * 4 + 3] = 255;

		globalThis.document = {
			createElement: (tag: string) => {
				if (tag === "canvas") {
					return {
						width: 0,
						height: 0,
						getContext: () => ({
							drawImage: () => {},
							getImageData: () => ({ data: rgba }),
						}),
					};
				}
				return {};
			},
		} as unknown as Document;

		const img = {
			tagName: "IMG",
			src: "https://asset.localhost/char.png",
			currentSrc: "https://asset.localhost/char.png",
			naturalWidth: 2,
			naturalHeight: 2,
			getBoundingClientRect: () => ({
				left: 0,
				top: 0,
				width: 100,
				height: 200,
			}),
		} as unknown as HTMLImageElement;

		const popup = {
			style: { display: "none" },
			getBoundingClientRect: () => ({
				left: 5,
				top: 5,
				width: 60,
				height: 20,
			}),
		} as unknown as HTMLElement;

		await syncCharacterHitMask(img, {
			alignY: "bottom",
			threshold: 0,
			protectedElements: [popup],
		});
		assert.equal(invokeCalls.length, 1);
		assert.equal(invokeCalls[0].cmd, "update_window_hit_mask");
		const firstParams = invokeCalls[0].args.params as Record<string, unknown>;
		assert.equal(firstParams.enabled, true);
		assert.equal(firstParams.maskWidth, 2);
		assert.equal(firstParams.maskHeight, 2);
		assert.deepEqual(firstParams.containedRect, {
			x: 0,
			y: 100,
			width: 100,
			height: 100,
		});
		assert.deepEqual(firstParams.protectedRects, []);

		// Identical call is deduplicated
		await syncCharacterHitMask(img, {
			alignY: "bottom",
			threshold: 0,
			protectedElements: [popup],
		});
		assert.equal(invokeCalls.length, 1);

		// Showing #coord-popup changes signature and triggers a new sync
		popup.style.display = "block";
		await syncCharacterHitMask(img, {
			alignY: "bottom",
			threshold: 0,
			protectedElements: [popup],
		});
		assert.equal(invokeCalls.length, 2);
		const secondParams = invokeCalls[1].args.params as Record<string, unknown>;
		assert.deepEqual(secondParams.protectedRects, [
			{ x: 5, y: 5, width: 60, height: 20 },
		]);
	});

	test("syncBalloonHitMask coalesces in-flight updates and handles disabled/null mask safely", async () => {
		let resolveFirst!: () => void;
		const firstDone = new Promise<void>((resolve) => {
			resolveFirst = resolve;
		});

		let callIdx = 0;
		(globalThis as Record<string, unknown>).__TAURI_INTERNALS__ = {
			invoke: async (cmd: string, args: Record<string, unknown> = {}) => {
				invokeCalls.push({ cmd, args });
				callIdx += 1;
				if (callIdx === 1) {
					await firstDone;
				}
				return undefined;
			},
		};

		const rgba1 = new Uint8ClampedArray(2 * 2 * 4);
		rgba1[3] = 255;
		const mask1 = buildAlphaMaskFromRgba(rgba1, 2, 2, 0);

		const rgba2 = new Uint8ClampedArray(2 * 2 * 4);
		rgba2[7] = 255;
		const mask2 = buildAlphaMaskFromRgba(rgba2, 2, 2, 0);

		const rect = { x: 0, y: 0, width: 120, height: 80 };
		const p1 = syncBalloonHitMask({
			mask: mask1,
			containedRect: rect,
			enabled: true,
		});
		// While p1 is in-flight, queue intermediate update and final update
		const p2 = syncBalloonHitMask({
			mask: null,
			containedRect: rect,
			enabled: false,
		});
		const p3 = syncBalloonHitMask({
			mask: mask2,
			containedRect: rect,
			protectedRects: [{ x: 10, y: 10, width: 40, height: 18 }],
			enabled: true,
		});

		resolveFirst();
		await Promise.all([p1, p2, p3]);
		// Let microtask flush queued pending payload
		await new Promise((r) => setTimeout(r, 0));

		// First + coalesced latest payload only (intermediate skipped)
		assert.equal(invokeCalls.length, 2);
		const lastParams = invokeCalls[1].args.params as Record<string, unknown>;
		assert.equal(lastParams.maskHash, mask2.hash);
		assert.equal(lastParams.enabled, true);
		assert.deepEqual(lastParams.protectedRects, [
			{ x: 10, y: 10, width: 40, height: 18 },
		]);
	});

	test("setWindowHitLock deduplicates lock state and clearWindowHitMask resets cache", async () => {
		await setWindowHitLock(true);
		await setWindowHitLock(true);
		await setWindowHitLock(false);
		await setWindowHitLock(false);

		assert.deepEqual(
			invokeCalls.map((c) => [c.cmd, c.args.locked]),
			[
				["set_window_hit_lock", true],
				["set_window_hit_lock", false],
			],
		);

		await clearWindowHitMask();
		await setWindowHitLock(false);
		assert.equal(invokeCalls[2].cmd, "clear_window_hit_mask");
		assert.equal(invokeCalls[3].cmd, "set_window_hit_lock");
		assert.equal(invokeCalls[3].args.locked, false);
	});

	test("is a no-op when Tauri is unavailable or running inside Android overlay window", async () => {
		(globalThis as Record<string, unknown>).__TAURI_INTERNALS__ = undefined;
		await setWindowHitLock(true);
		await clearWindowHitMask();
		assert.equal(invokeCalls.length, 0);

		// Restore Tauri, simulate overlay window
		(globalThis as Record<string, unknown>).__TAURI_INTERNALS__ = {
			invoke: async (cmd: string, args: Record<string, unknown> = {}) => {
				invokeCalls.push({ cmd, args });
				return undefined;
			},
		};
		(globalThis as Record<string, unknown>).__NANAI_OVERLAY_IPC__ = {
			invoke: () => {},
		};
		await setWindowHitLock(true);
		await syncBalloonHitMask({
			mask: null,
			containedRect: { x: 0, y: 0, width: 100, height: 50 },
			enabled: false,
		});
		assert.equal(invokeCalls.length, 0);
	});
});
