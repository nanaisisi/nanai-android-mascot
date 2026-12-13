/**
 * @file alignment.ts
 * @brief ukadoc / SSP 準拠のデスクトップ整列・吸着（alignmenttodesktop / alignmentondesktop / osuwari）共通エンジン
 */

import {
	getProfileState,
	removeProfileState,
	setProfileState,
} from "../../../core/app-settings.js";
import { emit, isTauriAvailable, listen } from "../../../core/tauri-helper.js";
import type { ResolvedMonitorWorkArea, SnapWindowRect } from "./snap.js";

export type AlignmentDirection =
	"bottom" | "top" | "left" | "right" | "free" | "osuwari";

export type OriginXAxis = "left" | "right" | "center" | "base" | "osuwari";
export type OriginYAxis = "top" | "bottom" | "center" | "base" | "osuwari";
export type TargetOriginXAxis = "left" | "right" | "center";
export type TargetOriginYAxis = "top" | "bottom" | "center";

export type OsuwariTargetSpec =
	| { type: "active" }
	| { type: "fix" }
	| { type: "title"; query: string }
	| { type: "hwnd"; value: number };

export interface OsuwariMargin {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

export interface OsuwariOptions {
	target: OsuwariTargetSpec;
	origin: { x: OriginXAxis; y: OriginYAxis };
	targetOrigin: { x: TargetOriginXAxis; y: TargetOriginYAxis } | null;
	x: number;
	y: number;
	interval: number;
	xmove: boolean;
	ymove: boolean;
	noclip: boolean;
	area: "workarea" | "desktop";
	side: "center" | "top" | "bottom" | "left" | "right";
	margin: OsuwariMargin;
	zorder: "front" | "back";
}

export interface AlignmentState {
	mode: AlignmentDirection;
	osuwari?: OsuwariOptions;
	dragRatioX?: number | null;
	dragRatioY?: number | null;
}

export type ParsedAlignmentSpec =
	| { type: "mode"; state: AlignmentState }
	| { type: "default" }
	| { type: "invalid" };

export interface AlignmentSurfacePoints {
	basePos?: { x: number; y: number } | null;
	osuwariPos?: { x: number; y: number } | null;
}

export interface AlignmentEnvironmentProvider {
	readonly platform: "windows" | "android" | "web";
	getWorkArea: (
		winX: number,
		winY: number,
		winWidth: number,
		winHeight: number,
	) => ResolvedMonitorWorkArea;
	getDesktopArea?: (
		winX: number,
		winY: number,
		winWidth: number,
		winHeight: number,
	) => ResolvedMonitorWorkArea;
	getAllMonitorsBounds?: () => SnapWindowRect | null;
	getTargetWindowRect?: (target: OsuwariTargetSpec) => SnapWindowRect | null;
}

const DEFAULT_OSUWARI_OPTIONS: OsuwariOptions = {
	target: { type: "active" },
	origin: { x: "osuwari", y: "osuwari" },
	targetOrigin: null,
	x: 0,
	y: 0,
	interval: 100,
	xmove: false,
	ymove: false,
	noclip: false,
	area: "workarea",
	side: "center",
	margin: { left: 0, top: 0, right: 0, bottom: 0 },
	zorder: "front",
};

function cloneDefaultOsuwariOptions(): OsuwariOptions {
	return {
		...DEFAULT_OSUWARI_OPTIONS,
		target: { ...DEFAULT_OSUWARI_OPTIONS.target },
		origin: { ...DEFAULT_OSUWARI_OPTIONS.origin },
		margin: { ...DEFAULT_OSUWARI_OPTIONS.margin },
	};
}

function parseOriginPair(
	raw: string,
	allowSurfacePoints: true,
): { x: OriginXAxis; y: OriginYAxis } | null;
function parseOriginPair(
	raw: string,
	allowSurfacePoints: false,
): { x: TargetOriginXAxis; y: TargetOriginYAxis } | null;
function parseOriginPair(
	raw: string,
	allowSurfacePoints: boolean,
): { x: OriginXAxis; y: OriginYAxis } | null {
	const v = raw.trim().toLowerCase();
	if (!v) return null;
	if (v === "tl") return { x: "left", y: "top" };
	if (v === "tr") return { x: "right", y: "top" };
	if (v === "bl") return { x: "left", y: "bottom" };
	if (v === "br") return { x: "right", y: "bottom" };

	const parts = v.split(".");
	if (parts.length === 1) {
		const single = parts[0];
		if (allowSurfacePoints && (single === "base" || single === "osuwari")) {
			return { x: single, y: single };
		}
		if (single === "left" || single === "right" || single === "center") {
			return { x: single, y: "top" };
		}
		return null;
	}
	if (parts.length !== 2) return null;
	const [px, py] = parts;
	const validX =
		px === "left" ||
		px === "right" ||
		px === "center" ||
		(allowSurfacePoints && (px === "base" || px === "osuwari"));
	const validY =
		py === "top" ||
		py === "bottom" ||
		py === "center" ||
		(allowSurfacePoints && (py === "base" || py === "osuwari"));
	if (!validX || !validY) return null;
	return { x: px as OriginXAxis, y: py as OriginYAxis };
}

function parseMargin(raw: string): OsuwariMargin | null {
	const parts = raw
		.trim()
		.split(/[_\s]+/)
		.filter(Boolean)
		.map((n) => Number.parseInt(n, 10));
	if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
		return null;
	}
	return {
		left: parts[0],
		top: parts[1],
		right: parts[2],
		bottom: parts[3],
	};
}

