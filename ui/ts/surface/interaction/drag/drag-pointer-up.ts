import { PhysicalPosition } from "@tauri-apps/api/dpi";
import { listen } from "@tauri-apps/api/event";
import {
	availableMonitors,
	currentMonitor,
	getAllWindows,
	getCurrentWindow,
	primaryMonitor,
} from "@tauri-apps/api/window";
import {
	isOverlayIpcAvailable,
	isSinglePageUi,
	isTauriAvailable,
} from "../../../core/tauri-helper.js";
import {
	applyAlignmentDragConstraint,
	getScopeAlignmentState,
	getScopeAlignmentTargetRect,
	setScopeAlignmentState,
	updateOsuwariDragRatio,
} from "./alignment.js";
import { applyDockingSnap, restoreFromDocking } from "./docking.js";
import {
	calculateCharacterSnap,
	computeOpaqueImageBounds,
	type MonitorLike,
	pickMonitorWorkArea,
	resolveOtherCharacterSnapRect,
	type SnapWindowRect,
	saveCharacterBoundsForSnap,
} from "./snap.js";

export interface ClickTrackerState {
	registerClick: (
		x: number,
		y: number,
		buttonKey?: string | number,
		maxDistOverride?: number,
	) => number;
	reset: () => void;
}

type PointerEventLike = {
	button?: number;
	clientX?: number;
	clientY?: number;
	changedTouches?: Array<{ clientX?: number; clientY?: number }>;
	touches?: Array<{ clientX?: number; clientY?: number }>;
	pointerType?: string;
};

type DragStateLike = {
	isInteracting: boolean;
	isDragging: boolean;
	startX: number;
	startY: number;
	hasMoved: boolean;
};

type LongPressLike = {
	cancel: () => void;
	isTriggered: () => boolean;
};

type StrokeTrackerLike = {
	isTriggered: () => boolean;
};

type NativeDragLike = {
	hasStarted: () => boolean;
};

type PointerUpOptionsLike = {
	enableDocking?: boolean;
	onGhostMultipleClick?: (
		x: number,
		y: number,
		rect: unknown,
		count: number,
		button: number | string,
		device: string,
		isEx: boolean,
	) => void;
	[key: string]: unknown;
};

export function createClickTracker(
	windowMs = 350,
	maxDist = 10,
): ClickTrackerState {
	let count = 0;
	let lastTime = 0;
	let lastX = 0;
	let lastY = 0;
	let lastButtonKey: string | number | null = null;

	return {
		registerClick(
			x: number,
			y: number,
			buttonKey: string | number = 0,
			maxDistOverride?: number,
		): number {
			const now = Date.now();
			const effectiveMaxDist = maxDistOverride ?? maxDist;
			const isSameButton = lastButtonKey === buttonKey;
			const isWithinTime = count > 0 && now - lastTime <= windowMs;
			const isWithinDist = Math.hypot(x - lastX, y - lastY) <= effectiveMaxDist;

			if (isSameButton && isWithinTime && isWithinDist) {
				count += 1;
			} else {
				count = 1;
			}

			lastTime = now;
			lastX = x;
			lastY = y;
			lastButtonKey = buttonKey;
			return count;
		},
		reset() {
			count = 0;
			lastTime = 0;
			lastX = 0;
			lastY = 0;
			lastButtonKey = null;
		},
	};
}

export function normalizePointerDevice(e: unknown): string {
	const ev = (e || {}) as PointerEventLike;
	if (ev.pointerType === "pen") {
		return "pen";
	}
	if (
		ev.changedTouches ||
		ev.touches ||
		(ev.pointerType && ev.pointerType !== "mouse")
	) {
		return "touch";
	}
	return "mouse";
}

function dispatchLeftClick(
	clickX: number,
	clickY: number,
	currentRect: DOMRect,
	device: string,
	clickTracker: ClickTrackerState | undefined,
	onGhostClick: unknown,
	onGhostMultipleClick: PointerUpOptionsLike["onGhostMultipleClick"],
	skipSingleIfMouseUpHandled: boolean = false,
) {
	const clickCount = clickTracker
		? clickTracker.registerClick(
				clickX,
				clickY,
				0,
				device === "touch" ? 24 : undefined,
			)
		: 1;

	if (skipSingleIfMouseUpHandled && clickCount === 1) {
		return;
	}

	if (clickCount >= 3) {
		onGhostMultipleClick?.(
			clickX,
			clickY,
			currentRect,
			clickCount,
			0,
			device,
			false,
		);
		return;
	}

	if (typeof onGhostClick === "function") {
		const clickType = clickCount === 2 ? "double" : "single";
		(
			onGhostClick as (
				x: number,
				y: number,
				rect: unknown,
				clickType?: "single" | "double",
				device?: string,
			) => unknown
		)(clickX, clickY, currentRect, clickType, device);
	}
}

