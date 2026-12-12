import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";

vi.mock("../../ui/ts/core/tauri-helper.js", () => ({
	emit: vi.fn().mockResolvedValue(undefined),
	frontendLog: vi.fn(),
	invoke: vi.fn().mockResolvedValue(null),
	isNativeMultiWindow: () => false,
	isOverlayWindow: () => false,
	isSinglePageUi: () => true,
	isTauriAvailable: () => false,
}));

vi.mock("../../ui/ts/core/wasm/wasm-sakura.js", () => ({
	createSakuraPlayerWasm: vi.fn(() => ({})),
	freeSakuraPlayerWasm: vi.fn(),
	stepSakuraPlayerWasm: vi.fn(() => null),
}));

import { applyMarkerChromaKey } from "../../ui/ts/core/actions/balloon-descript/assets.js";
import { applyPositionProperties } from "../../ui/ts/core/actions/balloon-descript/layout/position.js";
import { updateBalloonMarkerTextElement } from "../../ui/ts/ghost/balloon-window/balloon-marker-dom.js";
import { SakuraScriptPlayer } from "../../ui/ts/ghost/sakura-script.js";
import { fromRustResponse } from "../../ui/ts/ghost/shiori/shiori-protocol.js";

describe("SHIORI Marker header support", () => {
	it("fromRustResponse exposes marker and headers.marker", () => {
		const parsed = fromRustResponse({
			status: "Ok",
			value: "\\hHello",
			marker: "Powered by YAYA",
		});
		assert.equal(parsed?.status, 200);
		assert.equal(parsed?.marker, "Powered by YAYA");
		assert.equal(parsed?.headers.marker, "Powered by YAYA");
	});

	it("SakuraScriptPlayer consumes pendingShioriMarker on loadScript and prioritizes it over tag marker", () => {
		const player = new SakuraScriptPlayer();

		// Tag marker works when no SHIORI Marker is active
		player.setTagBalloonMarker(0, "From Tag");
		assert.equal(player.getBalloonMarker(0), "From Tag");

		// SHIORI Marker takes precedence over tag marker
		player.setShioriMarker("From SHIORI");
		player.loadScript("\\0Hello");
		assert.equal(player.getBalloonMarker(0), "From SHIORI");

		// Next script without SHIORI Marker clears active SHIORI Marker and falls back to tag marker
		player.loadScript("\\0Next");
		assert.equal(player.getBalloonMarker(0), "From Tag");

		// Empty tag marker clears it
		player.setTagBalloonMarker(0, "");
		assert.equal(player.getBalloonMarker(0), "");
	});

	it("updateBalloonMarkerTextElement creates, updates, and removes .sstp-message", () => {
		const children: Array<{
			className: string;
			textContent: string;
			attributes: Record<string, string>;
			setAttribute: (k: string, v: string) => void;
			remove: () => void;
		}> = [];

		const mockBalloonEl = {
			querySelector(selector: string) {
				if (selector === ".sstp-message") {
					return children.find((c) => c.className === "sstp-message") ?? null;
				}
				return null;
			},
			appendChild(el: (typeof children)[number]) {
				children.push(el);
			},
		} as unknown as HTMLElement;

		const origDoc = globalThis.document;
		(globalThis as { document?: unknown }).document = {
			createElement: () => {
				const el = {
					className: "",
					textContent: "",
					attributes: {} as Record<string, string>,
					setAttribute(k: string, v: string) {
						this.attributes[k] = v;
					},
					remove() {
						const idx = children.indexOf(el);
						if (idx >= 0) children.splice(idx, 1);
					},
				};
				return el;
			},
		};

		try {
			updateBalloonMarkerTextElement(mockBalloonEl, "Marker A");
			assert.equal(children.length, 1);
			assert.equal(children[0].className, "sstp-message");
			assert.equal(children[0].textContent, "Marker A");

			updateBalloonMarkerTextElement(mockBalloonEl, "Marker B");
			assert.equal(children.length, 1);
			assert.equal(children[0].textContent, "Marker B");

			updateBalloonMarkerTextElement(mockBalloonEl, "");
			assert.equal(children.length, 0);
		} finally {
			(globalThis as { document?: unknown }).document = origDoc;
		}
	});

	it("applyPositionProperties maps negative sstpmessage.y without sstpmessage.yb to bottom offset", () => {
		const vars: Record<string, string> = {};
		const root = {
			style: {
				setProperty(k: string, v: string) {
					vars[k] = v;
				},
			},
		} as unknown as HTMLElement;

		applyPositionProperties(root, {
			"sstpmessage.x": "28",
			"sstpmessage.y": "-21",
		});

		assert.equal(vars["--balloon-sstpmessage-x"], "28px");
		assert.equal(vars["--balloon-sstpmessage-y"], "auto");
		assert.equal(vars["--balloon-sstpmessage-yb"], "21px");
	});

	it("applyMarkerChromaKey keys out opaque top-left color and preserves existing alpha", async () => {
		const origImage = globalThis.Image;
		const origDoc = globalThis.document;

		const runWithPixels = async (pixels: Uint8ClampedArray) => {
			let putPixels: Uint8ClampedArray | null = null;
			(globalThis as { Image?: unknown }).Image = class {
				naturalWidth = 2;
				naturalHeight = 1;
				onload: (() => void) | null = null;
				set src(_: string) {
					queueMicrotask(() => this.onload?.());
				}
			};
			(globalThis as { document?: unknown }).document = {
				createElement() {
					return {
						width: 0,
						height: 0,
						getContext() {
							return {
								drawImage: vi.fn(),
								getImageData: () => ({ data: pixels }),
								putImageData: (imgData: { data: Uint8ClampedArray }) => {
									putPixels = imgData.data;
								},
							};
						},
						toDataURL: () => "data:image/png;base64,KEYED",
					};
				},
			};
			const result = await applyMarkerChromaKey("data:image/png;base64,ORIG");
			return { result, putPixels };
		};

		try {
			// Opaque BMP/PNG: pixel 0 = (255,0,255,255) -> keyed to alpha 0; pixel 1 = (10,20,30,255) -> kept
			const opaque = new Uint8ClampedArray([255, 0, 255, 255, 10, 20, 30, 255]);
			const resOpaque = await runWithPixels(opaque);
			assert.equal(resOpaque.result, "data:image/png;base64,KEYED");
			assert.equal(resOpaque.putPixels?.[3], 0);
			assert.equal(resOpaque.putPixels?.[7], 255);

			// Transparent PNG / PNA-composited: pixel 0 has alpha < 255 -> preserved without keying
			const alphaImg = new Uint8ClampedArray([
				255, 0, 255, 128, 10, 20, 30, 255,
			]);
			const resAlpha = await runWithPixels(alphaImg);
			assert.equal(resAlpha.putPixels?.[3], 128);
			assert.equal(resAlpha.putPixels?.[7], 255);

			// Pure-green tolerance: top-left (0,255,0) keys out near-green (15,240,15)
			const greenImg = new Uint8ClampedArray([
				0, 255, 0, 255, 15, 240, 15, 255, 100, 100, 100, 255,
			]);
			const resGreen = await runWithPixels(greenImg);
			assert.equal(resGreen.putPixels?.[3], 0);
			assert.equal(resGreen.putPixels?.[7], 0);
			assert.equal(resGreen.putPixels?.[11], 255);
		} finally {
			(globalThis as { Image?: unknown }).Image = origImage;
			(globalThis as { document?: unknown }).document = origDoc;
		}
	});
});