function parseBoolFlag(val: string | undefined): boolean {
	if (val === undefined) return true;
	const v = val.trim().toLowerCase();
	if (v === "false" || v === "0" || v === "no") return false;
	if (v === "true" || v === "1" || v === "yes" || v === "") return true;
	return true;
}

function applyOsuwariToken(opts: OsuwariOptions, token: string): void {
	if (!token?.startsWith("--")) return;
	const body = token.slice(2);
	const eqIdx = body.indexOf("=");
	const key = (eqIdx >= 0 ? body.slice(0, eqIdx) : body).toLowerCase();
	const val = eqIdx >= 0 ? body.slice(eqIdx + 1) : undefined;

	switch (key) {
		case "target": {
			if (!val) break;
			const v = val.trim();
			const vl = v.toLowerCase();
			if (vl === "active") opts.target = { type: "active" };
			else if (vl === "fix") opts.target = { type: "fix" };
			else if (v.startsWith("@") && v.length > 1) {
				opts.target = { type: "title", query: v.slice(1) };
			} else if (v.startsWith("#")) {
				const num = Number.parseInt(v.slice(1), 10);
				if (Number.isFinite(num)) {
					opts.target = { type: "hwnd", value: num };
				}
			}
			break;
		}
		case "origin": {
			if (!val) break;
			const parsed = parseOriginPair(val, true);
			if (parsed) opts.origin = parsed;
			break;
		}
		case "target-origin": {
			if (!val) break;
			const parsed = parseOriginPair(val, false);
			if (parsed) opts.targetOrigin = parsed;
			break;
		}
		case "x": {
			if (val === undefined) break;
			const n = Number.parseInt(val, 10);
			if (Number.isFinite(n)) opts.x = n;
			break;
		}
		case "y": {
			if (val === undefined) break;
			const n = Number.parseInt(val, 10);
			if (Number.isFinite(n)) opts.y = n;
			break;
		}
		case "interval": {
			if (val === undefined) break;
			const n = Number.parseInt(val, 10);
			if (Number.isFinite(n)) opts.interval = Math.max(10, n);
			break;
		}
		case "xmove":
			opts.xmove = parseBoolFlag(val);
			break;
		case "ymove":
			opts.ymove = parseBoolFlag(val);
			break;
		case "noclip":
			opts.noclip = parseBoolFlag(val);
			break;
		case "area": {
			const v = (val ?? "").trim().toLowerCase();
			if (v === "workarea" || v === "desktop") opts.area = v;
			break;
		}
		case "side": {
			const v = (val ?? "").trim().toLowerCase();
			if (
				v === "center" ||
				v === "top" ||
				v === "bottom" ||
				v === "left" ||
				v === "right"
			) {
				opts.side = v;
			}
			break;
		}
		case "margin": {
			if (!val) break;
			const parsed = parseMargin(val);
			if (parsed) opts.margin = parsed;
			break;
		}
		case "zorder": {
			const v = (val ?? "").trim().toLowerCase();
			if (v === "front" || v === "back") opts.zorder = v;
			break;
		}
		default:
			break;
	}
}

