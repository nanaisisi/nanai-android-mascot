import {
	availableMonitors,
	currentMonitor,
	getAllWindows,
	getCurrentWindow,
	primaryMonitor,
} from "@tauri-apps/api/window";
import {
	getCurrentWindowPosition,
	invoke,
	isTauriAvailable,
} from "../../core/tauri-helper.js";
import {
	applyAlignmentDragConstraint,
	getScopeAlignmentState,
	getScopeAlignmentTargetRect,
	setScopeAlignmentState,
	updateOsuwariDragRatio,
} from "../interaction/drag/alignment.js";
import {
	calculateCharacterSnap,
	computeOpaqueImageBounds,
	type MonitorLike,
	pickMonitorWorkArea,
	type ResolvedMonitorWorkArea,
	resolveOtherCharacterSnapRect,
	type SnapResult,
	type SnapWindowRect,
	saveCharacterBoundsForSnap,
} from "../interaction/drag/snap.js";
import { getImageRect } from "./geometry.js";

export interface DragSnapContext {
	winWidth: number;
	winHeight: number;
	monitors: MonitorLike[];
	otherWindows: SnapWindowRect[];
}

export function getFallbackWorkArea(): ResolvedMonitorWorkArea {
	const scr = globalThis.screen as
		| {
				availLeft?: number;
				availTop?: number;
				availWidth?: number;
				availHeight?: number;
				width?: number;
				height?: number;
		  }
		| undefined;
	const dpr =
		typeof globalThis.devicePixelRatio === "number" &&
		Number.isFinite(globalThis.devicePixelRatio) &&
		globalThis.devicePixelRatio > 0
			? globalThis.devicePixelRatio
			: 1;
	const availW = scr?.availWidth ?? scr?.width ?? globalThis.innerWidth ?? 1920;
	const availH =
		scr?.availHeight ?? scr?.height ?? globalThis.innerHeight ?? 1080;
	return {
		x: Math.round((scr?.availLeft ?? 0) * dpr),
		y: Math.round((scr?.availTop ?? 0) * dpr),
		width: Math.max(1, Math.round(availW * dpr)),
		height: Math.max(1, Math.round(availH * dpr)),
		scaleFactor: dpr,
	};
}

export function getFallbackWindowSize(
	img: HTMLImageElement | null,
	root: HTMLElement | null,
	lastNaturalWidth: number,
	lastNaturalHeight: number,
	currentScale: number,
	scaleFactor = 1,
) {
	const rect = getImageRect(img, root);
	const logicalW =
		lastNaturalWidth > 0
			? Math.max(32, Math.ceil(lastNaturalWidth * currentScale))
			: Math.max(32, rect.width || 200);
	const logicalH =
		lastNaturalHeight > 0
			? Math.max(32, Math.ceil(lastNaturalHeight * currentScale))
			: Math.max(32, rect.height || 360);
	return {
		width: Math.round(logicalW * scaleFactor),
		height: Math.round(logicalH * scaleFactor),
	};
}

export async function loadCharacterSnapContext(options: {
	scopeId: number;
	img: HTMLImageElement | null;
	root: HTMLElement | null;
	lastNaturalWidth: number;
	lastNaturalHeight: number;
	currentScale: number;
	needsInitialPos: boolean;
	onInitialPosResolved: (pos: { x: number; y: number }) => void;
}): Promise<DragSnapContext> {
	const fallbackArea = getFallbackWorkArea();
	const fallbackSize = getFallbackWindowSize(
		options.img,
		options.root,
		options.lastNaturalWidth,
		options.lastNaturalHeight,
		options.currentScale,
		fallbackArea.scaleFactor,
	);
	if (!isTauriAvailable()) {
		return {
			winWidth: fallbackSize.width,
			winHeight: fallbackSize.height,
			monitors: [],
			otherWindows: [],
		};
	}

	let winWidth = fallbackSize.width;
	let winHeight = fallbackSize.height;
	const monitors: MonitorLike[] = [];
	const otherWindows: SnapWindowRect[] = [];

	let selfLabel = `subchar_window_${options.scopeId}`;
	const currentWin = (() => {
		try {
			return getCurrentWindow();
		} catch {
			return null;
		}
	})();
	if (currentWin?.label) selfLabel = currentWin.label;

	const [sizeRes, availRes, allWindowsRes, selfPosRes] = await Promise.all([
		currentWin
			? currentWin.outerSize().catch(() => null)
			: Promise.resolve(null),
		availableMonitors().catch(() => null),
		getAllWindows().catch(() => null),
		options.needsInitialPos && currentWin
			? currentWin.outerPosition().catch(() => null)
			: Promise.resolve(null),
	]);
	if (
		options.needsInitialPos &&
		selfPosRes &&
		Number.isFinite(selfPosRes.x) &&
		Number.isFinite(selfPosRes.y)
	) {
		options.onInitialPosResolved({ x: selfPosRes.x, y: selfPosRes.y });
	}

	if (
		sizeRes &&
		Number.isFinite(sizeRes.width) &&
		sizeRes.width > 0 &&
		Number.isFinite(sizeRes.height) &&
		sizeRes.height > 0
	) {
		winWidth = sizeRes.width;
		winHeight = sizeRes.height;
	}

	if (Array.isArray(availRes) && availRes.length > 0) {
		for (const m of availRes) {
			if (m) monitors.push(m);
		}
	}
	if (monitors.length === 0) {
		try {
			const mon = (await currentMonitor()) ?? (await primaryMonitor());
			if (mon) monitors.push(mon);
		} catch {}
	}

	if (Array.isArray(allWindowsRes)) {
		const expectedSelfLabel = `subchar_window_${options.scopeId}`;
		const candidates = allWindowsRes.filter(
			(w) =>
				w &&
				w.label !== selfLabel &&
				w.label !== expectedSelfLabel &&
				(w.label === "main" || w.label.startsWith("subchar_window_")),
		);
		const rects = await Promise.all(
			candidates.map(async (w) => {
				try {
					const visible = await w.isVisible();
					if (!visible) return null;
					const [pos, size] = await Promise.all([
						w.outerPosition(),
						w.outerSize(),
					]);
					if (
						!pos ||
						!size ||
						!Number.isFinite(pos.x) ||
						!Number.isFinite(pos.y) ||
						!Number.isFinite(size.width) ||
						!Number.isFinite(size.height) ||
						size.width <= 0 ||
						size.height <= 0
					) {
						return null;
					}
					return resolveOtherCharacterSnapRect(
						w.label,
						pos.x,
						pos.y,
						size.width,
						size.height,
					);
				} catch {
					return null;
				}
			}),
		);
		for (const r of rects) {
			if (r) otherWindows.push(r);
		}
	}

	return { winWidth, winHeight, monitors, otherWindows };
}

