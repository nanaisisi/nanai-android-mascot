import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { clearAlphaMaskCache } from "../../../ui/ts/surface/interaction/alpha-hit-mask.js";
import { resetWindowHitSyncState } from "../../../ui/ts/surface/interaction/window-hit-sync.js";

describe("character window hit-test mask & drag lock wiring", () => {
	test("character.ts syncs hit mask on decoded image, locks during drag/right-drag/ex-press, and clears when hidden", async () => {
		clearAlphaMaskCache();
		resetWindowHitSyncState();

		const invoked: Array<{ cmd: string; args: Record<string, unknown> }> = [];
		const listeners: Record<string, (e?: unknown) => void> = {};
		const listenHandlers: Record<string, (e: unknown) => void> = {};
		const rgba = new Uint8ClampedArray(2 * 2 * 4);
		rgba[3] = 255; // (0,0) opaque
		rgba[15] = 255; // (1,1) opaque

		const imgListeners: Record<string, (e?: unknown) => void> = {};
		const rootListeners: Record<string, (e?: unknown) => void> = {};

		const imgEl = {
			tagName: "IMG",
			src: "",
			currentSrc: "",
			complete: true,
			naturalWidth: 2,
			naturalHeight: 2,
			width: 100,
			height: 100,
			style: { display: "none", visibility: "hidden", cursor: "" },
			getBoundingClientRect: () => ({
				left: 0,
				top: 0,
				width: 100,
				height: 100,
			}),
			addEventListener(type: string, cb: (e?: unknown) => void) {
				imgListeners[type] = cb;
			},
		};
		const rootEl = {
			style: { cursor: "" },
			getBoundingClientRect: () => ({
				left: 0,
				top: 0,
				width: 100,
				height: 100,
			}),
			addEventListener(type: string, cb: (e?: unknown) => void) {
				rootListeners[type] = cb;
			},
		};
		const coordPopupEl = {
			style: { display: "none" },
			textContent: "",
			getBoundingClientRect: () => ({
				left: 8,
				top: 8,
				width: 72,
				height: 28,
			}),
		};

		const origWindow = globalThis.window;
		const origDocument = globalThis.document;
		const origImage = globalThis.Image;
		const origRaf = globalThis.requestAnimationFrame;
		const origTauri = (globalThis as Record<string, unknown>)
			.__TAURI_INTERNALS__;
		const origOverlay = (globalThis as Record<string, unknown>)
			.__NANAI_OVERLAY_IPC__;
		const origAdd = globalThis.addEventListener;
		const origLocation = globalThis.location;

		globalThis.window = globalThis as unknown as Window & typeof globalThis;
		Object.defineProperty(globalThis, "location", {
			value: { search: "?scope=0" },
			configurable: true,
			writable: true,
		});
		(globalThis as Record<string, unknown>).__NANAI_OVERLAY_IPC__ = undefined;
		(globalThis as Record<string, unknown>).__TAURI_INTERNALS__ = {
			metadata: {
				currentWindow: { label: "subchar_window_0" },
			},
			invoke: async (cmd: string, args: Record<string, unknown> = {}) => {
				invoked.push({ cmd, args });
				if (cmd === "plugin:event|listen") {
					const eventName = String(args.event ?? "");
					const cbId = args.handler as number;
					const callbacks = (
						globalThis as unknown as {
							__TAURI_INTERNALS__?: {
								transformCallback?: unknown;
							};
						}
					).__TAURI_INTERNALS__;
					void callbacks;
					listenHandlers[eventName] = (payload: unknown) => {
						const fn = (
							globalThis as unknown as Record<string, (arg: unknown) => void>
						)[`_${cbId}`];
						fn?.({ event: eventName, payload });
					};
					return 1;
				}
				return undefined;
			},
			transformCallback: (cb: (arg: unknown) => void) => {
				const id = Math.floor(Math.random() * 1e9);
				(globalThis as unknown as Record<string, unknown>)[`_${id}`] = cb;
				return id;
			},
		};

		globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
			cb(0);
			return 1;
		}) as typeof globalThis.requestAnimationFrame;

		globalThis.addEventListener = ((
			type: string,
			cb: (e?: unknown) => void,
		) => {
			listeners[type] = cb;
		}) as typeof globalThis.addEventListener;

		globalThis.document = {
			readyState: "complete",
			getElementById(id: string) {
				if (id === "subchar-img") return imgEl;
				if (id === "character-root") return rootEl;
				if (id === "coord-popup") return coordPopupEl;
				return null;
			},
			addEventListener() {},
			createElement(tag: string) {
				if (tag === "canvas") {
					return {
						width: 0,
						height: 0,
						getContext: () => ({
							drawImage() {},
							getImageData: () => ({ data: rgba }),
						}),
					};
				}
				return {};
			},
		} as unknown as Document;

		class MockImage {
			naturalWidth = 2;
			naturalHeight = 2;
			complete = true;
			onload: (() => void) | null = null;
			onerror: (() => void) | null = null;
			private _src = "";
			get src() {
				return this._src;
			}
			set src(v: string) {
				this._src = v;
				imgEl.currentSrc = v;
				this.onload?.();
			}
		}
		globalThis.Image = MockImage as unknown as typeof globalThis.Image;

		try {
			// Importing character.ts with document.readyState === "complete" runs initCharacterWindow()
			await import("../../../ui/ts/surface/character.js");
			await new Promise((r) => setTimeout(r, 0));

			// 1. Update surface image -> syncs update_window_hit_mask
			listenHandlers["update-subchar-image-0"]?.({
				src: "https://asset.localhost/sakura-0.png",
			});
			await new Promise((r) => setTimeout(r, 0));

			const maskUpdates = invoked.filter(
				(c) => c.cmd === "update_window_hit_mask",
			);
			assert.ok(maskUpdates.length >= 1);
			const maskParams = maskUpdates[0].args.params as Record<string, unknown>;
			assert.equal(maskParams.enabled, true);
			assert.equal(maskParams.maskWidth, 2);
			assert.equal(maskParams.maskHeight, 2);

			// 2. Left click on opaque pixel (0,0 => client 10,10) acquires lock, mouseup releases
			imgListeners.mousedown?.({ button: 0, clientX: 10, clientY: 10 });
			listeners.mouseup?.({ button: 0, clientX: 10, clientY: 10 });

			// 3. Right click on opaque pixel acquires lock, blur releases
			imgListeners.mousedown?.({ button: 2, clientX: 10, clientY: 10 });
			listeners.blur?.();

			// 4. Middle button press acquires lock, mouseup releases
			imgListeners.mousedown?.({ button: 1, clientX: 10, clientY: 10 });
			listeners.mouseup?.({ button: 1, clientX: 10, clientY: 10 });

			// 5. Transparent pixel (1,0 => client 75,10) must NOT acquire lock
			const lockCountBeforeTransparent = invoked.filter(
				(c) => c.cmd === "set_window_hit_lock",
			).length;
			imgListeners.mousedown?.({ button: 0, clientX: 75, clientY: 10 });
			assert.equal(
				invoked.filter((c) => c.cmd === "set_window_hit_lock").length,
				lockCountBeforeTransparent,
			);

			const lockSeq = invoked
				.filter((c) => c.cmd === "set_window_hit_lock")
				.map((c) => c.args.locked);
			assert.deepEqual(lockSeq, [true, false, true, false, true, false]);

			// 6. Clearing surface image calls clear_window_hit_mask
			listenHandlers["update-subchar-image-0"]?.({ src: "" });
			await new Promise((r) => setTimeout(r, 0));
			assert.ok(invoked.some((c) => c.cmd === "clear_window_hit_mask"));
		} finally {
			globalThis.window = origWindow as Window & typeof globalThis;
			globalThis.document = origDocument as Document;
			globalThis.Image = origImage as typeof globalThis.Image;
			globalThis.requestAnimationFrame =
				origRaf as typeof globalThis.requestAnimationFrame;
			(globalThis as Record<string, unknown>).__TAURI_INTERNALS__ = origTauri;
			(globalThis as Record<string, unknown>).__NANAI_OVERLAY_IPC__ =
				origOverlay;
			globalThis.addEventListener = origAdd;
			if (origLocation !== undefined) {
				Object.defineProperty(globalThis, "location", {
					value: origLocation,
					configurable: true,
					writable: true,
				});
			}
			clearAlphaMaskCache();
			resetWindowHitSyncState();
		}
	});
});