/**
 * alignmenttodesktop / alignmentondesktop / descript.txt 指定をパースする
 */
export function parseAlignmentSpec(
	raw: string | undefined | null,
): ParsedAlignmentSpec {
	const trimmed = (raw ?? "").trim();
	if (!trimmed) return { type: "invalid" };

	const tokens = trimmed.split(",").map((t) => t.trim());
	const head = (tokens[0] ?? "").toLowerCase();

	if (
		head === "bottom" ||
		head === "top" ||
		head === "left" ||
		head === "right" ||
		head === "free"
	) {
		return { type: "mode", state: { mode: head } };
	}
	if (head === "default") {
		return { type: "default" };
	}
	if (head !== "osuwari") {
		return { type: "invalid" };
	}

	const opts = cloneDefaultOsuwariOptions();
	for (let i = 1; i < tokens.length; i++) {
		applyOsuwariToken(opts, tokens[i] ?? "");
	}

	return {
		type: "mode",
		state: {
			mode: "osuwari",
			osuwari: opts,
			dragRatioX: null,
			dragRatioY: null,
		},
	};
}

/**
 * 内蔵 SAORI (Osuwari.dll 互換) 引数をパースする
 * - 既定の origin は `tl`、area は `desktop`
 * - `STOP` は `default`（descript.txt 設定）へ戻す
 * - `START` で 7 つめ以降の引数を省略した場合は前回の値を引き継ぐ
 */
export function parseOsuwariSaoriArgs(
	args: string[],
	prevOptions?: OsuwariOptions | null,
): ParsedAlignmentSpec {
	const cmd = (args[0] ?? "").trim().toUpperCase();
	if (cmd === "STOP") {
		return { type: "default" };
	}
	if (cmd !== "START") {
		return { type: "invalid" };
	}

	const opts: OsuwariOptions = prevOptions
		? {
				...prevOptions,
				target: { ...prevOptions.target },
				origin: { ...prevOptions.origin },
				targetOrigin: prevOptions.targetOrigin
					? { ...prevOptions.targetOrigin }
					: null,
				margin: { ...prevOptions.margin },
			}
		: {
				...cloneDefaultOsuwariOptions(),
				origin: { x: "left", y: "top" },
				area: "desktop",
			};

	// 引数 1..5: target, origin, x, y, interval (6番目以降はオプション)
	if (args[1] !== undefined && args[1].trim() !== "") {
		applyOsuwariToken(opts, `--target=${args[1].trim()}`);
	} else if (!prevOptions) {
		opts.target = { type: "active" };
	}
	if (args[2] !== undefined && args[2].trim() !== "") {
		applyOsuwariToken(opts, `--origin=${args[2].trim()}`);
	} else if (!prevOptions) {
		opts.origin = { x: "left", y: "top" };
	}
	if (args[3] !== undefined && args[3].trim() !== "") {
		applyOsuwariToken(opts, `--x=${args[3].trim()}`);
	} else if (!prevOptions) {
		opts.x = 0;
	}
	if (args[4] !== undefined && args[4].trim() !== "") {
		applyOsuwariToken(opts, `--y=${args[4].trim()}`);
	} else if (!prevOptions) {
		opts.y = 0;
	}
	if (args[5] !== undefined && args[5].trim() !== "") {
		applyOsuwariToken(opts, `--interval=${args[5].trim()}`);
	} else if (!prevOptions) {
		opts.interval = 100;
	}

	for (let i = 6; i < args.length; i++) {
		const raw = (args[i] ?? "").trim();
		if (!raw) continue;
		applyOsuwariToken(opts, raw.startsWith("--") ? raw : `--${raw}`);
	}

	return {
		type: "mode",
		state: {
			mode: "osuwari",
			osuwari: opts,
			dragRatioX: null,
			dragRatioY: null,
		},
	};
}

