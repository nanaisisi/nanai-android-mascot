const SYSTEM_CURSOR_MAP: Record<string, string> = {
	"system:hand": "pointer",
	hand: "pointer",
	"system:finger": "pointer",
	finger: "pointer",
	"system:touch": "pointer",
	touch: "pointer",
	"system:grip": "grab",
	grip: "grab",
	"system:grab": "grab",
	grab: "grab",
	"system:grabbing": "grabbing",
	grabbing: "grabbing",
	"system:arrow": "default",
	arrow: "default",
	"system:wait": "wait",
	wait: "wait",
	"system:cross": "crosshair",
	cross: "crosshair",
	"system:ibeam": "text",
	ibeam: "text",
	"system:no": "not-allowed",
	no: "not-allowed",
	"system:sizeall": "move",
	sizeall: "move",
	"system:help": "help",
	help: "help",
};

/**
 * 当たり判定部位名に対するデフォルト CSS cursor 文字列を返す。
 * エミリー系などの慣習に合わせ、Bust は掴む (grab)、その他部位はつつく (pointer) を返す。
 */
export function defaultCursorForCollisionPart(
	partName: string | undefined,
	emptyFallback = "default",
): string {
	const normalized = partName?.trim().toLowerCase() ?? "";
	if (!normalized) return emptyFallback;
	return normalized === "bust" ? "grab" : "pointer";
}

/**
 * surfaces.txt の cursor 値を CSS cursor 文字列へ変換する。
 */
export function mapSurfaceCursorToCss(
	rawCursor: string | undefined,
	resolveAssetUrl?: (path: string) => string,
	partName?: string,
): string {
	const fallback =
		partName !== undefined
			? defaultCursorForCollisionPart(partName, "pointer")
			: "pointer";
	const trimmed = rawCursor?.trim() ?? "";
	if (!trimmed) return fallback;

	const lower = trimmed.toLowerCase();
	const mapped = SYSTEM_CURSOR_MAP[lower];
	if (mapped) return mapped;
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
	return fallback;
}