export function handleGhostPointerUp(
	e: unknown,
	state: DragStateLike,
	target: HTMLElement,
	longPress: unknown,
	strokeTracker: unknown,
	nativeDrag: unknown,
	options: unknown,
	onGhostClick: unknown,
	onGhostDragEnd: unknown,
	onGhostMouseUp: unknown,
	clickTracker?: ClickTrackerState,
	dockTarget: HTMLElement = target,
	interactionRect?: unknown,
) {
	if (!state.isInteracting) return false;
	const ev = (e || {}) as PointerEventLike;
	const wasDragging = state.isDragging;
	state.isInteracting = false;
	target.classList.remove("is-dragging");
	dockTarget.classList.remove("is-dragging");

	const lp = longPress as LongPressLike;
	const st = strokeTracker as StrokeTrackerLike;
	const nd = nativeDrag as NativeDragLike;
	const opts = (options || {}) as PointerUpOptionsLike;

	lp.cancel();

	const touchPoint = ev.changedTouches?.[0] ?? ev.touches?.[0];
	const clientX = Number(ev.clientX ?? touchPoint?.clientX ?? state.startX);
	const clientY = Number(ev.clientY ?? touchPoint?.clientY ?? state.startY);
	const rect = (interactionRect ?? target.getBoundingClientRect()) as DOMRect;
	const button = ev.button !== undefined ? ev.button : 0;
	const device = normalizePointerDevice(ev);

	if (wasDragging && typeof onGhostDragEnd === "function") {
		(
			onGhostDragEnd as (
				x: number,
				y: number,
				r: unknown,
				b?: number,
				d?: string,
			) => unknown
		)(clientX, clientY, rect, button, device);
	}

	let mouseUpResult: unknown;
	if (typeof onGhostMouseUp === "function") {
		mouseUpResult = (
			onGhostMouseUp as (
				x: number,
				y: number,
				r: unknown,
				b: number,
				d: string,
			) => unknown
		)(clientX, clientY, rect, button, device);
	}

	if (lp.isTriggered() || st.isTriggered()) {
		clickTracker?.reset();
		return true;
	}

	const runClick = (mouseUpHandled: boolean) => {
		if (button === 0) {
			dispatchLeftClick(
				clientX,
				clientY,
				rect,
				device,
				clickTracker,
				onGhostClick,
				opts.onGhostMultipleClick,
				mouseUpHandled,
			);
		}
	};

	const isScriptHandled = (res: unknown): boolean => {
		if (!res || typeof res !== "object") return false;
		const r = res as { status?: number; value?: unknown; script?: unknown };
		return Boolean((r.status === 200 && r.value) || r.script);
	};

	if (nd.hasStarted()) {
		if (!state.hasMoved && button === 0) {
			if (
				mouseUpResult &&
				typeof (mouseUpResult as Promise<unknown>).then === "function"
			) {
				void (mouseUpResult as Promise<unknown>).then((r) => {
					runClick(isScriptHandled(r));
				});
			} else {
				runClick(isScriptHandled(mouseUpResult));
			}
		} else if (state.hasMoved) {
			clickTracker?.reset();
		}
		target.classList.remove("is-dragging");
		return true;
	}

	if (state.isDragging) {
		clickTracker?.reset();
		if (!isTauriAvailable()) {
			applyDockingSnap(dockTarget, globalThis.innerWidth);
		} else {
			dockTarget.classList.remove("is-docked-left", "is-docked-right");
			if (!isOverlayIpcAvailable() && !isSinglePageUi()) {
				void snapMainWindowOnDragEnd(
					target,
					Boolean((e as { ctrlKey?: boolean }).ctrlKey),
				);
			}
		}
	} else {
		if (restoreFromDocking(dockTarget, globalThis.innerWidth)) {
			return true;
		}

		if (
			mouseUpResult &&
			typeof (mouseUpResult as Promise<unknown>).then === "function"
		) {
			void (mouseUpResult as Promise<unknown>).then((r) => {
				runClick(isScriptHandled(r));
			});
		} else {
			runClick(isScriptHandled(mouseUpResult));
		}
	}
	return true;
}

let mainInitialPos: { x: number; y: number } | null = null;

