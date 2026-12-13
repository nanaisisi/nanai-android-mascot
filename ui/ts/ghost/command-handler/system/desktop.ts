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
	emit,
	invoke,
	isAndroidMobile,
	isOverlayIpcAvailable,
	isTauriAvailable,
	listen,
	sendAppNotification,
} from "../../../core/tauri-helper.js";
import {
	type AlignmentSurfacePoints,
	applyAlignmentDragConstraint,
	clearAllScopeAlignmentStates,
	getScopeAlignmentState,
	getScopeAlignmentTargetRect,
	parseAlignmentSpec,
	parseOsuwariSaoriArgs,
	setScopeAlignmentState,
	updateOsuwariDragRatio,
} from "../../../surface/interaction/drag/alignment.js";
import {
	applyAlignmentStatePosition,
	applyDomAlignmentPosition,
	ensureAndroidViewportSync,
	reapplyAlignmentForScope,
	resolveAndroidFallbackWorkArea,
} from "../../../surface/interaction/drag/alignment-apply.js";
import {
	setOsuwariPaused,
	startOsuwariLoop,
	stopAllOsuwariLoops,
	stopOsuwariLoop,
} from "../../../surface/interaction/drag/osuwari-loop.js";
import {
	type MonitorLike,
	pickMonitorWorkArea,
} from "../../../surface/interaction/drag/snap.js";

export { reapplyAlignmentForScope };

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
		const spec = sm.getAlignmentToDesktop(scopeId) ?? "bottom";
		await applyAlignmentSpecForScope(pseudoHandler, spec, scopeId);
	}
}

/**
 * 内蔵 SAORI `osuwari` (Osuwari.dll 互換) 実行ブリッジ
 */
export async function executeBuiltinOsuwariSaori(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
	scopeId: number = resolveHandlerScope(
		handler as unknown as {
			player?: { currentScope?: number } | null;
			currentScope?: number;
		},
	),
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
		const targetScope = scopeId ?? 0;
		if (isStickyChildScope(handler, targetScope)) {
			return { status: 200, result: "1" };
		}
		return executeBuiltinOsuwariSaori(handler, args, targetScope);
	}
	return null;
}

let saoriOsuwariListenerRegistered = false;

export function registerSaoriOsuwariListener(
	app:
		| {
				surfaceManager?: unknown;
				alignmentToDesktop?: string;
		  }
		| null
		| undefined,
): void {
	if (saoriOsuwariListenerRegistered || !isTauriAvailable()) return;
	saoriOsuwariListenerRegistered = true;
	const pseudoHandler = {
		app,
		currentScope: 0,
	} as unknown as import("../../sakura-command-handler.js").SakuraCommandHandler;
	void listen("request-alignment-state", (event: unknown) => {
		const reqScope = (event as { payload?: { scopeId?: number } })?.payload
			?.scopeId;
		if (typeof reqScope !== "number") return;
		const st = getScopeAlignmentState(reqScope);
		void emit("alignment-state-changed", {
			scopeId: reqScope,
			state: st,
		}).catch(() => {});
	});
	void listen("saori-osuwari-command", (event: unknown) => {
		const payload = (
			event as {
				payload?: { dllPath?: string; args?: string[]; scopeId?: number };
			}
		)?.payload;
		if (!payload?.dllPath || !Array.isArray(payload.args)) return;
		void dispatchBuiltinSaori(
			pseudoHandler,
			payload.dllPath,
			payload.args,
			payload.scopeId,
		);
	});
}

export function handleWindowModeChanged(isWindowMode: boolean): void {
	setOsuwariPaused(isWindowMode);
}

export function isStickyChildScope(
	handler:
		| import("../../sakura-command-handler.js").SakuraCommandHandler
		| null
		| undefined,
	scopeId: number,
): boolean {
	const sm = handler?.app?.surfaceManager as
		| { getSerikoStickyWindows?: () => number[] }
		| undefined;
	const sticky = sm?.getSerikoStickyWindows?.();
	if (!Array.isArray(sticky) || sticky.length <= 1) return false;
	const idx = sticky.indexOf(scopeId);
	return idx > 0;
}

function resolveHandlerScope(
	handler:
		| {
				player?: { currentScope?: number } | null;
				currentScope?: number;
		  }
		| null
		| undefined,
): number {
	if (typeof handler?.player?.currentScope === "number") {
		return handler.player.currentScope;
	}
	if (typeof handler?.currentScope === "number") {
		return handler.currentScope;
	}
	return 0;
}

export async function applyAlignmentSpecForScope(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	rawSpec: string,
	scopeId: number = resolveHandlerScope(
		handler as unknown as {
			player?: { currentScope?: number } | null;
			currentScope?: number;
		},
	),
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
		if (isStickyChildScope(handler, scopeId)) {
			stopOsuwariLoop(scopeId);
			return;
		}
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
	let scopeId = resolveHandlerScope(
		handler as unknown as {
			player?: { currentScope?: number } | null;
			currentScope?: number;
		},
	);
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