/**
 * 現在の整列モードにおけるドラッグ軸ロックを返す
 */
export function getAlignmentDragLock(
	state: AlignmentState | null | undefined,
): {
	lockX: boolean;
	lockY: boolean;
} {
	if (!state || state.mode === "free") {
		return { lockX: false, lockY: false };
	}
	if (state.mode === "top" || state.mode === "bottom") {
		return { lockX: false, lockY: true };
	}
	if (state.mode === "left" || state.mode === "right") {
		return { lockX: true, lockY: false };
	}
	// osuwari
	const opts = state.osuwari ?? DEFAULT_OSUWARI_OPTIONS;
	return {
		lockX: !opts.xmove,
		lockY: !opts.ymove,
	};
}

export function createVirtualAreaRect(
	baseArea: SnapWindowRect,
	side: OsuwariOptions["side"],
): SnapWindowRect {
	const THICKNESS = 100;
	switch (side) {
		case "top":
			return {
				x: baseArea.x,
				y: baseArea.y - THICKNESS,
				width: baseArea.width,
				height: THICKNESS,
			};
		case "bottom":
			return {
				x: baseArea.x,
				y: baseArea.y + baseArea.height,
				width: baseArea.width,
				height: THICKNESS,
			};
		case "left":
			return {
				x: baseArea.x - THICKNESS,
				y: baseArea.y,
				width: THICKNESS,
				height: baseArea.height,
			};
		case "right":
			return {
				x: baseArea.x + baseArea.width,
				y: baseArea.y,
				width: THICKNESS,
				height: baseArea.height,
			};
		default:
			return { ...baseArea };
	}
}

function resolveGhostOriginPoint(
	origin: OsuwariOptions["origin"],
	winWidth: number,
	winHeight: number,
	surfacePoints?: AlignmentSurfacePoints,
): { x: number; y: number } {
	const baseX = surfacePoints?.basePos?.x ?? winWidth / 2;
	const baseY = surfacePoints?.basePos?.y ?? winHeight;
	const osuwariX = surfacePoints?.osuwariPos?.x ?? baseX;
	const osuwariY = surfacePoints?.osuwariPos?.y ?? baseY;

	let ox = 0;
	if (origin.x === "right") ox = winWidth;
	else if (origin.x === "center") ox = winWidth / 2;
	else if (origin.x === "base") ox = baseX;
	else if (origin.x === "osuwari") ox = osuwariX;

	let oy = 0;
	if (origin.y === "bottom") oy = winHeight;
	else if (origin.y === "center") oy = winHeight / 2;
	else if (origin.y === "base") oy = baseY;
	else if (origin.y === "osuwari") oy = osuwariY;

	return { x: ox, y: oy };
}

function resolveTargetOriginPoint(
	targetRect: SnapWindowRect,
	origin: OsuwariOptions["origin"],
	targetOrigin: OsuwariOptions["targetOrigin"],
): { x: number; y: number } {
	const txMode: TargetOriginXAxis =
		targetOrigin?.x ??
		(origin.x === "left" || origin.x === "right" ? origin.x : "center");
	const tyMode: TargetOriginYAxis =
		targetOrigin?.y ??
		(origin.y === "top" || origin.y === "bottom" ? origin.y : "center");

	let tx = targetRect.x;
	if (txMode === "right") tx = targetRect.x + targetRect.width;
	else if (txMode === "center") tx = targetRect.x + targetRect.width / 2;

	let ty = targetRect.y;
	if (tyMode === "bottom") ty = targetRect.y + targetRect.height;
	else if (tyMode === "center") ty = targetRect.y + targetRect.height / 2;

	return { x: tx, y: ty };
}

