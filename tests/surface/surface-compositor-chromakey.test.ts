import { afterEach, describe, expect, it, vi } from "vitest";
import { wasmBridge } from "../../ui/ts/core/wasm-bridge";
import { processChromaKey } from "../../ui/ts/surface/surface-compositor";

function createCanvasMockEnv(
	pixelsBySrc: Record<string, Uint8ClampedArray>,
	width = 2,
	height = 1,
) {
	const writtenPixels: Uint8ClampedArray[] = [];
	const origImage = globalThis.Image;
	const origDocument = globalThis.document;

	globalThis.Image = class {
		naturalWidth = width;
		naturalHeight = height;
		onload?: () => void;
		private _src = "";
		set src(value: string) {
			this._src = value;
			queueMicrotask(() => this.onload?.());
		}
		get src() {
			return this._src;
		}
	} as unknown as typeof Image;

	globalThis.document = {
		createElement(tag: string) {
			if (tag !== "canvas") return {};
			let drawnSrc = "";
			return {
				width: 0,
				height: 0,
				toDataURL: () => "data:image/png;base64,processed",
				getContext() {
					return {
						drawImage(img: { src: string }) {
							drawnSrc = img.src;
						},
						getImageData() {
							const source = pixelsBySrc[drawnSrc] ?? new Uint8ClampedArray();
							return { data: new Uint8ClampedArray(source) };
						},
						putImageData(imgData: { data: Uint8ClampedArray }) {
							writtenPixels.push(new Uint8ClampedArray(imgData.data));
						},
					};
				},
			};
		},
	} as unknown as Document;

	return {
		writtenPixels,
		restore() {
			globalThis.Image = origImage;
			globalThis.document = origDocument;
		},
	};
}

describe("processChromaKey chroma-key transparency unit tests", () => {
	let restoreEnv: (() => void) | null = null;

	afterEach(() => {
		restoreEnv?.();
		restoreEnv = null;
		vi.restoreAllMocks();
	});

	it("returns empty string or original image if imageSrc is invalid or empty", async () => {
		expect(await processChromaKey("")).toBe("");
		expect(await processChromaKey(null as unknown as string)).toBe("");
	});

	it("returns original image in non-DOM environment without throwing", async () => {
		const result = await processChromaKey("data:image/png;base64,mock");
		expect(result).toBe("data:image/png;base64,mock");
	});

	it("uses cache if available", async () => {
		const cache = new Map<string, string>();
		cache.set("test_key__false_false", "cached_result");
		const res = await processChromaKey("test_key", null, cache);
		expect(res).toBe("cached_result");
	});

	it("applies PNA alpha without chroma-keying green or corner pixels in JS fallback", async () => {
		vi.spyOn(wasmBridge, "processChromaKey").mockReturnValue(false);
		const env = createCanvasMockEnv({
			"img.bmp": new Uint8ClampedArray([0, 255, 0, 255, 0, 255, 0, 255]),
			"img.pna": new Uint8ClampedArray([
				128, 128, 128, 255, 255, 255, 255, 255,
			]),
		});
		restoreEnv = env.restore;

		const res = await processChromaKey("img.bmp", "img.pna", undefined, {
			paintTransparentRegionBlack: true,
		});
		expect(res).toBe("data:image/png;base64,processed");
		expect(Array.from(env.writtenPixels[0])).toEqual([
			0, 255, 0, 128, 0, 255, 0, 255,
		]);
	});

	it("skips chroma-keying when image already has transparent pixels in JS fallback", async () => {
		vi.spyOn(wasmBridge, "processChromaKey").mockReturnValue(false);
		const env = createCanvasMockEnv({
			"rgba.png": new Uint8ClampedArray([255, 0, 255, 0, 0, 255, 0, 255]),
		});
		restoreEnv = env.restore;

		await processChromaKey("rgba.png");
		expect(Array.from(env.writtenPixels[0])).toEqual([
			255, 0, 255, 0, 0, 255, 0, 255,
		]);
	});

	it("skips chroma-keying when useSelfAlpha is true", async () => {
		vi.spyOn(wasmBridge, "processChromaKey").mockReturnValue(false);
		const env = createCanvasMockEnv({
			"opaque.png": new Uint8ClampedArray([0, 255, 0, 255, 0, 255, 0, 255]),
		});
		restoreEnv = env.restore;

		await processChromaKey("opaque.png", null, undefined, {
			useSelfAlpha: true,
		});
		expect(Array.from(env.writtenPixels[0])).toEqual([
			0, 255, 0, 255, 0, 255, 0, 255,
		]);
	});

	it("keys out top-left corner color without keying out green or top-right pixels when corner is non-green", async () => {
		vi.spyOn(wasmBridge, "processChromaKey").mockReturnValue(false);
		const env = createCanvasMockEnv({
			"magenta_bg.bmp": new Uint8ClampedArray([
				255, 0, 255, 255, 0, 255, 0, 255,
			]),
		});
		restoreEnv = env.restore;

		await processChromaKey("magenta_bg.bmp");
		expect(Array.from(env.writtenPixels[0])).toEqual([
			255, 0, 255, 0, 0, 255, 0, 255,
		]);
	});

	it("keys out pure green background with tolerance when top-left corner is pure green", async () => {
		vi.spyOn(wasmBridge, "processChromaKey").mockReturnValue(false);
		const env = createCanvasMockEnv(
			{
				"green_bg.bmp": new Uint8ClampedArray([
					0, 255, 0, 255, 10, 240, 10, 255, 200, 50, 50, 255,
				]),
			},
			3,
			1,
		);
		restoreEnv = env.restore;

		await processChromaKey("green_bg.bmp");
		expect(Array.from(env.writtenPixels[0])).toEqual([
			0, 255, 0, 0, 10, 240, 10, 0, 200, 50, 50, 255,
		]);
	});
});
