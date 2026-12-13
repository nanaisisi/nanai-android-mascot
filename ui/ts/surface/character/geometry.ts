import {
	emit,
	getOverlayWindowOrigin,
	invoke,
	isOverlayIpcAvailable,
} from "../../core/tauri-helper.js";
import { isImagePixelTransparent } from "../interaction/alpha-hit-mask.js";
import { resolveContainedImageRect } from "../interaction/transparency.js";
import { readConfiguredAlphaThreshold } from "../interaction/window-hit-sync.js";

export interface PlainRect {
	left: number;
	top: number;
	width: number;
	height: number;
	naturalWidth?: number;
	naturalHeight?: number;
}

export function getImageRect(
	img:
		| {
				getBoundingClientRect?: () => Partial<PlainRect> | null;
				naturalWidth?: number;
				naturalHeight?: number;
		  }
		| null
		| undefined,
	root:
		| { getBoundingClientRect?: () => Partial<PlainRect> | null }
		| null
		| undefined,
): PlainRect {
	const naturalWidth = img?.naturalWidth || 0;
	const naturalHeight = img?.naturalHeight || 0;
	const imgRect = img?.getBoundingClientRect?.();
	if (
		imgRect &&
		typeof imgRect.width === "number" &&
		imgRect.width > 0 &&
		typeof imgRect.height === "number" &&
		imgRect.height > 0
	) {
		const rawBox = {
			left: imgRect.left ?? 0,
			top: imgRect.top ?? 0,
			width: imgRect.width,
			height: imgRect.height,
		};
		const resolved =
			naturalWidth > 0 && naturalHeight > 0
				? resolveContainedImageRect(
						rawBox,
						naturalWidth,
						naturalHeight,
						"bottom",
					)
				: rawBox;
		return {
			left: resolved.left,
			top: resolved.top,
			width: resolved.width,
			height: resolved.height,
			naturalWidth,
			naturalHeight,
		};
	}
	const rootRect = root?.getBoundingClientRect?.();
	if (
		rootRect &&
		typeof rootRect.width === "number" &&
		rootRect.width > 0 &&
		typeof rootRect.height === "number" &&
		rootRect.height > 0
	) {
		return {
			left: rootRect.left ?? 0,
			top: rootRect.top ?? 0,
			width: rootRect.width,
			height: rootRect.height,
			naturalWidth,
			naturalHeight,
		};
	}
	return {
		left: 0,
		top: 0,
		width: 200,
		height: 360,
		naturalWidth: 0,
		naturalHeight: 0,
	};
}

export function normalizeDevice(
	e:
		| {
				touches?: unknown;
				changedTouches?: unknown;
				pointerType?: string;
		  }
		| null
		| undefined,
): "touch" | "pen" | "mouse" {
	if (!e) return "mouse";
	if (e.pointerType === "pen") return "pen";
	if (
		e.touches ||
		e.changedTouches ||
		(e.pointerType && e.pointerType !== "mouse")
	) {
		return "touch";
	}
	return "mouse";
}

export function computeGestureAngle(
	startX: number,
	startY: number,
	endX: number,
	endY: number,
): number {
	const dx = endX - startX;
	const dy = endY - startY;
	if (dx === 0 && dy === 0) return 0;
	const deg = (Math.atan2(-dy, dx) * 180) / Math.PI;
	return Math.round(((deg % 360) + 360) % 360) % 360;
}

export {
	detectCircularGestureDirection,
	detectGestureDirection,
} from "../interaction/drag/gesture-geometry.js";

/**
 * surfaces.txt の cursor 値を CSS cursor 文字列へ変換する。
 */
export function mapSurfaceCursorToCss(
	rawCursor: string | undefined,
	resolveAssetUrl?: (path: string) => string,
): string {
	if (!rawCursor) return "pointer";
	const trimmed = rawCursor.trim();
	const lower = trimmed.toLowerCase();
	if (lower === "system:hand" || lower === "hand") return "pointer";
	if (lower === "system:arrow" || lower === "arrow") return "default";
	if (lower === "system:wait" || lower === "wait") return "wait";
	if (lower === "system:cross" || lower === "cross") return "crosshair";
	if (lower === "system:ibeam" || lower === "ibeam") return "text";
	if (lower === "system:no" || lower === "no") return "not-allowed";
	if (lower === "system:sizeall" || lower === "sizeall") return "move";
	if (lower === "system:help" || lower === "help") return "help";
	if (lower.startsWith("system:")) return "pointer";

	if (/\.(cur|ani|png|svg|ico)$/i.test(trimmed)) {
		if (resolveAssetUrl) {
			const resolved = resolveAssetUrl(trimmed);
			if (resolved) return `url("${resolved}"), pointer`;
		}
		if (/^(https?:|data:|asset:|tauri:)/i.test(trimmed)) {
			return `url("${trimmed}"), pointer`;
		}
	}
	return "pointer";
}

export function isTransparentPixel(
	img: HTMLImageElement,
	clientX: number,
	clientY: number,
) {
	return isImagePixelTransparent(img, clientX, clientY, {
		alignY: "bottom",
		threshold: readConfiguredAlphaThreshold(),
	});
}

export function openCharacterMenu(
	scopeId: number,
	screenX: number,
	screenY: number,
	clientX?: number,
	clientY?: number,
) {
	const origin = getOverlayWindowOrigin();
	const winX = origin.x;
	const winY = origin.y;

	const safeClientX = clientX ?? 100;
	const safeClientY = clientY ?? 100;

	let posX =
		screenX !== null && screenX !== undefined && screenX > 0
			? screenX
			: winX + safeClientX;
	let posY =
		screenY !== null && screenY !== undefined && screenY > 0
			? screenY
			: winY + safeClientY;

	if (isOverlayIpcAvailable()) {
		posX = winX + safeClientX;
		posY = winY + safeClientY;
	} else if (clientX !== undefined && clientX > 0 && winX > 0 && posX < winX) {
		posX = winX + clientX;
		posY = winY + safeClientY;
	}

	if (Number.isNaN(posX)) posX = winX + 100;
	if (Number.isNaN(posY)) posY = winY + 100;

	if (isOverlayIpcAvailable()) {
		void emit("menu-action", {
			action: "request-sync",
			payload: { scope: scopeId },
		}).catch(() => {});
	}

	void invoke("show_menu_window", {
		params: {
			x: posX,
			y: posY,
			scope: scopeId,
		},
	}).catch((err) => {
		console.warn("Failed to open character menu:", err);
	});
}
