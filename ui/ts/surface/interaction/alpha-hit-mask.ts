import { resolveContainedImageRect } from "../../core/events/mouse/collision.js";

export const DEFAULT_ALPHA_THRESHOLD = 0;

export type HitTestAlignY = "center" | "bottom";

export interface OpaqueBounds {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface AlphaMaskData {
	width: number;
	height: number;
	bits: Uint8Array;
	hash: number;
	opaqueBounds: OpaqueBounds | null;
	threshold: number;
}

export interface PixelTransparencyOptions {
	alignY?: HitTestAlignY;
	threshold?: number;
}

const MAX_ALPHA_MASK_CACHE_ENTRIES = 48;
const alphaMaskCache = new Map<string, AlphaMaskData>();
const pendingUrlMaskLoads = new Map<string, Promise<AlphaMaskData | null>>();

function touchCacheEntry(key: string, value: AlphaMaskData): void {
	if (alphaMaskCache.has(key)) {
		alphaMaskCache.delete(key);
	}
	alphaMaskCache.set(key, value);
	while (alphaMaskCache.size > MAX_ALPHA_MASK_CACHE_ENTRIES) {
		const oldestKey = alphaMaskCache.keys().next().value;
		if (oldestKey === undefined) break;
		alphaMaskCache.delete(oldestKey);
	}
}

export function clearAlphaMaskCache(): void {
	alphaMaskCache.clear();
	pendingUrlMaskLoads.clear();
}

export function normalizeAlphaThreshold(threshold?: number): number {
	if (typeof threshold !== "number" || !Number.isFinite(threshold)) {
		return DEFAULT_ALPHA_THRESHOLD;
	}
	return Math.max(0, Math.min(254, Math.floor(threshold)));
}

/**
 * RGBA ピクセル配列から 1-bit パック済み Alpha マスク、FNV-1a ハッシュ、不透明外接矩形を生成する
 */
export function buildAlphaMaskFromRgba(
	rgba: Uint8ClampedArray | Uint8Array | ArrayLike<number>,
	width: number,
	height: number,
	threshold: number = DEFAULT_ALPHA_THRESHOLD,
): AlphaMaskData {
	const safeW = Math.max(0, Math.floor(width));
	const safeH = Math.max(0, Math.floor(height));
	const safeThreshold = normalizeAlphaThreshold(threshold);
	const pixelCount = safeW * safeH;
	const byteLen = Math.ceil(pixelCount / 8);
	const bits = new Uint8Array(byteLen);

	if (pixelCount === 0 || rgba.length < pixelCount * 4) {
		return {
			width: safeW,
			height: safeH,
			bits,
			hash: 0x811c9dc5,
			opaqueBounds: null,
			threshold: safeThreshold,
		};
	}

	let minX = safeW;
	let minY = safeH;
	let maxX = -1;
	let maxY = -1;

	for (let y = 0; y < safeH; y++) {
		const rowPixelBase = y * safeW;
		const rowByteBase = rowPixelBase * 4;
		for (let x = 0; x < safeW; x++) {
			const alpha = rgba[rowByteBase + x * 4 + 3] ?? 0;
			if (alpha > safeThreshold) {
				const idx = rowPixelBase + x;
				bits[idx >> 3] |= 1 << (idx & 7);
				if (x < minX) minX = x;
				if (x > maxX) maxX = x;
				if (y < minY) minY = y;
				if (y > maxY) maxY = y;
			}
		}
	}

	let hash = 0x811c9dc5;
	for (let i = 0; i < bits.length; i++) {
		hash ^= bits[i];
		hash = Math.imul(hash, 0x01000193) >>> 0;
	}

	const opaqueBounds =
		maxX >= minX && maxY >= minY
			? {
					x: minX,
					y: minY,
					width: maxX - minX + 1,
					height: maxY - minY + 1,
				}
			: null;

	return {
		width: safeW,
		height: safeH,
		bits,
		hash: hash >>> 0,
		opaqueBounds,
		threshold: safeThreshold,
	};
}

export function isMaskPixelOpaque(
	mask: AlphaMaskData,
	x: number,
	y: number,
): boolean {
	if (
		x < 0 ||
		y < 0 ||
		x >= mask.width ||
		y >= mask.height ||
		mask.width <= 0 ||
		mask.height <= 0
	) {
		return false;
	}
	const idx = y * mask.width + x;
	const byte = mask.bits[idx >> 3] ?? 0;
	return (byte & (1 << (idx & 7))) !== 0;
}

export function resolveImageAlignY(
	img: HTMLElement | null,
	explicitAlignY?: HitTestAlignY,
): HitTestAlignY {
	if (explicitAlignY === "bottom" || explicitAlignY === "center") {
		return explicitAlignY;
	}
	if (img && typeof globalThis.getComputedStyle === "function") {
		try {
			const objectPos = globalThis
				.getComputedStyle(img)
				.objectPosition?.toLowerCase();
			if (objectPos?.includes("bottom")) {
				return "bottom";
			}
		} catch {
			// ignore getComputedStyle errors in mock/detached DOM
		}
	}
	return "center";
}

function getCacheKey(
	src: string,
	width: number,
	height: number,
	threshold: number,
): string {
	return `${src}|${width}x${height}|t=${threshold}`;
}

export function getOrBuildImageAlphaMask(
	img: HTMLImageElement | null,
	threshold: number = DEFAULT_ALPHA_THRESHOLD,
): AlphaMaskData | null {
	if (!img || (typeof img.tagName === "string" && img.tagName !== "IMG")) {
		return null;
	}
	const width = img.naturalWidth;
	const height = img.naturalHeight;
	if (!width || !height || width <= 0 || height <= 0) return null;
	const src = img.currentSrc || img.src || "";
	if (!src) return null;

	const safeThreshold = normalizeAlphaThreshold(threshold);
	const cacheKey = getCacheKey(src, width, height, safeThreshold);
	const cached = alphaMaskCache.get(cacheKey);
	if (cached) {
		touchCacheEntry(cacheKey, cached);
		return cached;
	}

	if (
		typeof document === "undefined" ||
		typeof document.createElement !== "function"
	) {
		return null;
	}
	try {
		const canvas = document.createElement("canvas");
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext?.("2d", { willReadFrequently: true });
		if (!ctx) return null;
		ctx.drawImage(img, 0, 0, width, height);
		const imageData = ctx.getImageData(0, 0, width, height);
		const data = imageData?.data;
		if (!data || data.length < width * height * 4) {
			return null;
		}
		const mask = buildAlphaMaskFromRgba(data, width, height, safeThreshold);
		touchCacheEntry(cacheKey, mask);
		return mask;
	} catch {
		return null;
	}
}

function checkSinglePixelTransparentFallback(
	img: HTMLImageElement,
	x: number,
	y: number,
	threshold: number,
): boolean {
	if (
		typeof document === "undefined" ||
		typeof document.createElement !== "function"
	) {
		return false;
	}
	try {
		const canvas = document.createElement("canvas");
		canvas.width = 1;
		canvas.height = 1;
		const ctx = canvas.getContext?.("2d", { willReadFrequently: true });
		if (!ctx) return false;
		ctx.drawImage(img, x, y, 1, 1, 0, 0, 1, 1);
		const data = ctx.getImageData(0, 0, 1, 1)?.data;
		if (!data || data.length < 4) return false;
		return (data[3] ?? 0) <= threshold;
	} catch {
		return false;
	}
}

/**
 * 画像の指定座標が透明ピクセルか判定する
 */
export function isImagePixelTransparent(
	img: HTMLElement | null,
	clientX: number,
	clientY: number,
	options?: PixelTransparencyOptions,
): boolean {
	if (!img || (typeof img.tagName === "string" && img.tagName !== "IMG")) {
		return false;
	}
	try {
		const htmlImg = img as HTMLImageElement;
		const naturalW = htmlImg.naturalWidth;
		const naturalH = htmlImg.naturalHeight;
		if (naturalW <= 0 || naturalH <= 0) return false;

		const rawRect = htmlImg.getBoundingClientRect();
		if (!rawRect.width || !rawRect.height) return true;

		const alignY = resolveImageAlignY(htmlImg, options?.alignY);
		const rect = resolveContainedImageRect(
			{
				left: rawRect.left ?? 0,
				top: rawRect.top ?? 0,
				width: rawRect.width,
				height: rawRect.height,
			},
			naturalW,
			naturalH,
			alignY,
		);

		const scaleX = naturalW / rect.width;
		const scaleY = naturalH / rect.height;
		const x = Math.floor((clientX - rect.left) * scaleX);
		const y = Math.floor((clientY - rect.top) * scaleY);

		if (x < 0 || y < 0 || x >= naturalW || y >= naturalH) {
			return true;
		}

		const safeThreshold = normalizeAlphaThreshold(options?.threshold);
		const cachedMask = getOrBuildImageAlphaMask(htmlImg, safeThreshold);
		if (cachedMask) {
			return !isMaskPixelOpaque(cachedMask, x, y);
		}
		return checkSinglePixelTransparentFallback(htmlImg, x, y, safeThreshold);
	} catch (e) {
		console.warn("Pixel transparency check failed:", e);
		return false;
	}
}

export function encodeAlphaMaskBase64(bits: Uint8Array): string {
	if (bits.length === 0) return "";
	if (typeof btoa !== "function") {
		if (typeof Buffer !== "undefined") {
			return Buffer.from(bits).toString("base64");
		}
		return "";
	}
	const CHUNK_SIZE = 0x8000;
	const parts: string[] = [];
	for (let i = 0; i < bits.length; i += CHUNK_SIZE) {
		const chunk = bits.subarray(i, Math.min(i + CHUNK_SIZE, bits.length));
		parts.push(String.fromCharCode(...chunk));
	}
	return btoa(parts.join(""));
}

export function buildAlphaMaskFromImageUrl(
	url: string,
	threshold: number = DEFAULT_ALPHA_THRESHOLD,
): Promise<AlphaMaskData | null> {
	if (!url || typeof Image !== "function") {
		return Promise.resolve(null);
	}
	const safeThreshold = normalizeAlphaThreshold(threshold);
	const cachePrefix = `${url}|`;
	for (const [key, entry] of alphaMaskCache.entries()) {
		if (key.startsWith(cachePrefix) && entry.threshold === safeThreshold) {
			touchCacheEntry(key, entry);
			return Promise.resolve(entry);
		}
	}

	const pendingKey = `${url}|t=${safeThreshold}`;
	const existing = pendingUrlMaskLoads.get(pendingKey);
	if (existing) return existing;

	const promise = new Promise<AlphaMaskData | null>((resolve) => {
		const loader = new Image();
		loader.onload = () => {
			pendingUrlMaskLoads.delete(pendingKey);
			resolve(getOrBuildImageAlphaMask(loader, safeThreshold));
		};
		loader.onerror = () => {
			pendingUrlMaskLoads.delete(pendingKey);
			resolve(null);
		};
		loader.src = url;
		if (loader.complete && loader.naturalWidth > 0) {
			pendingUrlMaskLoads.delete(pendingKey);
			resolve(getOrBuildImageAlphaMask(loader, safeThreshold));
		}
	});
	pendingUrlMaskLoads.set(pendingKey, promise);
	return promise;
}
