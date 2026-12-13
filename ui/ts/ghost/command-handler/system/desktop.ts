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
	applyAlignmentDragConstraint,
	calculateAlignmentPosition,
	clearAllScopeAlignmentStates,
	getScopeAlignmentState,
	getScopeAlignmentTargetRect,
	parseAlignmentSpec,
	parseOsuwariSaoriArgs,
	setScopeAlignmentState,
	updateOsuwariDragRatio,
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
	const rawScale = (handler?.app as { characterScale?: number } | undefined)
		?.characterScale;
	const scale =
		typeof rawScale === "number" && Number.isFinite(rawScale) && rawScale > 0
			? rawScale
			: 1;
	const bx = num("basepos.x");
	const by = num("basepos.y");
	const ox = num("osuwaripos.x");
	const oy = num("osuwaripos.y");
	return {
		basePos:
			bx !== null && by !== null
				? { x: Math.round(bx * scale), y: Math.round(by * scale) }
				: null,
		osuwariPos:
			ox !== null && oy !== null
				? { x: Math.round(ox * scale), y: Math.round(oy * scale) }
				: null,
	};
}

function applyDomAlignmentPosition(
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

function ensureAndroidViewportSync(): void {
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

async function applyAlignmentStatePosition(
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

function collectAlignmentScopeIds(
	shellProps?: Record<string, string> | null,
	ghostProps?: Record<string, string> | null,
): number[] {
	const ids = new Set<number>([0, 1]);
	for (const props of [shellProps, ghostProps]) {
		if (!props) continue;
		for (const key of Object.keys(props)) {
			const m = /^char(\d+)\.seriko\.alignmenttodesktop$/i.exec(key);
			if (m) {
				const id = Number.parseInt(m[1], 10);
				if (Number.isFinite(id) && id >= 0) ids.add(id);
			}
		}
	}
	return Array.from(ids).sort((a, b) => a - b);
}

export async function applyShellDefaultAlignments(
	app:
		| {
				surfaceManager?: unknown;
				alignmentToDesktop?: string;
		  }
		| null
		| undefined,
): Promise<void> {
	resetAllAlignmentsOnShellChange();
	const sm = app?.surfaceManager as
		| {
				shellManifest?: {
					descript?: { properties?: Record<string, string> };
				} | null;
				getAlignmentToDesktop?: (scopeId: number) => string | undefined;
		  }
		| undefined;
	if (!sm?.getAlignmentToDesktop) return;
	const pseudoHandler = {
		app,
		currentScope: 0,
	} as unknown as import("../../sakura-command-handler.js").SakuraCommandHandler;
	const scopeIds = collectAlignmentScopeIds(
		sm.shellManifest?.descript?.properties,
	);
	for (const scopeId of scopeIds) {
		const spec = sm.getAlignmentToDesktop(scopeId);
		if (spec) {
			await applyAlignmentSpecForScope(pseudoHandler, spec, scopeId);
		}
	}
}

/**
 * 内蔵 SAORI `osuwari` (Osuwari.dll 互換) 実行ブリッジ
 */
export async function executeBuiltinOsuwariSaori(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
	scopeId: number = typeof handler?.currentScope === "number"
		? handler.currentScope
		: 0,
): Promise<{ status: number; result: string }> {
	const prevState = getScopeAlignmentState(scopeId);
	const parsed = parseOsuwariSaoriArgs(
		args,
		prevState?.mode === "osuwari" ? prevState.osuwari : null,
	);
	if (parsed.type === "invalid") {
		return { status: 400, result: "0" };
	}
	if (parsed.type === "default") {
		await applyAlignmentSpecForScope(handler, "default", scopeId);
		return { status: 200, result: "1" };
	}
	const state = parsed.state;
	setScopeAlignmentState(scopeId, state);
	if (handler?.app) {
		handler.app.alignmentToDesktop = state.mode;
	}
	if (!isTauriAvailable() || isAndroidMobile() || isOverlayIpcAvailable()) {
		ensureAndroidViewportSync();
		applyDomAlignmentPosition(
			state,
			scopeId,
			resolveSurfacePointsFromHandler(handler, scopeId),
		);
		return { status: 200, result: "1" };
	}
	startOsuwariLoop(scopeId, state.osuwari?.interval ?? 100, {
		resolveSurfacePoints: (sc) => resolveSurfacePointsFromHandler(handler, sc),
		isAlwaysOnTop: () =>
			Boolean(
				(handler?.app as { alwaysOnTop?: boolean } | undefined)?.alwaysOnTop,
			),
	});
	return { status: 200, result: "1" };
}

/**
 * 代替 SAORI モジュール名から内蔵 SAORI を実行するディスパッチャ
 * 未対応モジュールは `null` を返し、外部 DLL / WASM 実行経路へフォールバックする
 */
export async function dispatchBuiltinSaori(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	moduleNameOrPath: string,
	args: string[],
	scopeId?: number,
): Promise<{ status: number; result: string } | null> {
	const baseName = moduleNameOrPath
		.replace(/\\/g, "/")
		.split("/")
		.pop()
		?.toLowerCase();
	if (baseName === "osuwari" || baseName === "osuwari.dll") {
		return executeBuiltinOsuwariSaori(handler, args, scopeId);
	}
	return null;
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
		if (!isTauriAvailable() || isAndroidMobile() || isOverlayIpcAvailable()) {
			ensureAndroidViewportSync();
			applyDomAlignmentPosition(
				state,
				scopeId,
				resolveSurfacePointsFromHandler(handler, scopeId),
			);
			return;
		}
		startOsuwariLoop(scopeId, state.osuwari?.interval ?? 100, {
			resolveSurfacePoints: (sc) =>
				resolveSurfacePointsFromHandler(handler, sc),
			isAlwaysOnTop: () =>
				Boolean(
					(handler?.app as { alwaysOnTop?: boolean } | undefined)?.alwaysOnTop,
				),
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

/**
 * \![move,...] コマンドハンドラ（osuwari 比率更新・軸ロック連動）
 */
export async function handleMoveCommand(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
): Promise<void> {
	let scopeId =
		typeof handler?.currentScope === "number" ? handler.currentScope : 0;
	let reqX: number | null = null;
	let reqY: number | null = null;
	let isRelative = false;

	const tokens = args.slice(1).map((t) => String(t ?? "").trim());
	if (tokens[0] && !tokens[0].startsWith("--")) {
		const nx = Number.parseInt(tokens[0], 10);
		if (Number.isFinite(nx)) reqX = nx;
		if (tokens[1] && !tokens[1].startsWith("--")) {
			const ny = Number.parseInt(tokens[1], 10);
			if (Number.isFinite(ny)) reqY = ny;
		}
		if (tokens[2] && !tokens[2].startsWith("--")) {
			const ns = Number.parseInt(tokens[2], 10);
			if (Number.isFinite(ns) && ns >= 0) scopeId = ns;
		}
	}
	for (const token of tokens) {
		if (!token.startsWith("--")) continue;
		const eq = token.indexOf("=");
		const k = (eq >= 0 ? token.slice(2, eq) : token.slice(2)).toLowerCase();
		const v = eq >= 0 ? token.slice(eq + 1).trim() : "";
		if (k === "x") {
			const n = Number.parseInt(v, 10);
			if (Number.isFinite(n)) reqX = n;
		} else if (k === "y") {
			const n = Number.parseInt(v, 10);
			if (Number.isFinite(n)) reqY = n;
		} else if (k === "base" && v.toLowerCase() === "me") {
			isRelative = true;
		}
	}

	if (reqX === null && reqY === null) return;
	const state = getScopeAlignmentState(scopeId);
	const surfacePoints = resolveSurfacePointsFromHandler(handler, scopeId);

	try {
		if (!isTauriAvailable() || isAndroidMobile() || isOverlayIpcAvailable()) {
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
			const winW = Math.max(1, Math.round(rect.width || el.clientWidth || 180));
			const winH = Math.max(
				1,
				Math.round(rect.height || el.clientHeight || 320),
			);
			const rawX = isRelative ? rect.left + (reqX ?? 0) : (reqX ?? rect.left);
			const rawY = isRelative ? rect.top + (reqY ?? 0) : (reqY ?? rect.top);
			const workArea = resolveAndroidFallbackWorkArea();
			const constrained = applyAlignmentDragConstraint({
				state,
				rawX,
				rawY,
				winWidth: winW,
				winHeight: winH,
				workArea,
				targetRect: null,
				surfacePoints,
			});
			if (state?.mode === "osuwari") {
				setScopeAlignmentState(
					scopeId,
					updateOsuwariDragRatio(
						state,
						constrained.x,
						constrained.y,
						winW,
						winH,
						constrained.activeRect,
					),
				);
			}
			el.style.right = "auto";
			el.style.bottom = "auto";
			el.style.left = `${constrained.x + winW / 2}px`;
			el.style.top = `${constrained.y + winH / 2}px`;
			el.style.transform = "translate(-50%, -50%)";
			return;
		}

		const allWindowsRes =
			scopeId > 0 ? await getAllWindows().catch(() => null) : null;
		const targetWin =
			scopeId === 0
				? getCurrentWindow()
				: Array.isArray(allWindowsRes)
					? (allWindowsRes.find(
							(w) => w.label === `subchar_window_${scopeId}`,
						) ?? null)
					: null;
		if (!targetWin) return;
		const [size, pos, availRes] = await Promise.all([
			targetWin.outerSize(),
			targetWin.outerPosition(),
			availableMonitors().catch(() => null),
		]);
		const monitors: MonitorLike[] = Array.isArray(availRes)
			? availRes.filter((m): m is NonNullable<typeof m> => Boolean(m))
			: [];
		if (monitors.length === 0) {
			const mon = (await currentMonitor()) ?? (await primaryMonitor());
			if (mon) monitors.push(mon);
		}
		const rawX = isRelative ? pos.x + (reqX ?? 0) : (reqX ?? pos.x);
		const rawY = isRelative ? pos.y + (reqY ?? 0) : (reqY ?? pos.y);
		const workArea = pickMonitorWorkArea(
			monitors,
			rawX,
			rawY,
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
		const constrained = applyAlignmentDragConstraint({
			state,
			rawX,
			rawY,
			winWidth: size.width,
			winHeight: size.height,
			workArea,
			targetRect: getScopeAlignmentTargetRect(scopeId),
			surfacePoints,
		});
		if (state?.mode === "osuwari") {
			setScopeAlignmentState(
				scopeId,
				updateOsuwariDragRatio(
					state,
					constrained.x,
					constrained.y,
					size.width,
					size.height,
					constrained.activeRect,
				),
			);
		}
		await targetWin.setPosition(
			new PhysicalPosition(
				Math.round(constrained.x),
				Math.round(constrained.y),
			),
		);
		void invoke("sync_character_balloon", { scopeId }).catch(() => {});
	} catch (e) {
		console.warn("move command failed:", e);
	}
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
	resetAllAlignmentsOnShellChange();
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
