import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "vitest";
import { clearAlphaMaskCache } from "../../../ui/ts/surface/interaction/alpha-hit-mask.js";
import { resetWindowHitSyncState } from "../../../ui/ts/surface/interaction/window-hit-sync.js";

describe("balloon window hit-test transparency and drag lock", () => {
	let origWindow: unknown;
	let origDocument: unknown;
	let origImage: unknown;
	let origRaf: unknown;
	let origTauri: unknown;
	let origOverlayIpc: unknown;
	let invoked: Array<{ cmd: string; args: Record<string, unknown> }>;

	beforeEach(() => {
		clearAlphaMaskCache();
		resetWindowHitSyncState();
		invoked = [];

		origWindow = globalThis.window;
		origDocument = globalThis.document;
		origImage = globalThis.Image;
		origRaf = globalThis.requestAnimationFrame;
		origTauri = (globalThis as Record<string, unknown>).__TAURI_INTERNALS__;
		origOverlayIpc = (globalThis as Record<string, unknown>)
			.__NANAI_OVERLAY_IPC__;

		const winListeners = new Map<string, Set<(e?: unknown) => void>>();
		const tauriInternals = {
			invoke: async (cmd: string, args: Record<string, unknown> = {}) => {
				invoked.push({ cmd, args });
				return undefined;
			},
		};
		globalThis.window = {
			__TAURI_INTERNALS__: tauriInternals,
			addEventListener(type: string, cb: (e?: unknown) => void) {
				let set = winListeners.get(type);
				if (!set) {
					set = new Set();
					winListeners.set(type, set);
				}
				set.add(cb);
			},
			removeEventListener(type: string, cb: (e?: unknown) => void) {
				winListeners.get(type)?.delete(cb);
			},
			dispatch(type: string, ev?: unknown) {
				for (const cb of winListeners.get(type) ?? []) {
					cb(ev);
				}
			},
			innerWidth: 400,
			innerHeight: 300,
		} as unknown as Window & typeof globalThis;

		(globalThis as Record<string, unknown>).__NANAI_OVERLAY_IPC__ = undefined;
		(globalThis as Record<string, unknown>).__TAURI_INTERNALS__ =
			tauriInternals;
		globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
			cb(0);
			return 1;
		}) as typeof globalThis.requestAnimationFrame;
	});

	afterEach(() => {
		globalThis.window = origWindow as Window & typeof globalThis;
		globalThis.document = origDocument as Document;
		globalThis.Image = origImage as typeof globalThis.Image;
		globalThis.requestAnimationFrame =
			origRaf as typeof globalThis.requestAnimationFrame;
		(globalThis as Record<string, unknown>).__TAURI_INTERNALS__ = origTauri;
		(globalThis as Record<string, unknown>).__NANAI_OVERLAY_IPC__ =
			origOverlayIpc;
		clearAlphaMaskCache();
		resetWindowHitSyncState();
	});

	test("setupWindowGestures acquires and releases set_window_hit_lock across mouse, blur, touchend, and touchcancel", async () => {
		const { setupWindowGestures } = await import(
			"../../../ui/ts/ghost/balloon-window/gesture.js"
		);

		const boxListeners = new Map<string, Array<(e?: unknown) => void>>();
		const balloonBox = {
			style: { display: "block" },
			addEventListener(type: string, cb: (e?: unknown) => void) {
				const list = boxListeners.get(type) ?? [];
				list.push(cb);
				boxListeners.set(type, list);
			},
			querySelector: () => null,
			getBoundingClientRect: () => ({
				left: 0,
				top: 0,
				width: 240,
				height: 120,
			}),
		} as unknown as HTMLElement;

		globalThis.document = {
			readyState: "loading",
			getElementById: () => null,
			addEventListener: () => {},
			documentElement: {
				style: {
					setProperty: () => {},
					getPropertyValue: () => "",
				},
			},
		} as unknown as Document;

		let dontMove = false;
		setupWindowGestures(balloonBox, {
			scopeId: 0,
			getIsBalloonDontMove: () => dontMove,
			getUserScale: () => 1,
			getDpiScale: () => 1,
			onUserScaleChange: () => {},
		});

		const fire = (type: string, ev?: unknown) => {
			for (const cb of boxListeners.get(type) ?? []) {
				cb(ev);
			}
		};

		// Mouse drag start -> lock true; blur -> lock false
		fire("mousedown", { button: 0, clientX: 20, clientY: 20 });
		(
			globalThis.window as unknown as { dispatch: (t: string) => void }
		).dispatch("blur");

		// Mouse drag start -> lock true; mouseup -> lock false
		fire("mousedown", { button: 0, clientX: 20, clientY: 20 });
		fire("mouseup", { button: 0 });

		// Touch drag start -> lock true; touchcancel -> lock false
		fire("touchstart", { touches: [{ clientX: 10, clientY: 10 }] });
		fire("touchcancel", {});

		// Wait past double-tap threshold or mock Date.now for second single-touch drag
		const origDateNow = Date.now;
		Date.now = () => origDateNow() + 1000;
		try {
			// Touch drag start -> lock true; touchend -> lock false
			fire("touchstart", { touches: [{ clientX: 10, clientY: 10 }] });
			fire("touchend", { touches: [], target: null });
		} finally {
			Date.now = origDateNow;
		}

		// Interactive target or dontMove should NOT lock
		fire("mousedown", {
			button: 0,
			clientX: 15,
			clientY: 15,
			target: { closest: () => ({}) },
		});
		dontMove = true;
		fire("mousedown", { button: 0, clientX: 15, clientY: 15 });

		// Flush async invoke promises before teardown
		await new Promise((r) => setTimeout(r, 0));

		const lockEvents = invoked
			.filter((c) => c.cmd === "set_window_hit_lock")
			.map((c) => c.args.locked);
		assert.deepEqual(lockEvents, [
			true,
			false,
			true,
			false,
			true,
			false,
			true,
			false,
		]);
	});

	test("balloon-window syncs use_input_alpha=1 with background alpha mask and protected UI rects, and disables when 0", async () => {
		const rgba = new Uint8ClampedArray(2 * 2 * 4);
		rgba[3] = 255; // (0,0) opaque, others transparent

		const choiceEl = {
			style: { display: "inline-block", visibility: "visible" },
			getBoundingClientRect: () => ({
				left: 16,
				top: 24,
				width: 90,
				height: 22,
			}),
		} as unknown as HTMLElement;
		const textEl = {
			style: { display: "block", visibility: "visible" },
			getBoundingClientRect: () => ({
				left: 12,
				top: 12,
				width: 180,
				height: 60,
			}),
		} as unknown as HTMLElement;
		const hiddenArrow = {
			style: { display: "none", visibility: "visible" },
			getBoundingClientRect: () => ({
				left: 190,
				top: 80,
				width: 12,
				height: 12,
			}),
		} as unknown as HTMLElement;

		globalThis.document = {
			readyState: "loading",
			getElementById: () => null,
			addEventListener: () => {},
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
			documentElement: {
				style: {
					setProperty: () => {},
					getPropertyValue: () => "",
				},
			},
		} as unknown as Document;

		class MockImage {
			tagName = "IMG";
			naturalWidth = 2;
			naturalHeight = 2;
			complete = true;
			currentSrc = "";
			onload: (() => void) | null = null;
			onerror: (() => void) | null = null;
			private _src = "";
			get src() {
				return this._src;
			}
			set src(v: string) {
				this._src = v;
				this.currentSrc = v;
				this.onload?.();
			}
		}
		globalThis.Image = MockImage as unknown as typeof globalThis.Image;

		const { extractBalloonBgUrl, scheduleBalloonHitMaskSync } = await import(
			"../../../ui/ts/ghost/balloon-window.js"
		);

		assert.equal(
			extractBalloonBgUrl({
				style: {
					getPropertyValue: (prop: string) =>
						prop === "--balloon-bg-image"
							? 'url("https://asset.localhost/balloon-skin.png")'
							: "",
				},
			} as unknown as HTMLElement),
			"https://asset.localhost/balloon-skin.png",
		);
		assert.equal(
			extractBalloonBgUrl({
				style: {
					getPropertyValue: (prop: string) =>
						prop === "--balloon-bg-image"
							? "url(https://asset.localhost/unquoted.png)"
							: "",
				},
			} as unknown as HTMLElement),
			"https://asset.localhost/unquoted.png",
		);
		assert.equal(
			extractBalloonBgUrl({
				style: {
					getPropertyValue: () => "none",
				},
			} as unknown as HTMLElement),
			"",
		);

		const balloonBox = {
			dataset: { useInputAlpha: "1" },
			style: {
				getPropertyValue: (prop: string) =>
					prop === "--balloon-bg-image"
						? 'url("https://asset.localhost/balloon-skin.png")'
						: "",
			},
			getBoundingClientRect: () => ({
				left: 0,
				top: 0,
				width: 220,
				height: 110,
			}),
			querySelectorAll: (sel: string) => {
				if (sel === ".balloon-choice-btn") return [choiceEl];
				if (sel === "#balloon-text") return [textEl];
				if (sel === ".balloon-scroll-arrow") return [hiddenArrow];
				return [];
			},
		} as unknown as HTMLElement;

		scheduleBalloonHitMaskSync(balloonBox);
		await new Promise((r) => setTimeout(r, 0));

		// Switching use_input_alpha=0 disables click-through
		balloonBox.dataset.useInputAlpha = "0";
		scheduleBalloonHitMaskSync(balloonBox);
		await new Promise((r) => setTimeout(r, 0));

		const maskCalls = invoked.filter((c) => c.cmd === "update_window_hit_mask");
		assert.equal(maskCalls.length, 2);

		const enabledParams = maskCalls[0].args.params as Record<string, unknown>;
		assert.equal(enabledParams.enabled, true);
		assert.equal(enabledParams.maskWidth, 2);
		assert.equal(enabledParams.maskHeight, 2);
		assert.equal(typeof enabledParams.maskBase64, "string");
		assert.ok((enabledParams.maskBase64 as string).length > 0);
		assert.deepEqual(enabledParams.protectedRects, [
			{ x: 16, y: 24, width: 90, height: 22 },
			{ x: 12, y: 12, width: 180, height: 60 },
		]);

		const disabledParams = maskCalls[1].args.params as Record<string, unknown>;
		assert.equal(disabledParams.enabled, false);
		assert.equal(disabledParams.maskBase64, "");
	});
});