function computeOsuwariAgainstRect(
	rect: SnapWindowRect,
	winWidth: number,
	winHeight: number,
	opts: OsuwariOptions,
	state: AlignmentState,
	surfacePoints?: AlignmentSurfacePoints,
): { x: number; y: number } {
	const ghostPt = resolveGhostOriginPoint(
		opts.origin,
		winWidth,
		winHeight,
		surfacePoints,
	);
	const targetPt = resolveTargetOriginPoint(
		rect,
		opts.origin,
		opts.targetOrigin,
	);

	let x = targetPt.x - ghostPt.x + opts.x;
	let y = targetPt.y - ghostPt.y + opts.y;

	if (
		opts.xmove &&
		typeof state.dragRatioX === "number" &&
		Number.isFinite(state.dragRatioX)
	) {
		const spanX = rect.width - winWidth;
		x = spanX <= 0 ? rect.x : rect.x + spanX * state.dragRatioX;
	}
	if (
		opts.ymove &&
		typeof state.dragRatioY === "number" &&
		Number.isFinite(state.dragRatioY)
	) {
		const spanY = rect.height - winHeight;
		y = spanY <= 0 ? rect.y : rect.y + spanY * state.dragRatioY;
	}

	return { x: Math.round(x), y: Math.round(y) };
}

function isOutOfBounds(
	x: number,
	y: number,
	winWidth: number,
	winHeight: number,
	bounds: SnapWindowRect,
	margin: OsuwariMargin,
): boolean {
	return (
		x < bounds.x - margin.left ||
		y < bounds.y - margin.top ||
		x + winWidth > bounds.x + bounds.width + margin.right ||
		y + winHeight > bounds.y + bounds.height + margin.bottom
	);
}

/**
 * 整列状態と環境プロバイダからウィンドウの配置先座標を算出する
 */
export function calculateAlignmentPosition(params: {
	state: AlignmentState;
	currentX: number;
	currentY: number;
	winWidth: number;
	winHeight: number;
	workArea: SnapWindowRect;
	desktopArea?: SnapWindowRect | null;
	allMonitorsBounds?: SnapWindowRect | null;
	targetRect?: SnapWindowRect | null;
	surfacePoints?: AlignmentSurfacePoints;
}): { x: number; y: number; activeRect: SnapWindowRect } {
	const {
		state,
		currentX,
		currentY,
		winWidth,
		winHeight,
		workArea,
		desktopArea,
		allMonitorsBounds,
		targetRect,
		surfacePoints,
	} = params;

	if (state.mode === "bottom") {
		return {
			x: Math.round(currentX),
			y: Math.round(workArea.y + workArea.height - winHeight),
			activeRect: workArea,
		};
	}
	if (state.mode === "top") {
		return {
			x: Math.round(currentX),
			y: Math.round(workArea.y),
			activeRect: workArea,
		};
	}
	if (state.mode === "left") {
		return {
			x: Math.round(workArea.x),
			y: Math.round(currentY),
			activeRect: workArea,
		};
	}
	if (state.mode === "right") {
		return {
			x: Math.round(workArea.x + workArea.width - winWidth),
			y: Math.round(currentY),
			activeRect: workArea,
		};
	}
	if (state.mode === "free") {
		return {
			x: Math.round(currentX),
			y: Math.round(currentY),
			activeRect: workArea,
		};
	}

	const opts = state.osuwari ?? DEFAULT_OSUWARI_OPTIONS;
	const baseArea =
		opts.area === "desktop" && desktopArea ? desktopArea : workArea;
	const fallbackRect = createVirtualAreaRect(baseArea, opts.side);

	const usingTarget = opts.target.type !== "fix" && Boolean(targetRect);
	const initialRect = usingTarget && targetRect ? targetRect : fallbackRect;

	const pos = computeOsuwariAgainstRect(
		initialRect,
		winWidth,
		winHeight,
		opts,
		state,
		surfacePoints,
	);

	if (usingTarget && !opts.noclip) {
		const clipBounds = allMonitorsBounds ?? desktopArea ?? workArea;
		if (
			isOutOfBounds(pos.x, pos.y, winWidth, winHeight, clipBounds, opts.margin)
		) {
			const fbPos = computeOsuwariAgainstRect(
				fallbackRect,
				winWidth,
				winHeight,
				opts,
				state,
				surfacePoints,
			);
			return { ...fbPos, activeRect: fallbackRect };
		}
	}

	return { ...pos, activeRect: initialRect };
}