export function getMainInitialPosition(): { x: number; y: number } | null {
	return mainInitialPos;
}

export function setMainInitialPositionIfUnset(
	pos: {
		x: number;
		y: number;
	} | null,
): void {
	if (
		mainInitialPos === null &&
		pos &&
		Number.isFinite(pos.x) &&
		Number.isFinite(pos.y)
	) {
		mainInitialPos = { x: pos.x, y: pos.y };
	}
}

export function captureMainInitialPosition(): void {
	if (!isTauriAvailable()) return;
	void Promise.resolve(getCurrentWindow().outerPosition())
		.then((pos) => {
			if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
				mainInitialPos = { x: pos.x, y: pos.y };
			}
		})
		.catch(() => {});
}

if (isTauriAvailable()) {
	void Promise.resolve(
		listen("character-position-reset", () => {
			captureMainInitialPosition();
		}),
	).catch(() => {});
}

async function snapMainWindowOnDragEnd(
	target: HTMLElement,
	isCtrlPressed: boolean,
): Promise<void> {
	if (isCtrlPressed) return;
	try {
		const currentWin = getCurrentWindow();
		const [pos, size, availRes, allWindowsRes] = await Promise.all([
			currentWin.outerPosition(),
			currentWin.outerSize(),
			availableMonitors().catch(() => null),
			getAllWindows().catch(() => null),
		]);
		const monitors: MonitorLike[] = Array.isArray(availRes)
			? availRes.filter((m): m is NonNullable<typeof m> => Boolean(m))
			: [];
		if (monitors.length === 0) {
			const mon = (await currentMonitor()) ?? (await primaryMonitor());
			if (mon) monitors.push(mon);
		}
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
		const otherWindows: SnapWindowRect[] = [];
		if (Array.isArray(allWindowsRes)) {
			const candidates = allWindowsRes.filter(
				(w) =>
					w &&
					w.label !== currentWin.label &&
					w.label.startsWith("subchar_window_"),
			);
			const rects = await Promise.all(
				candidates.map(async (w) => {
					try {
						if (!(await w.isVisible())) return null;
						const [wp, ws] = await Promise.all([
							w.outerPosition(),
							w.outerSize(),
						]);
						return ws.width > 0 && ws.height > 0
							? resolveOtherCharacterSnapRect(
									w.label,
									wp.x,
									wp.y,
									ws.width,
									ws.height,
								)
							: null;
					} catch {
						return null;
					}
				}),
			);
			for (const r of rects) {
				if (r) otherWindows.push(r);
			}
		}
		const imgEl =
			target.tagName === "IMG"
				? (target as HTMLImageElement)
				: (target.querySelector("img") ??
					(typeof document !== "undefined"
						? (document.querySelector(
								"#ghost-img, .ghost-container img",
							) as HTMLImageElement | null)
						: null));
		const charBounds = computeOpaqueImageBounds(
			imgEl,
			workArea.scaleFactor,
			true,
		);
		saveCharacterBoundsForSnap(currentWin.label, charBounds);
		const alignmentState = getScopeAlignmentState(0);
		const constrained = applyAlignmentDragConstraint({
			state: alignmentState,
			rawX: pos.x,
			rawY: pos.y,
			winWidth: size.width,
			winHeight: size.height,
			workArea,
			targetRect: getScopeAlignmentTargetRect(0),
		});
		const snapThreshold = Math.max(1, Math.round(12 * workArea.scaleFactor));
		const initialTarget = mainInitialPos ?? {
			x: workArea.x + workArea.width - size.width,
			y: workArea.y + workArea.height - size.height,
		};
		const snap = calculateCharacterSnap(
			constrained.x,
			constrained.y,
			size.width,
			size.height,
			charBounds,
			otherWindows,
			workArea,
			initialTarget,
			isCtrlPressed,
			snapThreshold,
		);
		const finalX = constrained.lockX ? constrained.x : snap.x;
		const finalY = constrained.lockY ? constrained.y : snap.y;
		if (alignmentState?.mode === "osuwari") {
			setScopeAlignmentState(
				0,
				updateOsuwariDragRatio(
					alignmentState,
					finalX,
					finalY,
					size.width,
					size.height,
					constrained.activeRect,
				),
			);
		}
		if (
			snap.snapXType !== "None" ||
			snap.snapYType !== "None" ||
			constrained.lockX ||
			constrained.lockY
		) {
			await currentWin.setPosition(
				new PhysicalPosition(Math.round(finalX), Math.round(finalY)),
			);
		}
	} catch {}
}
