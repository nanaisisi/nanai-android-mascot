import { getProfileSetting } from "../../core/app-settings.js";
import { resolveContainedImageRect } from "../../core/events/mouse/collision.js";
import {
	invoke,
	isOverlayIpcAvailable,
	isOverlayWindow,
	isTauriAvailable,
} from "../../core/tauri-helper.js";
import {
	type AlphaMaskData,
	DEFAULT_ALPHA_THRESHOLD,
	encodeAlphaMaskBase64,
	getOrBuildImageAlphaMask,
	type HitTestAlignY,
	normalizeAlphaThreshold,
	resolveImageAlignY,
} from "./alpha-hit-mask.js";

export interface LogicalRect {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface UpdateWindowHitMaskPayload {
	windowLabel?: string;
	maskWidth: number;
	maskHeight: number;
	maskBase64: string;
	maskHash: number;
	containedRect: LogicalRect;
	protectedRects: LogicalRect[];
	enabled: boolean;
}

export interface SyncCharacterHitMaskOptions {
	alignY?: HitTestAlignY;
	threshold?: number;
	protectedElements?: Array<HTMLElement | null | undefined>;
	enabled?: boolean;
}

export interface SyncBalloonHitMaskOptions {
	mask: AlphaMaskData | null;
	containedRect: LogicalRect;
	protectedRects?: LogicalRect[];
	enabled: boolean;
}

let lastSyncSignature: string | null = null;
let syncInFlight = false;
let pendingPayload: UpdateWindowHitMaskPayload | null = null;
let lastLockState: boolean | null = null;

function canUseDesktopHitSync(): boolean {
	return isTauriAvailable() && !isOverlayWindow() && !isOverlayIpcAvailable();
}

export function readConfiguredAlphaThreshold(): number {
	try {
		const raw = getProfileSetting<number | string>("hitTestAlphaThreshold");
		if (raw !== undefined && raw !== null && raw !== "") {
			const parsed = Number(raw);
			if (Number.isFinite(parsed)) {
				return normalizeAlphaThreshold(parsed);
			}
		}
		if (typeof globalThis.localStorage !== "undefined") {
			const stored = globalThis.localStorage.getItem("hitTestAlphaThreshold");
			if (stored !== null && stored !== "") {
				const parsed = Number(stored);
				if (Number.isFinite(parsed)) {
					return normalizeAlphaThreshold(parsed);
				}
			}
		}
	} catch {
		// ignore storage access failures in headless/restricted environments
	}
	return DEFAULT_ALPHA_THRESHOLD;
}

export function isElementVisibleForHitTest(
	el: HTMLElement | null | undefined,
): el is HTMLElement {
	if (!el || typeof el.getBoundingClientRect !== "function") return false;
	if (el.style?.display === "none" || el.style?.visibility === "hidden") {
		return false;
	}
	if (typeof globalThis.getComputedStyle === "function") {
		try {
			const cs = globalThis.getComputedStyle(el);
			if (cs.display === "none" || cs.visibility === "hidden") {
				return false;
			}
		} catch {
			// ignore
		}
	}
	const rect = el.getBoundingClientRect();
	return rect.width > 0 && rect.height > 0;
}

export function collectVisibleElementRects(
	root: ParentNode | null | undefined,
	selectors: string[],
	extraElements: Array<HTMLElement | null | undefined> = [],
): LogicalRect[] {
	const rects: LogicalRect[] = [];
	const seen = new Set<HTMLElement>();

	const pushElement = (el: HTMLElement | null | undefined) => {
		if (!isElementVisibleForHitTest(el) || seen.has(el)) return;
		seen.add(el);
		const r = el.getBoundingClientRect();
		rects.push({
			x: r.left,
			y: r.top,
			width: r.width,
			height: r.height,
		});
	};

	if (root && typeof root.querySelectorAll === "function") {
		for (const selector of selectors) {
			try {
				const nodes = root.querySelectorAll(selector);
				for (const node of nodes) {
					pushElement(node as HTMLElement);
				}
			} catch {
				// ignore invalid selector
			}
		}
	}

	for (const extra of extraElements) {
		pushElement(extra);
	}

	return rects;
}

function buildPayloadSignature(payload: UpdateWindowHitMaskPayload): string {
	const cr = payload.containedRect;
	const rectsKey = payload.protectedRects
		.map(
			(r) =>
				`${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`,
		)
		.join(";");
	return `${payload.enabled ? 1 : 0}|${payload.maskWidth}x${payload.maskHeight}|${payload.maskHash}|${cr.x.toFixed(1)},${cr.y.toFixed(1)},${cr.width.toFixed(1)},${cr.height.toFixed(1)}|${rectsKey}`;
}

async function flushHitMaskPayload(
	payload: UpdateWindowHitMaskPayload,
): Promise<void> {
	if (!canUseDesktopHitSync()) return;
	const sig = buildPayloadSignature(payload);
	if (sig === lastSyncSignature) return;

	if (syncInFlight) {
		pendingPayload = payload;
		return;
	}

	syncInFlight = true;
	try {
		await invoke("update_window_hit_mask", { params: payload });
		lastSyncSignature = sig;
	} catch {
		// ignore in mock/unsupported environments
	} finally {
		syncInFlight = false;
		if (pendingPayload) {
			const next = pendingPayload;
			pendingPayload = null;
			void flushHitMaskPayload(next);
		}
	}
}

export async function syncCharacterHitMask(
	img: HTMLImageElement | null,
	options: SyncCharacterHitMaskOptions = {},
): Promise<void> {
	if (!canUseDesktopHitSync() || !img) return;
	const rect = img.getBoundingClientRect();
	if (!rect.width || !rect.height || !img.naturalWidth || !img.naturalHeight) {
		return;
	}

	const threshold = normalizeAlphaThreshold(options.threshold);
	const mask = getOrBuildImageAlphaMask(img, threshold);
	if (!mask) return;

	const alignY = resolveImageAlignY(img, options.alignY);
	const contained = resolveContainedImageRect(
		{
			left: rect.left ?? 0,
			top: rect.top ?? 0,
			width: rect.width,
			height: rect.height,
		},
		img.naturalWidth,
		img.naturalHeight,
		alignY,
	);

	const protectedRects = collectVisibleElementRects(
		null,
		[],
		options.protectedElements ?? [],
	);

	await flushHitMaskPayload({
		maskWidth: mask.width,
		maskHeight: mask.height,
		maskBase64: encodeAlphaMaskBase64(mask.bits),
		maskHash: mask.hash,
		containedRect: {
			x: contained.left,
			y: contained.top,
			width: contained.width,
			height: contained.height,
		},
		protectedRects,
		enabled: options.enabled ?? true,
	});
}

export async function syncBalloonHitMask(
	options: SyncBalloonHitMaskOptions,
): Promise<void> {
	if (!canUseDesktopHitSync()) return;
	const mask = options.mask;
	await flushHitMaskPayload({
		maskWidth: mask?.width ?? 0,
		maskHeight: mask?.height ?? 0,
		maskBase64: mask ? encodeAlphaMaskBase64(mask.bits) : "",
		maskHash: mask?.hash ?? 0,
		containedRect: options.containedRect,
		protectedRects: options.protectedRects ?? [],
		enabled: options.enabled && Boolean(mask),
	});
}

export async function setWindowHitLock(locked: boolean): Promise<void> {
	if (!canUseDesktopHitSync()) return;
	if (lastLockState === locked) return;
	lastLockState = locked;
	try {
		await invoke("set_window_hit_lock", { locked });
	} catch {
		// ignore
	}
}

export function resetWindowHitSyncState(): void {
	lastSyncSignature = null;
	syncInFlight = false;
	pendingPayload = null;
	lastLockState = null;
}

export async function clearWindowHitMask(): Promise<void> {
	if (!canUseDesktopHitSync()) return;
	lastSyncSignature = null;
	pendingPayload = null;
	lastLockState = null;
	try {
		await invoke("clear_window_hit_mask");
	} catch {
		// ignore
	}
}