/**
 * ドラッグ中の座標に対して整列ロック（軸固定・osuwari 範囲クランプ）を適用する
 */
export function applyAlignmentDragConstraint(params: {
	state: AlignmentState | null | undefined;
	rawX: number;
	rawY: number;
	winWidth: number;
	winHeight: number;
	workArea: SnapWindowRect;
	desktopArea?: SnapWindowRect | null;
	allMonitorsBounds?: SnapWindowRect | null;
	targetRect?: SnapWindowRect | null;
	surfacePoints?: AlignmentSurfacePoints;
}): {
	x: number;
	y: number;
	lockX: boolean;
	lockY: boolean;
	activeRect: SnapWindowRect;
} {
	const { state, rawX, rawY, winWidth, winHeight, workArea } = params;
	const lock = getAlignmentDragLock(state);
	if (!state || state.mode === "free") {
		return {
			x: rawX,
			y: rawY,
			lockX: false,
			lockY: false,
			activeRect: workArea,
		};
	}

	const aligned = calculateAlignmentPosition({
		state,
		currentX: rawX,
		currentY: rawY,
		winWidth,
		winHeight,
		workArea,
		desktopArea: params.desktopArea,
		allMonitorsBounds: params.allMonitorsBounds,
		targetRect: params.targetRect,
		surfacePoints: params.surfacePoints,
	});

	if (state.mode !== "osuwari") {
		return {
			x: lock.lockX ? aligned.x : rawX,
			y: lock.lockY ? aligned.y : rawY,
			lockX: lock.lockX,
			lockY: lock.lockY,
			activeRect: aligned.activeRect,
		};
	}

	const rect = aligned.activeRect;
	let outX = aligned.x;
	let outY = aligned.y;
	if (!lock.lockX) {
		const maxX = rect.x + Math.max(0, rect.width - winWidth);
		outX = Math.max(rect.x, Math.min(maxX, Math.round(rawX)));
	}
	if (!lock.lockY) {
		const maxY = rect.y + Math.max(0, rect.height - winHeight);
		outY = Math.max(rect.y, Math.min(maxY, Math.round(rawY)));
	}

	return {
		x: outX,
		y: outY,
		lockX: lock.lockX,
		lockY: lock.lockY,
		activeRect: rect,
	};
}

/**
 * ドラッグ終了時に osuwari の移動比率（0〜1）を更新する
 */
export function updateOsuwariDragRatio(
	state: AlignmentState,
	x: number,
	y: number,
	winWidth: number,
	winHeight: number,
	activeRect: SnapWindowRect,
): AlignmentState {
	if (state.mode !== "osuwari") return state;
	const opts = state.osuwari ?? DEFAULT_OSUWARI_OPTIONS;
	let nextRatioX = state.dragRatioX ?? null;
	let nextRatioY = state.dragRatioY ?? null;

	if (opts.xmove) {
		const spanX = activeRect.width - winWidth;
		if (spanX > 0) {
			nextRatioX = Math.max(0, Math.min(1, (x - activeRect.x) / spanX));
		}
	}
	if (opts.ymove) {
		const spanY = activeRect.height - winHeight;
		if (spanY > 0) {
			nextRatioY = Math.max(0, Math.min(1, (y - activeRect.y) / spanY));
		}
	}

	return {
		...state,
		dragRatioX: nextRatioX,
		dragRatioY: nextRatioY,
	};
}

