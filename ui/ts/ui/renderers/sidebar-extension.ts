/**
 * @file sidebar-extension.ts
 * @brief オーナードローメニューのサイドバー配置・繰り返し・端ピクセル延長ヘルパー (UKADOC準拠)
 */

export interface SidebarAlignmentStyle {
	position: "left top" | "left center" | "left bottom";
	repeat: "repeat-y" | "no-repeat";
	edge: "top" | "bottom";
}

/**
 * `menu.sidebar.alignment` (既定値: `bottom`) から CSS position / repeat / 延長端を解決する
 */
export function resolveSidebarAlignment(
	alignment?: string,
): SidebarAlignmentStyle {
	const raw = String(alignment || "bottom").toLowerCase();
	const repeat =
		raw.includes("repeat-y") || raw.includes("repeat")
			? "repeat-y"
			: "no-repeat";
	if (raw.includes("top")) {
		// 上端寄せ時は画像の下端 1px を下方向へ延長する
		return { position: "left top", repeat, edge: "bottom" };
	}
	if (raw.includes("center")) {
		return { position: "left center", repeat, edge: "top" };
	}
	// 下端寄せ（UKADOC 既定値）時は画像の上端 1px を上方向へ延長する
	return { position: "left bottom", repeat, edge: "top" };
}

const edgeDataUrlCache = new Map<string, string | null>();

/**
 * サイドバー画像の端 1px 行を抽出し、メニュー高さ超過時の延長背景用 Data URL を生成する
 */
export function extractSidebarEdgeDataUrl(
	img: HTMLImageElement | null | undefined,
	edge: "top" | "bottom",
): string | null {
	if (!img || img.naturalWidth <= 0 || img.naturalHeight <= 0) return null;
	if (typeof document === "undefined") return null;
	try {
		const canvas = document.createElement("canvas");
		canvas.width = img.naturalWidth;
		canvas.height = 1;
		const ctx = canvas.getContext("2d");
		if (!ctx) return null;
		const srcY = edge === "bottom" ? img.naturalHeight - 1 : 0;
		ctx.drawImage(img, 0, srcY, img.naturalWidth, 1, 0, 0, img.naturalWidth, 1);
		return canvas.toDataURL("image/png");
	} catch (_e) {
		return null;
	}
}

/**
 * サイドバー端 1px 行を解決する（Tauri asset:// 等のクロスオリジン画像は crossOrigin="anonymous" で再取得）
 */
export function resolveSidebarEdgeDataUrl(
	img: HTMLImageElement | null | undefined,
	url: string | null | undefined,
	edge: "top" | "bottom",
	onResolved: (edgeUrl: string | null) => void,
): void {
	if (!url) {
		onResolved(null);
		return;
	}
	const cacheKey = `${url}#${edge}`;
	if (edgeDataUrlCache.has(cacheKey)) {
		onResolved(edgeDataUrlCache.get(cacheKey) ?? null);
		return;
	}
	const syncResult = extractSidebarEdgeDataUrl(img, edge);
	if (syncResult) {
		edgeDataUrlCache.set(cacheKey, syncResult);
		onResolved(syncResult);
		return;
	}
	if (typeof Image === "undefined" || url.startsWith("data:")) {
		onResolved(null);
		return;
	}
	const corsImg = new Image();
	corsImg.crossOrigin = "anonymous";
	corsImg.onload = () => {
		const res = extractSidebarEdgeDataUrl(corsImg, edge);
		edgeDataUrlCache.set(cacheKey, res);
		onResolved(res);
	};
	corsImg.onerror = () => {
		edgeDataUrlCache.set(cacheKey, null);
		onResolved(null);
	};
	corsImg.src = url;
}
