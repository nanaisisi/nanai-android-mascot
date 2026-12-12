/**
 * @file unified-layout.ts
 * @description 全キャラクターを単一オーバーレイウインドウに連結配置する純粋レイアウト計算
 */

export interface UnifiedLayoutOpaqueBounds {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface UnifiedLayoutInput {
	id: string | number;
	width: number;
	height: number;
	scale?: number;
	visible?: boolean;
	opaqueBounds?: UnifiedLayoutOpaqueBounds | null;
}

export interface UnifiedLayoutOptions {
	tightFit?: boolean;
}

export interface UnifiedLayoutItem {
	id: string | number;
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface UnifiedLayoutResult {
	width: number;
	height: number;
	items: UnifiedLayoutItem[];
}

export const UNIFIED_LAYOUT_DEFAULT_GAP = 8;

function safe(n: unknown, fallback: number): number {
	const v = Number(n);
	return Number.isFinite(v) && v > 0 ? v : fallback;
}

export function resolveCharacterEffectiveSize(
	input: UnifiedLayoutInput,
	tightFit = false,
): { width: number; height: number } {
	const s = safe(input.scale, 1);
	const baseW = safe(input.width, 0);
	const baseH = safe(input.height, 0);
	if (
		tightFit &&
		input.opaqueBounds &&
		Number.isFinite(input.opaqueBounds.width) &&
		Number.isFinite(input.opaqueBounds.height) &&
		input.opaqueBounds.width > 0 &&
		input.opaqueBounds.height > 0
	) {
		return {
			width: Math.round(input.opaqueBounds.width * s),
			height: Math.round(input.opaqueBounds.height * s),
		};
	}
	return {
		width: Math.round(baseW * s),
		height: Math.round(baseH * s),
	};
}

/**
 * 可視キャラを左から右へ並べ、下端揃えで配置する
 */
export function computeUnifiedLayout(
	characters: UnifiedLayoutInput[],
	gap: number = UNIFIED_LAYOUT_DEFAULT_GAP,
	options: UnifiedLayoutOptions = {},
): UnifiedLayoutResult {
	const g = Number.isFinite(gap) && gap >= 0 ? gap : UNIFIED_LAYOUT_DEFAULT_GAP;
	const tightFit = Boolean(options.tightFit);
	const sized = (Array.isArray(characters) ? characters : [])
		.filter((c) => c && c.visible !== false)
		.map((c) => {
			const eff = resolveCharacterEffectiveSize(c, tightFit);
			return {
				id: c.id,
				width: eff.width,
				height: eff.height,
			};
		})
		.filter((c) => c.width > 0 && c.height > 0);
	if (sized.length === 0) return { width: 0, height: 0, items: [] };
	const height = Math.max(...sized.map((c) => c.height));
	let x = 0;
	const items = sized.map((c) => {
		const item = { ...c, x, y: height - c.height };
		x += c.width + g;
		return item;
	});
	return { width: x - g, height, items };
}