/**
 * スコープごとの整列状態ストア（別ウィンドウ間同期のため profile state にも保存）
 */
const scopeAlignmentStates = new Map<number, AlignmentState>();
const scopeTargetRects = new Map<number, SnapWindowRect>();
const scopeDraggingFlags = new Set<number>();
const ALIGNMENT_STATE_STORAGE_PREFIX = "nanai_alignment_state_";
let alignmentSyncListening = false;

export function ensureAlignmentStateSyncListener(scopeId?: number): void {
	if (!isTauriAvailable()) return;
	if (!alignmentSyncListening) {
		alignmentSyncListening = true;
		void Promise.resolve(
			listen("alignment-state-changed", (event: unknown) => {
				const payload = (
					event as {
						payload?: { scopeId?: number; state?: AlignmentState | null };
					}
				)?.payload;
				if (!payload || typeof payload.scopeId !== "number") return;
				if (!payload.state) {
					scopeAlignmentStates.delete(payload.scopeId);
				} else {
					scopeAlignmentStates.set(payload.scopeId, payload.state);
				}
			}),
		).catch(() => {});
	}
	if (typeof scopeId === "number" && !scopeAlignmentStates.has(scopeId)) {
		void emit("request-alignment-state", { scopeId }).catch(() => {});
	}
}

export function setScopeAlignmentDragging(
	scopeId: number,
	dragging: boolean,
): void {
	if (dragging) {
		scopeDraggingFlags.add(scopeId);
	} else {
		scopeDraggingFlags.delete(scopeId);
	}
}

export function isScopeAlignmentDragging(scopeId = 0): boolean {
	return scopeDraggingFlags.has(scopeId);
}

export function setScopeAlignmentTargetRect(
	scopeId: number,
	rect: SnapWindowRect | null,
): void {
	if (!rect) {
		scopeTargetRects.delete(scopeId);
		return;
	}
	scopeTargetRects.set(scopeId, rect);
}

export function getScopeAlignmentTargetRect(
	scopeId = 0,
): SnapWindowRect | null {
	return scopeTargetRects.get(scopeId) ?? null;
}

export function getScopeAlignmentState(scopeId = 0): AlignmentState | null {
	ensureAlignmentStateSyncListener();
	const cached = scopeAlignmentStates.get(scopeId);
	if (cached) return cached;
	try {
		const raw = getProfileState(`${ALIGNMENT_STATE_STORAGE_PREFIX}${scopeId}`);
		if (raw) {
			const parsed = JSON.parse(raw) as AlignmentState;
			if (parsed && typeof parsed.mode === "string") {
				scopeAlignmentStates.set(scopeId, parsed);
				return parsed;
			}
		}
	} catch {}
	return null;
}

export function setScopeAlignmentState(
	scopeId: number,
	state: AlignmentState | null,
): void {
	ensureAlignmentStateSyncListener();
	if (!state) {
		scopeAlignmentStates.delete(scopeId);
		try {
			removeProfileState(`${ALIGNMENT_STATE_STORAGE_PREFIX}${scopeId}`);
		} catch {}
		if (isTauriAvailable()) {
			void emit("alignment-state-changed", { scopeId, state: null }).catch(
				() => {},
			);
		}
		return;
	}
	scopeAlignmentStates.set(scopeId, state);
	try {
		setProfileState(
			`${ALIGNMENT_STATE_STORAGE_PREFIX}${scopeId}`,
			JSON.stringify(state),
		);
	} catch {}
	if (isTauriAvailable()) {
		void emit("alignment-state-changed", { scopeId, state }).catch(() => {});
	}
}

export function clearAllScopeAlignmentStates(): void {
	for (const scopeId of scopeAlignmentStates.keys()) {
		try {
			removeProfileState(`${ALIGNMENT_STATE_STORAGE_PREFIX}${scopeId}`);
		} catch {}
	}
	scopeAlignmentStates.clear();
}
