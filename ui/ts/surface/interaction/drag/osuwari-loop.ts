/**
 * @file osuwari-loop.ts
 * @brief alignmenttodesktop,osuwari の定期追尾ループ・Zオーダー同期管理
 */

import {
	availableMonitors,
	currentMonitor,
	getAllWindows,
	getCurrentWindow,
	PhysicalPosition,
	primaryMonitor,
} from "@tauri-apps/api/window";
import {
	invoke,
	isAndroidMobile,
	isOverlayIpcAvailable,
	isTauriAvailable,
} from "../../../core/tauri-helper.js";
import {
	type AlignmentSurfacePoints,
	calculateAlignmentPosition,
	getScopeAlignmentState,
	isScopeAlignmentDragging,
	type OsuwariOptions,
	type OsuwariTargetSpec,
	setScopeAlignmentTargetRect,
} from "./alignment.js";
import {
	type MonitorLike,
	pickMonitorWorkArea,
	type SnapWindowRect,
} from "./snap.js";

interface OsuwariTargetWindowRect extends SnapWindowRect {
	hwnd: number;
	is_topmost: boolean;
}

export interface OsuwariLoopContext {
	resolveSurfacePoints?: (
		scopeId: number,
	) => AlignmentSurfacePoints | undefined;
	isAlwaysOnTop?: () => boolean;
}

interface ActiveLoopEntry {
	timerId: ReturnType<typeof setInterval>;
	lastHwnd: number | null;
	lastSignature: string;
	inFlight: boolean;
	hasTargetWindow: boolean;
}

const activeLoops = new Map<number, ActiveLoopEntry>();
let osuwariPaused = false;

export function setOsuwariPaused(paused: boolean): void {
	osuwariPaused = paused;
}

export function isOsuwariPaused(): boolean {
	return osuwariPaused;
}

export function shouldApplyZorderForScope(
	scopeId: number,
	entries: Map<number, { hasTargetWindow: boolean }> = activeLoops,
): boolean {
	let minScope = Number.POSITIVE_INFINITY;
	for (const [id, item] of entries.entries()) {
		if (item.hasTargetWindow && id < minScope) {
			minScope = id;
		}
	}
	return minScope === scopeId;
}

function toTargetParams(target: OsuwariTargetSpec): {
	targetKind: string;
	targetQuery: string | null;
	targetHwnd: number | null;
} {
	switch (target.type) {
		case "fix":
			return { targetKind: "fix", targetQuery: null, targetHwnd: null };
		case "title":
			return {
				targetKind: "title",
				targetQuery: target.query,
				targetHwnd: null,
			};
		case "hwnd":
			return {
				targetKind: "hwnd",
				targetQuery: null,
				targetHwnd: target.value,
			};
		default:
			return { targetKind: "active", targetQuery: null, targetHwnd: null };
	}
}

export async function resolveOsuwariTargetWindow(
	target: OsuwariTargetSpec,
	lastHwnd: number | null = null,
): Promise<OsuwariTargetWindowRect | null> {
	if (
		target.type === "fix" ||
		!isTauriAvailable() ||
		isAndroidMobile() ||
		isOverlayIpcAvailable()
	) {
		return null;
	}
	try {
		const params = toTargetParams(target);
		const res = await invoke<OsuwariTargetWindowRect | null>(
			"resolve_osuwari_target_window",
			{
				...params,
				lastHwnd,
			},
		);
		return res ?? null;
	} catch {
		return null;
	}
}

function buildAllMonitorsBounds(
	monitors: MonitorLike[],
	fallback: SnapWindowRect,
): SnapWindowRect {
	let minX = Number.POSITIVE_INFINITY;
	let minY = Number.POSITIVE_INFINITY;
	let maxX = Number.NEGATIVE_INFINITY;
	let maxY = Number.NEGATIVE_INFINITY;
	for (const m of monitors) {
		const pos = m.position ?? m.workArea?.position;
		const size = m.size ?? m.workArea?.size;
		if (!pos || !size || size.width <= 0 || size.height <= 0) continue;
		minX = Math.min(minX, pos.x);
		minY = Math.min(minY, pos.y);
		maxX = Math.max(maxX, pos.x + size.width);
		maxY = Math.max(maxY, pos.y + size.height);
	}
	if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
		return fallback;
	}
	return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