export function computeCharacterSnapForPosition(options: {
	rawX: number;
	rawY: number;
	context: DragSnapContext;
	img: HTMLImageElement | null;
	currentScale: number;
	scopeId: number;
	initialPos: { x: number; y: number } | null;
	isCtrlPressed: boolean;
	snapThresholdLogicalPx: number;
}): SnapResult {
	const fallbackArea = getFallbackWorkArea();
	const workArea = pickMonitorWorkArea(
		options.context.monitors,
		options.rawX,
		options.rawY,
		options.context.winWidth,
		options.context.winHeight,
		fallbackArea,
	);
	const snapThreshold = Math.max(
		1,
		Math.round(options.snapThresholdLogicalPx * workArea.scaleFactor),
	);
	const charBounds = computeOpaqueImageBounds(
		options.img,
		options.currentScale * workArea.scaleFactor,
	);
	saveCharacterBoundsForSnap(`subchar_window_${options.scopeId}`, charBounds);
	const alignmentState = getScopeAlignmentState(options.scopeId);
	const constrained = applyAlignmentDragConstraint({
		state: alignmentState,
		rawX: options.rawX,
		rawY: options.rawY,
		winWidth: options.context.winWidth,
		winHeight: options.context.winHeight,
		workArea,
		targetRect: getScopeAlignmentTargetRect(options.scopeId),
	});
	const snap = calculateCharacterSnap(
		constrained.x,
		constrained.y,
		options.context.winWidth,
		options.context.winHeight,
		charBounds,
		options.context.otherWindows,
		workArea,
		options.initialPos,
		options.isCtrlPressed,
		snapThreshold,
	);
	return {
		x: constrained.lockX ? constrained.x : snap.x,
		y: constrained.lockY ? constrained.y : snap.y,
		snapXType: constrained.lockX ? "None" : snap.snapXType,
		snapYType: constrained.lockY ? "None" : snap.snapYType,
	};
}

export async function commitCharacterSnapOnDragEnd(options: {
	scopeId: number;
	context: DragSnapContext;
	img: HTMLImageElement | null;
	currentScale: number;
	initialPos: { x: number; y: number } | null;
	snapThresholdLogicalPx: number;
}): Promise<void> {
	const pos = await getCurrentWindowPosition();
	if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return;
	const snap = computeCharacterSnapForPosition({
		rawX: pos.x,
		rawY: pos.y,
		context: options.context,
		img: options.img,
		currentScale: options.currentScale,
		scopeId: options.scopeId,
		initialPos: options.initialPos,
		isCtrlPressed: false,
		snapThresholdLogicalPx: options.snapThresholdLogicalPx,
	});
	const alignmentState = getScopeAlignmentState(options.scopeId);
	if (alignmentState?.mode === "osuwari") {
		const workArea = pickMonitorWorkArea(
			options.context.monitors,
			snap.x,
			snap.y,
			options.context.winWidth,
			options.context.winHeight,
			getFallbackWorkArea(),
		);
		const constrained = applyAlignmentDragConstraint({
			state: alignmentState,
			rawX: snap.x,
			rawY: snap.y,
			winWidth: options.context.winWidth,
			winHeight: options.context.winHeight,
			workArea,
			targetRect: getScopeAlignmentTargetRect(options.scopeId),
		});
		setScopeAlignmentState(
			options.scopeId,
			updateOsuwariDragRatio(
				alignmentState,
				snap.x,
				snap.y,
				options.context.winWidth,
				options.context.winHeight,
				constrained.activeRect,
			),
		);
	}
	if (snap.snapXType === "None" && snap.snapYType === "None" && !alignmentState)
		return;
	const targetX = Math.round(snap.x);
	const targetY = Math.round(snap.y);
	if (targetX === Math.round(pos.x) && targetY === Math.round(pos.y)) {
		return;
	}
	await invoke("show_subchar_window", {
		params: {
			scope_id: options.scopeId,
			x: targetX,
			y: targetY,
		},
		scope_id: options.scopeId,
		scopeId: options.scopeId,
		x: targetX,
		y: targetY,
	}).catch(() => {});
	void invoke("sync_character_balloon", { scopeId: options.scopeId }).catch(
		() => {},
	);
}
