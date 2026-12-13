/**
 * @file desktop.ts
 * @brief デスクトップ整列・タスクトレイ・ウィンドウ位置操作コマンドハンドラ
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
	sendAppNotification,
} from "../../../core/tauri-helper.js";
import {
	type AlignmentState,
	type AlignmentSurfacePoints,
	calculateAlignmentPosition,
	clearAllScopeAlignmentStates,
	getScopeAlignmentState,
	parseAlignmentSpec,
	setScopeAlignmentState,
} from "../../../surface/interaction/drag/alignment.js";
import {
	startOsuwariLoop,
	stopAllOsuwariLoops,
	stopOsuwariLoop,
} from "../../../surface/interaction/drag/osuwari-loop.js";
import {
	type MonitorLike,
	pickMonitorWorkArea,
} from "../../../surface/interaction/drag/snap.js";

function resolveAndroidFallbackWorkArea() {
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

function resolveSurfacePointsFromHandler(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	scopeId: number,
): AlignmentSurfacePoints | undefined {
	const sm = handler?.app?.surfaceManager as
		| {
				getCurrentSurfaceId?: (scope?: number) => number | string | undefined;
				currentSurfaces?:
					| Map<number, number | string>
					| Record<number, number | string>;
				surfaces?: Record<string, { points?: Record<string, unknown> }>;
				surfaceMeta?: { points?: Record<string, Record<string, unknown>> };
		  }
		| undefined;
	if (!sm) return undefined;
	const sid =
		sm.getCurrentSurfaceId?.(scopeId) ??
		(sm.currentSurfaces instanceof Map
			? sm.currentSurfaces.get(scopeId)
			: sm.currentSurfaces?.[scopeId]);
	const key = sid !== undefined ? String(sid) : "0";
	const pts = sm.surfaces?.[key]?.points ?? sm.surfaceMeta?.points?.[key];
	if (!pts) return undefined;
	const num = (k: string) => {
		const v = pts[k];
		return typeof v === "number" && Number.isFinite(v) ? v : null;
	};
	const bx = num("basepos.x");
	const by = num("basepos.y");
	const ox = num("osuwaripos.x");
	const oy = num("osuwaripos.y");
	return {
		basePos: bx !== null && by !== null ? { x: bx, y: by } : null,
		osuwariPos: ox !== null && oy !== null ? { x: ox, y: oy } : null,
	};
}

async function applyAlignmentStatePosition(
	state: AlignmentState,
	scopeId: number,
	surfacePoints?: AlignmentSurfacePoints,
): Promise<void> {
	if (state.mode === "free" || state.mode === "osuwari") return;
	try {
		if (!isTauriAvailable() || isAndroidMobile() || isOverlayIpcAvailable()) {
			// Android / Web 環境ではプロバイダから安全領域（IME 含む）を取得し、対象なしフォールバックで算出可能
			resolveAndroidFallbackWorkArea();
			return;
		}

		const [availRes, allWindowsRes] = await Promise.all([
			availableMonitors().catch(() => null),
			scopeId > 0 ? getAllWindows().catch(() => null) : Promise.resolve(null),
		]);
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
			await targetWin.setPosition(new PhysicalPosition(nextPos.x, nextPos.y));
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

export function resetAllAlignmentsOnShellChange(): void {
	stopAllOsuwariLoops();
	clearAllScopeAlignmentStates();
}

export async function applyAlignmentSpecForScope(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	rawSpec: string,
	scopeId: number = typeof handler?.currentScope === "number"
		? handler.currentScope
		: 0,
): Promise<void> {
	let parsed = parseAlignmentSpec(rawSpec);
	if (parsed.type === "default") {
		const defaultSpec =
			handler?.app?.surfaceManager?.getAlignmentToDesktop?.(scopeId) ??
			"bottom";
		parsed = parseAlignmentSpec(defaultSpec);
		if (parsed.type !== "mode") {
			parsed = { type: "mode", state: { mode: "bottom" } };
		}
	}
	if (parsed.type !== "mode") return;

	const state = parsed.state;
	setScopeAlignmentState(scopeId, state);
	if (handler?.app) {
		handler.app.alignmentToDesktop = state.mode;
	}
	if (state.mode === "osuwari") {
		startOsuwariLoop(scopeId, state.osuwari?.interval ?? 100, {
			resolveSurfacePoints: (sc) =>
				resolveSurfacePointsFromHandler(handler, sc),
		});
		return;
	}
	stopOsuwariLoop(scopeId);
	await applyAlignmentStatePosition(
		state,
		scopeId,
		resolveSurfacePointsFromHandler(handler, scopeId),
	);
}

export async function handleSetAlignmentOnDesktop(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const rawSpec = args.slice(2).join(",");
	await applyAlignmentSpecForScope(handler, rawSpec);
}

export async function handleSetTaskTrayIcon(
	_handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const iconPath = args[2] ?? "";
	console.log(`📌 Task tray icon set: ${iconPath}`);
	if (isTauriAvailable()) {
		try {
			await invoke("set_tray_icon", { iconPath });
		} catch (err) {
			console.warn("set_tray_icon failed:", err);
		}
	}
}

export async function handleSetTrayBalloon(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const title = args[2] ?? "";
	const text = args[3] ?? "";
	const iconOrTimeout = args[4];
	console.log(`💬 Tray balloon notification: title=${title}, text=${text}`);
	if (isTauriAvailable()) {
		await sendAppNotification(title || "Nanai Mascot", text);
	}
	if (handler?.app?.ghostController?.sendShioriEvent) {
		const timeoutMs = Number.parseInt(iconOrTimeout ?? "10000", 10) || 10000;
		setTimeout(() => {
			handler.app.ghostController
				?.sendShioriEvent?.("OnTrayBalloonTimeout", [title, text])
				?.catch(() => {});
		}, timeoutMs);
	}
}

export async function triggerTrayBalloonClick(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	title: string = "",
	text: string = "",
) {
	if (handler?.app?.ghostController?.sendShioriEvent) {
		await handler.app.ghostController.sendShioriEvent("OnTrayBalloonClick", [
			title,
			text,
		]);
	}
}

export async function handleExecuteResetWindowPos(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	_args: string[],
) {
	console.log("📍 Execute resetwindowpos triggered");
	await handler.app.dispatchAction?.("reset-shell-position");
	if (handler.app.ghostController?.sendShioriEvent) {
		await handler.app.ghostController.sendShioriEvent("OnResetWindowPos", [
			"shell",
		]);
	}
}

export async function handleExecuteResetBalloonPos(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	_args: string[],
) {
	console.log("🎈 Execute resetballoonpos triggered");
	await handler.app.dispatchAction?.("reset-balloon-position");
	if (handler.app.ghostController?.sendShioriEvent) {
		await handler.app.ghostController.sendShioriEvent("OnResetWindowPos", [
			"balloon",
		]);
	}
}