async function runOsuwariTick(
	scopeId: number,
	entry: ActiveLoopEntry,
	ctx: OsuwariLoopContext,
): Promise<void> {
	if (entry.inFlight || osuwariPaused || isScopeAlignmentDragging(scopeId))
		return;
	const state = getScopeAlignmentState(scopeId);
	if (state?.mode !== "osuwari") {
		stopOsuwariLoop(scopeId);
		return;
	}
	if (!isTauriAvailable() || isAndroidMobile() || isOverlayIpcAvailable()) {
		return;
	}

	entry.inFlight = true;
	try {
		const opts: OsuwariOptions | undefined = state.osuwari;
		if (!opts) return;

		const [targetRect, availRes, allWindowsRes] = await Promise.all([
			resolveOsuwariTargetWindow(opts.target, entry.lastHwnd),
			availableMonitors().catch(() => null),
			scopeId > 0 ? getAllWindows().catch(() => null) : Promise.resolve(null),
		]);
		if (targetRect?.hwnd) {
			entry.lastHwnd = targetRect.hwnd;
		}
		entry.hasTargetWindow = Boolean(targetRect?.hwnd);
		setScopeAlignmentTargetRect(scopeId, targetRect);

		const targetWin =
			scopeId === 0
				? getCurrentWindow()
				: Array.isArray(allWindowsRes)
					? (allWindowsRes.find(
							(w) => w.label === `subchar_window_${scopeId}`,
						) ?? null)
					: null;
		if (!targetWin) return;

		const monitors: MonitorLike[] = Array.isArray(availRes)
			? availRes.filter((m): m is NonNullable<typeof m> => Boolean(m))
			: [];
		if (monitors.length === 0) {
			const mon = (await currentMonitor()) ?? (await primaryMonitor());
			if (mon) monitors.push(mon);
		}
		const [size, pos] = await Promise.all([
			targetWin.outerSize(),
			targetWin.outerPosition(),
		]);
		const refRect = targetRect ?? {
			x: pos.x,
			y: pos.y,
			width: size.width,
			height: size.height,
		};
		const workArea = pickMonitorWorkArea(
			monitors,
			refRect.x,
			refRect.y,
			refRect.width,
			refRect.height,
			{
				x: 0,
				y: 0,
				width: globalThis.screen?.availWidth ?? 1920,
				height: globalThis.screen?.availHeight ?? 1080,
				scaleFactor: globalThis.devicePixelRatio || 1,
			},
		);
		const matchedMonitor = monitors.find((m) => {
			const wp = m.workArea?.position ?? m.position;
			const ws = m.workArea?.size ?? m.size;
			return (
				wp?.x === workArea.x &&
				wp?.y === workArea.y &&
				ws?.width === workArea.width
			);
		});
		const desktopArea =
			matchedMonitor?.position && matchedMonitor?.size
				? {
						x: matchedMonitor.position.x,
						y: matchedMonitor.position.y,
						width: matchedMonitor.size.width,
						height: matchedMonitor.size.height,
					}
				: workArea;
		const allMonitorsBounds = buildAllMonitorsBounds(monitors, desktopArea);
		const surfacePoints = ctx.resolveSurfacePoints?.(scopeId);

		const sig = JSON.stringify({
			t: targetRect,
			w: size.width,
			h: size.height,
			wa: workArea,
			sp: surfacePoints ?? null,
			rx: state.dragRatioX ?? null,
			ry: state.dragRatioY ?? null,
		});
		if (sig === entry.lastSignature) return;
		entry.lastSignature = sig;

		const nextPos = calculateAlignmentPosition({
			state,
			currentX: pos.x,
			currentY: pos.y,
			winWidth: size.width,
			winHeight: size.height,
			workArea,
			desktopArea,
			allMonitorsBounds,
			targetRect,
			surfacePoints,
		});
		if (nextPos.x !== pos.x || nextPos.y !== pos.y) {
			await targetWin.setPosition(new PhysicalPosition(nextPos.x, nextPos.y));
			void invoke("sync_character_balloon", { scopeId }).catch(() => {});
		}
		if (targetRect?.hwnd && shouldApplyZorderForScope(scopeId)) {
			const alwaysOnTop =
				ctx.isAlwaysOnTop?.() ??
				(await targetWin.isAlwaysOnTop().catch(() => false));
			await invoke("apply_osuwari_window_zorder", {
				windowLabel: targetWin.label,
				targetHwnd: targetRect.hwnd,
				zorder: opts.zorder,
				alwaysOnTop,
			}).catch(() => {});
		}
	} finally {
		entry.inFlight = false;
	}
}

export function startOsuwariLoop(
	scopeId: number,
	intervalMs: number,
	ctx: OsuwariLoopContext = {},
): void {
	stopOsuwariLoop(scopeId);
	const interval = Math.max(10, intervalMs || 100);
	const entry: ActiveLoopEntry = {
		timerId: setInterval(() => {
			void runOsuwariTick(scopeId, entry, ctx);
		}, interval),
		lastHwnd: null,
		lastSignature: "",
		inFlight: false,
		hasTargetWindow: false,
	};
	activeLoops.set(scopeId, entry);
	void runOsuwariTick(scopeId, entry, ctx);
}

export function stopOsuwariLoop(scopeId: number): void {
	const existing = activeLoops.get(scopeId);
	if (existing) {
		clearInterval(existing.timerId);
		activeLoops.delete(scopeId);
	}
	setScopeAlignmentTargetRect(scopeId, null);
}

export function stopAllOsuwariLoops(): void {
	for (const scopeId of activeLoops.keys()) {
		stopOsuwariLoop(scopeId);
	}
}
