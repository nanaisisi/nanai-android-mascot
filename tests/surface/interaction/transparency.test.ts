import assert from "node:assert/strict";
import { describe, test } from "vitest";
import {
	buildAlphaMaskFromImageUrl,
	buildAlphaMaskFromRgba,
	clearAlphaMaskCache,
	DEFAULT_ALPHA_THRESHOLD,
	encodeAlphaMaskBase64,
	getOrBuildImageAlphaMask,
	isImagePixelTransparent,
	isMaskPixelOpaque,
	normalizeAlphaThreshold,
	resolveImageAlignY,
} from "../../../ui/ts/surface/interaction/alpha-hit-mask.js";
import { isPixelTransparent as directIsPixelTransparent } from "../../../ui/ts/surface/interaction/transparency.js";
import { isPixelTransparent } from "../../../ui/ts/surface/interaction.js";
import { setupInteractionDomGlobals } from "./helpers.js";

setupInteractionDomGlobals();

describe("transparency interaction submodule", () => {
	test("isPixelTransparent correctly detects transparent and opaque pixels, handling edge cases", () => {
		clearAlphaMaskCache();
		// Non-IMG element
		assert.equal(isPixelTransparent(null, 10, 10), false);
		assert.equal(
			isPixelTransparent({ tagName: "DIV" } as unknown as HTMLElement, 10, 10),
			false,
		);

		// Zero-size image
		const zeroImg = {
			tagName: "IMG",
			getBoundingClientRect: () => ({
				left: 0,
				top: 0,
				width: 0,
				height: 0,
			}),
			naturalWidth: 10,
			naturalHeight: 10,
		} as unknown as HTMLElement;
		assert.equal(isPixelTransparent(zeroImg, 5, 5), true);

		// Out of bounds image
		const normalImg = {
			tagName: "IMG",
			getBoundingClientRect: () => ({
				left: 10,
				top: 10,
				width: 100,
				height: 100,
			}),
			naturalWidth: 50,
			naturalHeight: 50,
		} as unknown as HTMLElement;
		// clientX < left
		assert.equal(isPixelTransparent(normalImg, 5, 20), true);
		// clientX >= right
		assert.equal(isPixelTransparent(normalImg, 120, 20), true);

		// Valid coordinates on mock canvas with non-transparent alpha
		assert.equal(isPixelTransparent(normalImg, 50, 50), false);

		// direct export test
		assert.equal(directIsPixelTransparent(normalImg, 50, 50), false);
	});

	test("buildAlphaMaskFromRgba packs 1-bit mask, computes opaqueBounds, and respects threshold", () => {
		// 4x2 image:
		// (1,0): alpha=50, (2,1): alpha=200, others: alpha=0
		const rgba = new Uint8ClampedArray(4 * 2 * 4);
		rgba[(0 * 4 + 1) * 4 + 3] = 50;
		rgba[(1 * 4 + 2) * 4 + 3] = 200;

		const sspMask = buildAlphaMaskFromRgba(rgba, 4, 2, 0);
		assert.equal(isMaskPixelOpaque(sspMask, 0, 0), false);
		assert.equal(isMaskPixelOpaque(sspMask, 1, 0), true);
		assert.equal(isMaskPixelOpaque(sspMask, 2, 1), true);
		assert.deepEqual(sspMask.opaqueBounds, {
			x: 1,
			y: 0,
			width: 2,
			height: 2,
		});
		assert.equal(encodeAlphaMaskBase64(sspMask.bits).length > 0, true);

		const semiMask = buildAlphaMaskFromRgba(rgba, 4, 2, 127);
		assert.equal(isMaskPixelOpaque(semiMask, 1, 0), false);
		assert.equal(isMaskPixelOpaque(semiMask, 2, 1), true);
		assert.deepEqual(semiMask.opaqueBounds, {
			x: 2,
			y: 1,
			width: 1,
			height: 1,
		});
	});

	test("getImageData is cached across repeated lookups and alignY bottom vs center differs", () => {
		clearAlphaMaskCache();
		let getImageDataCalls = 0;
		const origDoc = globalThis.document;
		const rgba = new Uint8ClampedArray(2 * 2 * 4);
		// Bottom-left pixel (0,1) opaque, top-left (0,0) transparent
		rgba[(1 * 2 + 0) * 4 + 3] = 255;

		globalThis.document = {
			...origDoc,
			createElement: (tag: string) => {
				if (tag === "canvas") {
					return {
						width: 0,
						height: 0,
						getContext: () => ({
							drawImage: () => {},
							getImageData: (_x: number, _y: number, w: number, h: number) => {
								getImageDataCalls += 1;
								return {
									data: w === 2 && h === 2 ? rgba : new Uint8ClampedArray(4),
								};
							},
						}),
					};
				}
				return origDoc.createElement(tag);
			},
		} as unknown as Document;

		try {
			const img = {
				tagName: "IMG",
				src: "https://asset.localhost/cached-surface.png",
				currentSrc: "https://asset.localhost/cached-surface.png",
				naturalWidth: 2,
				naturalHeight: 2,
				getBoundingClientRect: () => ({
					left: 0,
					top: 0,
					width: 100,
					height: 200,
				}),
			} as unknown as HTMLElement;

			// Contained image is 100x100:
			// alignY="bottom" places it at top=100..200; y=175 maps to py=1 (opaque)
			assert.equal(
				isImagePixelTransparent(img, 10, 175, { alignY: "bottom" }),
				false,
			);
			// alignY="center" places it at top=50..150; y=175 is outside (transparent)
			assert.equal(
				isImagePixelTransparent(img, 10, 175, { alignY: "center" }),
				true,
			);
			// Repeated query reuses cached 1-bit mask without calling getImageData again
			assert.equal(
				isImagePixelTransparent(img, 10, 125, { alignY: "bottom" }),
				true,
			);
			assert.equal(getImageDataCalls, 1);
		} finally {
			globalThis.document = origDoc;
		}
	});

	test("normalizeAlphaThreshold, resolveImageAlignY, full-transparent bounds, and base64 round-trip", () => {
		assert.equal(DEFAULT_ALPHA_THRESHOLD, 0);
		assert.equal(normalizeAlphaThreshold(undefined), 0);
		assert.equal(normalizeAlphaThreshold(Number.NaN), 0);
		assert.equal(normalizeAlphaThreshold(-10), 0);
		assert.equal(normalizeAlphaThreshold(127.9), 127);
		assert.equal(normalizeAlphaThreshold(300), 254);

		// Empty / fully transparent RGBA
		const emptyMask = buildAlphaMaskFromRgba(new Uint8ClampedArray(16), 2, 2);
		assert.equal(emptyMask.opaqueBounds, null);
		assert.equal(isMaskPixelOpaque(emptyMask, 0, 0), false);
		assert.equal(isMaskPixelOpaque(emptyMask, -1, 0), false);
		assert.equal(isMaskPixelOpaque(emptyMask, 2, 0), false);

		// Base64 round-trip matches raw LSB-first packed bytes
		const bytes = new Uint8Array([0b01000010, 0b10100101, 0xff]);
		const b64 = encodeAlphaMaskBase64(bytes);
		const decoded = Uint8Array.from(Buffer.from(b64, "base64"));
		assert.deepEqual(decoded, bytes);
		assert.equal(encodeAlphaMaskBase64(new Uint8Array(0)), "");

		// resolveImageAlignY checks explicit arg, then computed objectPosition, else center
		const origGetComputedStyle = globalThis.getComputedStyle;
		globalThis.getComputedStyle = ((el: HTMLElement) => ({
			objectPosition:
				(el as unknown as { _objPos?: string })._objPos ?? "50% 50%",
		})) as unknown as typeof globalThis.getComputedStyle;
		try {
			const bottomEl = { _objPos: "center bottom" } as unknown as HTMLElement;
			const centerEl = { _objPos: "center center" } as unknown as HTMLElement;
			assert.equal(resolveImageAlignY(bottomEl), "bottom");
			assert.equal(resolveImageAlignY(centerEl), "center");
			assert.equal(resolveImageAlignY(bottomEl, "center"), "center");
			assert.equal(resolveImageAlignY(centerEl, "bottom"), "bottom");
			assert.equal(resolveImageAlignY(null), "center");
		} finally {
			globalThis.getComputedStyle = origGetComputedStyle;
		}
	});

	test("LRU cache evicts oldest entries past 48 and buildAlphaMaskFromImageUrl caches and handles errors", async () => {
		clearAlphaMaskCache();
		const origDoc = globalThis.document;
		const origImage = globalThis.Image;
		let readCount = 0;
		const rgba = new Uint8ClampedArray(2 * 2 * 4);
		rgba[3] = 255;

		globalThis.document = {
			...origDoc,
			createElement: (tag: string) => {
				if (tag === "canvas") {
					return {
						width: 0,
						height: 0,
						getContext: () => ({
							drawImage: () => {},
							getImageData: () => {
								readCount += 1;
								return { data: rgba };
							},
						}),
					};
				}
				return origDoc.createElement(tag);
			},
		} as unknown as Document;

		class MockImage {
			tagName = "IMG";
			naturalWidth = 2;
			naturalHeight = 2;
			complete = false;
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
				if (v.includes("broken")) {
					setTimeout(() => this.onerror?.(), 0);
				} else {
					this.complete = true;
					setTimeout(() => this.onload?.(), 0);
				}
			}
		}
		globalThis.Image = MockImage as unknown as typeof globalThis.Image;

		try {
			// Fill 50 distinct URLs to exceed LRU limit (48)
			for (let i = 0; i < 50; i++) {
				const img = {
					tagName: "IMG",
					src: `https://asset.localhost/lru-${i}.png`,
					currentSrc: `https://asset.localhost/lru-${i}.png`,
					naturalWidth: 2,
					naturalHeight: 2,
				} as unknown as HTMLImageElement;
				assert.ok(getOrBuildImageAlphaMask(img, 0));
			}
			assert.equal(readCount, 50);

			// Recent entry (#49) should still be cached
			const recentImg = {
				tagName: "IMG",
				src: "https://asset.localhost/lru-49.png",
				currentSrc: "https://asset.localhost/lru-49.png",
				naturalWidth: 2,
				naturalHeight: 2,
			} as unknown as HTMLImageElement;
			assert.ok(getOrBuildImageAlphaMask(recentImg, 0));
			assert.equal(readCount, 50);

			// Oldest entry (#0) was evicted and rebuilds
			const oldestImg = {
				tagName: "IMG",
				src: "https://asset.localhost/lru-0.png",
				currentSrc: "https://asset.localhost/lru-0.png",
				naturalWidth: 2,
				naturalHeight: 2,
			} as unknown as HTMLImageElement;
			assert.ok(getOrBuildImageAlphaMask(oldestImg, 0));
			assert.equal(readCount, 51);

			// buildAlphaMaskFromImageUrl loads, caches, and returns null on error
			const [m1, m2] = await Promise.all([
				buildAlphaMaskFromImageUrl("https://asset.localhost/balloon-bg.png", 0),
				buildAlphaMaskFromImageUrl("https://asset.localhost/balloon-bg.png", 0),
			]);
			assert.ok(m1);
			assert.equal(m1, m2);
			const mCached = await buildAlphaMaskFromImageUrl(
				"https://asset.localhost/balloon-bg.png",
				0,
			);
			assert.equal(mCached, m1);

			const broken = await buildAlphaMaskFromImageUrl(
				"https://asset.localhost/broken.png",
				0,
			);
			assert.equal(broken, null);
		} finally {
			globalThis.document = origDoc;
			globalThis.Image = origImage;
			clearAlphaMaskCache();
		}
	});
});
