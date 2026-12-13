/**
 * @file alignment-apply.ts
 * @brief デスクトップ（Tauri）/ Android（DOM/IME）への整列位置適用ヘルパー
 */

import {
	PhysicalPosition as TauriPhysicalPosition,
	availableMonitors as tauriAvailableMonitors,
	currentMonitor as tauriCurrentMonitor,
	getAllWindows as tauriGetAllWindows,
	getCurrentWindow as tauriGetCurrentWindow,
	primaryMonitor as tauriPrimaryMonitor,
} from "@tauri-apps/api/window";
import {
	invoke,
	isAndroidMobile,
	isOverlayIpcAvailable,
	isTauriAvailable,
} from "../../../core/tauri-helper.js";
import {
	type AlignmentState,
	type AlignmentSurfacePoints,
	calculateAlignmentPosition,
	getScopeAlignmentState,
} from "./alignment.js";
import { type MonitorLike, pickMonitorWorkArea } from "./snap.js";

function getTauriWindowApi() {
	const g = (
		globalThis as {
			__TAURI__?: {
				window?: {
					availableMonitors?: typeof tauriAvailableMonitors;
					currentMonitor?: typeof tauriCurrentMonitor;
					getAllWindows?: typeof tauriGetAllWindows;
					getCurrentWindow?: typeof tauriGetCurrentWindow;
					PhysicalPosition?: typeof TauriPhysicalPosition;
					primaryMonitor?: typeof tauriPrimaryMonitor;
				};
			};
		}
	).__TAURI__?.window;
	return {
		availableMonitors: g?.availableMonitors ?? tauriAvailableMonitors,
		currentMonitor: g?.currentMonitor ?? tauriCurrentMonitor,
		getAllWindows: g?.getAllWindows ?? tauriGetAllWindows,
		getCurrentWindow: g?.getCurrentWindow ?? tauriGetCurrentWindow,
		PhysicalPosition: g?.PhysicalPosition ?? TauriPhysicalPosition,
		primaryMonitor: g?.primaryMonitor ?? tauriPrimaryMonitor,
	};
}

export function resolveAndroidFallbackWorkArea() {
	const vv =
		typeof globalThis.visualViewport !== "undefined"
			? globalThis.visualViewport
			: null;
	if (vv && vv.width > 0 && vv.height > 0) {
		return {
			x: Math.round(vv.offsetLeft ?? 0),
			y: Math.round(vv.offsetTop ?? 0),
			width: Math.round(vv.width),
			height: Math.round(vv.height),
			scaleFactor: globalThis.devicePixelRatio || 1,
		};
	}
	return {
		x: 0,
		y: 0,
		width: globalThis.innerWidth || globalThis.screen?.availWidth || 1080,
		height: globalThis.innerHeight || globalThis.screen?.availHeight || 1920,
		scaleFactor: globalThis.devicePixelRatio || 1,
	};
}

export function applyDomAlignmentPosition(
	state: AlignmentState,
	scopeId: number,
	surfacePoints?: AlignmentSurfacePoints,
): void {
	if (typeof document === "undefined") return;
	const targetId =
		scopeId === 0
			? "ghost-display"
			: scopeId === 1
				? "kero-display"
				: `char-display-${scopeId}`;
	const el = document.getElementById(targetId);
	if (!el) return;
	const rect = el.getBoundingClientRect();
	const winWidth = Math.max(1, Math.round(rect.width || el.clientWidth || 180));
	const winHeight = Math.max(
		1,
		Math.round(rect.height || el.clientHeight || 320),
	);
	const workArea = resolveAndroidFallbackWorkArea();
	const nextPos = calculateAlignmentPosition({
		state,
		currentX: Math.round(rect.left || 0),
		currentY: Math.round(rect.top || 0),
		winWidth,
		winHeight,
		workArea,
		desktopArea: workArea,
		targetRect: null,
		surfacePoints,
	});
	el.style.right = "auto";
	el.style.bottom = "auto";
	el.style.left = `${nextPos.x + winWidth / 2}px`;
	el.style.top = `${nextPos.y + winHeight / 2}px`;
	el.style.transform = "translate(-50%, -50%)";
}

let viewportSyncBound = false;

export function ensureAndroidViewportSync(): void {
	if (viewportSyncBound || typeof globalThis === "undefined") return;
	const vv = globalThis.visualViewport;
	if (!vv || typeof vv.addEventListener !== "function") return;
	viewportSyncBound = true;
	const onResize = () => {
		for (const scopeId of [0, 1]) {
			const state = getScopeAlignmentState(scopeId);
			if (state && state.mode !== "free") {
				applyDomAlignmentPosition(state, scopeId);
			}
		}
	};
	vv.addEventListener("resize", onResize);
	vv.addEventListener("scroll", onResize);
}

export async function applyAlignmentStatePosition(
	state: AlignmentState,
	scopeId: number,
	surfacePoints?: AlignmentSurfacePoints,
): Promise<void> {
	if (state.mode === "free") return;
	try {
		if (!isTauriAvailable() || isAndroidMobile() || isOverlayIpcAvailable()) {
			ensureAndroidViewportSync();
			applyDomAlignmentPosition(state, scopeId, surfacePoints);
			return;
		}
		if (state.mode === "osuwari") return;

		const winApi = getTauriWindowApi();
		const [availRes, allWindowsRes] = await Promise.all([
			winApi.availableMonitors?.().catch(() => null) ?? Promise.resolve(null),
			scopeId > 0
				? (winApi.getAllWindows?.().catch(() => null) ?? Promise.resolve(null))
				: Promise.resolve(null),
		]);
		const targetWin =
			scopeId === 0
				? winApi.getCurrentWindow()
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
			const mon =
				(await winApi.currentMonitor?.()) ?? (await winApi.primaryMonitor?.());
			if (mon) monitors.push(mon);
		}
		const [size, pos] = await Promise.all([
			targetWin.outerSize(),
			targetWin.outerPosition(),
		]);
		const workArea = pickMonitorWorkArea(
			monitors,
			pos.x,
			pos.y,
			size.width,
			size.height,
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

		const nextPos = calculateAlignmentPosition({
			state,
			currentX: pos.x,
			currentY: pos.y,
			winWidth: size.width,
			winHeight: size.height,
			workArea,
			desktopArea,
			surfacePoints,
		});
		if (nextPos.x !== pos.x || nextPos.y !== pos.y) {
			await targetWin.setPosition(
				new winApi.PhysicalPosition(nextPos.x, nextPos.y),
			);
			void invoke("sync_character_balloon", { scopeId }).catch(() => {});
		}
	} catch (e) {
		console.warn("alignmentondesktop 失敗:", e);
	}
}

export async function reapplyAlignmentForScope(scopeId: number): Promise<void> {
	const state = getScopeAlignmentState(scopeId);
	if (!state || state.mode === "free" || state.mode === "osuwari") return;
	await applyAlignmentStatePosition(state, scopeId);
}
