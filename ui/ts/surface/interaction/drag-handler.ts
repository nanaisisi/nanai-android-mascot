import { startDraggingWindow } from "../../core/tauri-helper.js";
import {
	getAlignmentDragLock,
	getScopeAlignmentState,
} from "./drag/alignment.js";
import {
	DOCK_LEFT_THRESHOLD,
	DOCK_RESTORE_OFFSET,
	DOCK_RIGHT_THRESHOLD,
	DRAG_MIN_MOVE,
	DRAG_MIN_MOVE_TOUCH,
	DRAG_PADDING,
	getConfiguredStrokeThreshold,
	LONG_PRESS_DELAY,
	STROKE_THRESHOLD,
} from "./drag/constants.js";
import {
	applyDockingSnap,
	isElementDocked,
	restoreFromDocking,
} from "./drag/docking.js";
import {
	calculateClampedCoordinates,
	clampPosition,
	createNativeDragSession,
} from "./drag/drag-motion.js";
import {
	createClickTracker,
	handleGhostPointerUp,
	normalizePointerDevice,
} from "./drag/drag-pointer-up.js";
import {
	detectCircularGestureDirection,
	detectGestureDirection,
} from "./drag/gesture-geometry.js";
import { createLongPressController } from "./drag/long-press.js";
import { createStrokeTracker } from "./drag/stroke.js";
import {
	isPixelTransparent,
	resolveContainedImageRect,
} from "./transparency.js";

function getInteractionRect(target: HTMLElement):
	| DOMRect
	| {
			left: number;
			top: number;
			width: number;
			height: number;
			naturalWidth?: number;
			naturalHeight?: number;
	  } {
	const img = target.querySelector?.("img") as HTMLImageElement | null;
	if (img && typeof img.getBoundingClientRect === "function") {
		const imgRect = img.getBoundingClientRect();
		if (imgRect.width > 0 && imgRect.height > 0) {
			const contained = resolveContainedImageRect(
				imgRect,
				img.naturalWidth,
				img.naturalHeight,
			);
			return {
				...contained,
				...(img.naturalWidth > 0 ? { naturalWidth: img.naturalWidth } : {}),
				...(img.naturalHeight > 0 ? { naturalHeight: img.naturalHeight } : {}),
			};
		}
	}
	return target.getBoundingClientRect();
}

// Re-export submodules for direct usage
export {
	applyDockingSnap,
	calculateClampedCoordinates,
	clampPosition,
	createLongPressController,
	createNativeDragSession,
	createStrokeTracker,
	DOCK_LEFT_THRESHOLD,
	DOCK_RESTORE_OFFSET,
	DOCK_RIGHT_THRESHOLD,
	DRAG_MIN_MOVE,
	DRAG_PADDING,
	isElementDocked,
	LONG_PRESS_DELAY,
	restoreFromDocking,
	STROKE_THRESHOLD,
};

function resolveMoveTarget(target: HTMLElement): HTMLElement {
	return (target.closest?.(".character-slot") as HTMLElement | null) ?? target;
}

export interface DragOptions {
	onGhostMouseDown?: (
		x: number,
		y: number,
		rect: unknown,
		button: number,
		device: string,
	) => unknown;
	onGhostMouseUp?: (
		x: number,
		y: number,
		rect: unknown,
		button: number,
		device: string,
	) => unknown;
	onGhostDragStart?: (
		x: number,
		y: number,
		rect: unknown,
		button?: number,
		device?: string,
	) => unknown;
	onGhostDragEnd?: (
		x: number,
		y: number,
		rect: unknown,
		button?: number,
		device?: string,
	) => unknown;
	isNoDragAtPoint?: (x: number, y: number, rect: unknown) => boolean;
	onGhostMouseEx?: (
		type: "down" | "up",
		x: number,
		y: number,
		rect: unknown,
		button: string | number,
		device: string,
	) => void;
	onGhostMouseClickEx?: (
		x: number,
		y: number,
		rect: unknown,
		button: string | number,
		device: string,
		isDouble: boolean,
	) => void;
	onGhostMultipleClick?: (
		x: number,
		y: number,
		rect: unknown,
		count: number,
		button: number | string,
		device: string,
		isEx: boolean,
	) => void;
	onGhostGesture?: (
		startX: number,
		startY: number,
		endX: number,
		endY: number,
		direction: string,
		rect: unknown,
		angle?: number,
		device?: string,
	) => void;
	enableDocking?: boolean;
	[key: string]: unknown;
}

interface DragContext {
	toggleMenu?: () => void;
	isPixelTransparent?: (img: HTMLElement, x: number, y: number) => boolean;
	updateFollowPosition?: (x: number, y: number) => void;
	[key: string]: unknown;
}

type PointerEventEx = Event & {
	button?: number;
	clientX?: number;
	clientY?: number;
	screenX?: number;
	screenY?: number;
	pointerType?: string;
	changedTouches?: Array<{
		clientX?: number;
		clientY?: number;
		[key: string]: unknown;
	}>;
	touches?: Array<{
		clientX?: number;
		clientY?: number;
		[key: string]: unknown;
	}>;
	type?: string;
	[key: string]: unknown;
};

type ExtendedButtonName = "middle" | "xbutton1" | "xbutton2";

function getExtendedButtonName(
	button: number | undefined,
): ExtendedButtonName | null {
	switch (button) {
		case 1:
			return "middle";
		case 3:
			return "xbutton1";
		case 4:
			return "xbutton2";
		default:
			return null;
	}
}

function computeGestureAngle(
	startX: number,
	startY: number,
	endX: number,
	endY: number,
): number {
	const dx = endX - startX;
	const dy = endY - startY;
	if (dx === 0 && dy === 0) return 0;
	const deg = (Math.atan2(-dy, dx) * 180) / Math.PI;
	return Math.round(((deg % 360) + 360) % 360) % 360;
}

/**
 * ゴースト本体のドラッグ移動、スナップ退避、および部位撫で（Stroke）判定のセットアップ
 */
export function setupGhostDragging(
	target: HTMLElement,
	onGhostClick: unknown,
	onGhostStroke: unknown,
	options: DragOptions = {},
	context: DragContext = {},
) {
	if (!target) {
		return {
			isInteractingOrDragging: () => false,
			cleanup: () => {},
		};
	}

	const {
		onGhostMouseDown,
		onGhostMouseUp,
		onGhostDragStart,
		onGhostDragEnd,
		isNoDragAtPoint,
		onGhostMouseEx,
		onGhostMouseClickEx,
		onGhostMultipleClick,
		onGhostGesture,
	} = options;

	const dragInternalState = {
		isInteracting: false,
		isDragging: false,
		startX: 0,
		startY: 0,
		hasMoved: false,
	};
	let lastX = 0;
	let lastY = 0;
	let startScreenX = 0;
	let startScreenY = 0;
	let initialLeft = 0;
	let initialTop = 0;
	let rafPending = false;
	let lastTouchTimestamp = 0;
	let startDevice = "mouse";
	let suppressContextMenuUntil = 0;

	const leftClickTracker = createClickTracker(350, 10);
	const rightClickTracker = createClickTracker(350, 10);
	const exClickTracker = createClickTracker(350, 10);

	let activeExPress: {
		buttonName: ExtendedButtonName;
		startX: number;
		startY: number;
		device: string;
		hasMoved: boolean;
	} | null = null;

	const rightDragState = {
		active: false,
		startX: 0,
		startY: 0,
		hasMoved: false,
		device: "mouse",
		points: [] as Array<{ x: number; y: number }>,
	};

	const nativeDrag = createNativeDragSession();
	let overlayDragStarted = false;

	const longPress = createLongPressController({
		delay: LONG_PRESS_DELAY,
		onTrigger: () => {
			leftClickTracker.reset();
			context.toggleMenu?.();
		},
	});

	const strokeTracker = createStrokeTracker({
		threshold: getConfiguredStrokeThreshold(STROKE_THRESHOLD),
		onStroke: (clientX: unknown, clientY: unknown) => {
			leftClickTracker.reset();
			if (typeof onGhostStroke === "function") {
				const rect = getInteractionRect(target);
				(onGhostStroke as (x: unknown, y: unknown, rect: unknown) => unknown)(
					clientX,
					clientY,
					rect,
				);
			}
		},
	}) as {
		reset: () => void;
		addDistance: (dist: number, x: number, y: number) => void;
		isTriggered: () => boolean;
		[key: string]: unknown;
	};

	const checkTransparency = context.isPixelTransparent || isPixelTransparent;

	const onPointerDown = (evt: Event) => {
		const e = evt as PointerEventEx;
		const isTouchEvt = Boolean(
			e.type?.startsWith("touch") ||
				e.touches ||
				(e.pointerType && e.pointerType !== "mouse"),
		);
		if (isTouchEvt) {
			lastTouchTimestamp = Date.now();
		} else if (
			(e.type === "mousedown" || e.type === "pointerdown") &&
			Date.now() - lastTouchTimestamp < 600
		) {
			return;
		}

		const clientX = Number(e.clientX ?? e.touches?.[0]?.clientX ?? 0);
		const clientY = Number(e.clientY ?? e.touches?.[0]?.clientY ?? 0);
		const img = target.querySelector("img");

		const exButtonName = getExtendedButtonName(e.button);
		if (exButtonName) {
			if (img && checkTransparency(img, clientX, clientY)) {
				return;
			}
			if (e.cancelable) {
				e.preventDefault();
			}
			const device = normalizePointerDevice(e);
			activeExPress = {
				buttonName: exButtonName,
				startX: clientX,
				startY: clientY,
				device,
				hasMoved: false,
			};
			const rect = target.getBoundingClientRect();
			onGhostMouseEx?.("down", clientX, clientY, rect, exButtonName, device);
			return;
		}

		if (e.button === 2) {
			if (img && checkTransparency(img, clientX, clientY)) {
				return;
			}
			const device = normalizePointerDevice(e);
			rightDragState.active = true;
			rightDragState.startX = clientX;
			rightDragState.startY = clientY;
			rightDragState.hasMoved = false;
			rightDragState.device = device;
			rightDragState.points = [{ x: clientX, y: clientY }];
			onGhostMouseDown?.(
				clientX,
				clientY,
				getInteractionRect(target),
				1,
				device,
			);
			return;
		}

		if (e.button !== undefined && e.button !== 0) return;

		if (img && checkTransparency(img, clientX, clientY)) {
			return;
		}
		if (e.cancelable) {
			e.preventDefault();
		}

		dragInternalState.isInteracting = true;
		dragInternalState.isDragging = false;
		dragInternalState.hasMoved = false;
		overlayDragStarted = false;
		nativeDrag.reset();
		strokeTracker.reset();
		longPress.reset();

		if (nativeDrag.canStartNativeDrag(e.type || "")) {
			nativeDrag.startNativeDrag(() => dragInternalState.isInteracting);
		}

		dragInternalState.startX = clientX;
		dragInternalState.startY = clientY;
		startScreenX = Number(e.screenX ?? clientX);
		startScreenY = Number(e.screenY ?? clientY);
		lastX = clientX;
		lastY = clientY;
		startDevice = normalizePointerDevice(e);

		const rect = getInteractionRect(target);
		const moveTarget = resolveMoveTarget(target);
		const moveRect =
			moveTarget === target
				? target.getBoundingClientRect()
				: moveTarget.getBoundingClientRect();
		const parentRect = (
			moveTarget.offsetParent as HTMLElement | null
		)?.getBoundingClientRect?.() ?? { left: 0, top: 0 };
		initialLeft = moveRect.left - parentRect.left + moveRect.width / 2;
		initialTop = moveRect.top - parentRect.top + moveRect.height / 2;

		if (onGhostMouseDown) {
			const button = e.button !== undefined ? e.button : 0;
			const device = normalizePointerDevice(e);
			onGhostMouseDown(clientX, clientY, rect, button, device);
		}
		if (isNoDragAtPoint?.(clientX, clientY, rect)) {
			dragInternalState.isInteracting = false;
			nativeDrag.reset();
			return;
		}

		const isTouch = Boolean(
			e.touches || (e.pointerType && e.pointerType !== "mouse"),
		);
		if (isTouch) {
			longPress.start(
				() =>
					dragInternalState.isInteracting &&
					!dragInternalState.hasMoved &&
					!strokeTracker.isTriggered(),
			);
		}
	};

	const onPointerMove = (evt: Event) => {
		const e = evt as PointerEventEx;
		const isTouchEvt = Boolean(
			e.type?.startsWith("touch") ||
				e.touches ||
				(e.pointerType && e.pointerType !== "mouse"),
		);
		if (isTouchEvt) {
			lastTouchTimestamp = Date.now();
		} else if (
			(e.type === "mousemove" || e.type === "pointermove") &&
			Date.now() - lastTouchTimestamp < 600
		) {
			return;
		}

		if (activeExPress && !activeExPress.hasMoved) {
			const exX = Number(
				e.clientX ?? e.touches?.[0]?.clientX ?? activeExPress.startX,
			);
			const exY = Number(
				e.clientY ?? e.touches?.[0]?.clientY ?? activeExPress.startY,
			);
			if (
				Math.hypot(exX - activeExPress.startX, exY - activeExPress.startY) >
				DRAG_MIN_MOVE
			) {
				activeExPress.hasMoved = true;
			}
		}

		if (rightDragState.active) {
			const rX = Number(
				e.clientX ?? e.touches?.[0]?.clientX ?? rightDragState.startX,
			);
			const rY = Number(
				e.clientY ?? e.touches?.[0]?.clientY ?? rightDragState.startY,
			);
			rightDragState.points.push({ x: rX, y: rY });
			if (
				!rightDragState.hasMoved &&
				Math.hypot(rX - rightDragState.startX, rY - rightDragState.startY) >
					DRAG_MIN_MOVE
			) {
				rightDragState.hasMoved = true;
				onGhostDragStart?.(
					rX,
					rY,
					getInteractionRect(target),
					1,
					rightDragState.device,
				);
			}
		}

		if (!dragInternalState.isInteracting) return;

		const clientX = Number(e.clientX ?? e.touches?.[0]?.clientX ?? 0);
		const clientY = Number(e.clientY ?? e.touches?.[0]?.clientY ?? 0);

		const deltaX = clientX - dragInternalState.startX;
		const deltaY = clientY - dragInternalState.startY;
		const prevX = lastX;
		const prevY = lastY;
		const stepDist = Math.hypot(clientX - prevX, clientY - prevY);
		lastX = clientX;
		lastY = clientY;

		const minMove = isTouchEvt ? DRAG_MIN_MOVE_TOUCH : DRAG_MIN_MOVE;
		if (Math.hypot(deltaX, deltaY) > 4) {
			longPress.cancel();
		}
		if (!dragInternalState.hasMoved && Math.hypot(deltaX, deltaY) > minMove) {
			dragInternalState.hasMoved = true;
			longPress.cancel();
		}

		const moveTarget = resolveMoveTarget(target);
		const isDocked = isElementDocked(moveTarget);

		if (
			!isDocked &&
			!dragInternalState.isDragging &&
			!dragInternalState.hasMoved
		) {
			strokeTracker.addDistance(stepDist, clientX, clientY);
		}

		if (dragInternalState.hasMoved) {
			if (!dragInternalState.isDragging) {
				dragInternalState.isDragging = true;
				strokeTracker.reset();
				target.classList.add("is-dragging");
				if (moveTarget !== target) {
					moveTarget.classList.add("is-dragging");
					if (target.style) {
						target.style.left = "";
						target.style.top = "";
						target.style.transform = "";
					}
				}
				if (onGhostDragStart) {
					const rect = getInteractionRect(target);
					onGhostDragStart(clientX, clientY, rect, 0, startDevice);
				}
			}

			if (nativeDrag.hasStarted()) {
				const dpr =
					typeof globalThis.devicePixelRatio === "number" &&
					globalThis.devicePixelRatio > 0
						? globalThis.devicePixelRatio
						: 1;
				const nativeDx =
					typeof e.screenX === "number"
						? (e.screenX - startScreenX) * dpr
						: clientX - dragInternalState.startX;
				const nativeDy =
					typeof e.screenY === "number"
						? (e.screenY - startScreenY) * dpr
						: clientY - dragInternalState.startY;
				nativeDrag.moveNativeWindow(nativeDx, nativeDy);
				return;
			}

			if (isTouchEvt && e.cancelable) {
				e.preventDefault();
			}

			const overlayBridge = (
				globalThis as unknown as {
					__NANAI_OVERLAY_IPC__?: {
						moveWindowBy?: (dx: number, dy: number) => void;
						startDragging?: () => void;
					};
				}
			).__NANAI_OVERLAY_IPC__;
			if (overlayBridge?.startDragging) {
				if (!overlayDragStarted) {
					overlayDragStarted = true;
					try {
						overlayBridge.startDragging();
					} catch (_err) {
						void startDraggingWindow();
					}
				}
				return;
			}
			if (overlayBridge?.moveWindowBy) {
				const moveDx = clientX - prevX;
				const moveDy = clientY - prevY;
				if (moveDx !== 0 || moveDy !== 0) {
					overlayBridge.moveWindowBy(moveDx, moveDy);
				}
				return;
			}

			const offsetParent = moveTarget.offsetParent as HTMLElement | null;
			const boundsWidth = offsetParent?.clientWidth || globalThis.innerWidth;
			const boundsHeight = offsetParent?.clientHeight || globalThis.innerHeight;
			const { x: clampedX, y: clampedY } = calculateClampedCoordinates(
				initialLeft,
				initialTop,
				deltaX,
				deltaY,
				DRAG_PADDING,
				boundsWidth,
				boundsHeight,
			);
			const dragLock = getAlignmentDragLock(getScopeAlignmentState(0));
			const newX = dragLock.lockX ? initialLeft : clampedX;
			const newY = dragLock.lockY ? initialTop : clampedY;

			const applyDomPosition = () => {
				rafPending = false;
				if (!dragInternalState.isInteracting && !dragInternalState.isDragging)
					return;
				moveTarget.style.right = "auto";
				moveTarget.style.bottom = "auto";
				moveTarget.style.left = `${newX}px`;
				moveTarget.style.top = `${newY}px`;
				moveTarget.style.transform = "translate(-50%, -50%)";

				if (moveTarget === target) {
					context.updateFollowPosition?.(newX, newY);
				}
			};

			if (!rafPending) {
				rafPending = true;
				if (typeof requestAnimationFrame === "function") {
					requestAnimationFrame(applyDomPosition);
				} else {
					applyDomPosition();
				}
			}
		}
	};

	const onPointerUp = (evt: Event) => {
		const e = evt as PointerEventEx;
		const isTouchEvt = Boolean(
			e.type?.startsWith("touch") ||
				e.changedTouches ||
				e.touches ||
				(e.pointerType && e.pointerType !== "mouse"),
		);
		if (isTouchEvt) {
			lastTouchTimestamp = Date.now();
		} else if (
			(e.type === "mouseup" || e.type === "pointerup") &&
			Date.now() - lastTouchTimestamp < 600
		) {
			return;
		}

		const exButtonName = getExtendedButtonName(e.button);
		if (
			exButtonName &&
			activeExPress &&
			activeExPress.buttonName === exButtonName
		) {
			const press = activeExPress;
			activeExPress = null;
			const clientX = Number(e.clientX ?? press.startX);
			const clientY = Number(e.clientY ?? press.startY);
			const rect = target.getBoundingClientRect();
			const device =
				e.changedTouches || e.touches || e.pointerType
					? normalizePointerDevice(e)
					: press.device;
			onGhostMouseEx?.("up", clientX, clientY, rect, press.buttonName, device);

			const dx = clientX - press.startX;
			const dy = clientY - press.startY;
			const dist = Math.hypot(dx, dy);

			if (!press.hasMoved && dist <= DRAG_MIN_MOVE) {
				const count = exClickTracker.registerClick(
					clientX,
					clientY,
					press.buttonName,
				);
				if (count >= 3) {
					onGhostMultipleClick?.(
						clientX,
						clientY,
						rect,
						count,
						press.buttonName,
						device,
						true,
					);
				} else {
					onGhostMouseClickEx?.(
						clientX,
						clientY,
						rect,
						press.buttonName,
						device,
						count === 2,
					);
				}
			} else if (press.buttonName === "middle" && dist > 20) {
				const direction = detectGestureDirection(dx, dy);
				const angle = computeGestureAngle(
					press.startX,
					press.startY,
					clientX,
					clientY,
				);
				onGhostGesture?.(
					press.startX,
					press.startY,
					clientX,
					clientY,
					direction,
					rect,
					angle,
					device,
				);
				onGhostGesture?.(
					press.startX,
					press.startY,
					clientX,
					clientY,
					"end",
					rect,
					0,
					device,
				);
			}
			return;
		}

		if (e.button === 2 && rightDragState.active) {
			const startX = rightDragState.startX;
			const startY = rightDragState.startY;
			const wasMoved = rightDragState.hasMoved;
			const gesturePoints = rightDragState.points;
			const device =
				e.changedTouches || e.touches || e.pointerType
					? normalizePointerDevice(e)
					: rightDragState.device;
			rightDragState.active = false;
			rightDragState.hasMoved = false;
			rightDragState.points = [];
			const endX = Number(e.clientX ?? startX);
			const endY = Number(e.clientY ?? startY);
			const dx = endX - startX;
			const dy = endY - startY;
			const rect = getInteractionRect(target);

			if (wasMoved) {
				suppressContextMenuUntil = Date.now() + 150;
				rightClickTracker.reset();
				onGhostDragEnd?.(endX, endY, rect, 1, device);
			}

			const circularDir = detectCircularGestureDirection(gesturePoints);
			if (circularDir || Math.hypot(dx, dy) > 20) {
				suppressContextMenuUntil = Date.now() + 150;
				rightClickTracker.reset();
				const direction = circularDir ?? detectGestureDirection(dx, dy);
				const angle = circularDir
					? 0
					: computeGestureAngle(startX, startY, endX, endY);
				onGhostGesture?.(
					startX,
					startY,
					endX,
					endY,
					direction,
					rect,
					angle,
					device,
				);
				onGhostGesture?.(startX, startY, endX, endY, "end", rect, 0, device);
			} else {
				onGhostMouseUp?.(endX, endY, rect, 1, device);
				if (!wasMoved) {
					const count = rightClickTracker.registerClick(endX, endY, 1);
					if (count >= 3) {
						onGhostMultipleClick?.(endX, endY, rect, count, 1, device, false);
					} else if (typeof onGhostClick === "function") {
						const clickType = count === 2 ? "double" : "single";
						(
							onGhostClick as (
								x: number,
								y: number,
								r: unknown,
								clickType?: "single" | "double",
								device?: string,
								button?: number,
							) => unknown
						)(endX, endY, rect, clickType, device, 1);
					}
				}
			}
			return;
		}

		if (e.button !== undefined && e.button !== 0) {
			return;
		}

		rafPending = false;
		overlayDragStarted = false;
		const moveTarget = resolveMoveTarget(target);
		handleGhostPointerUp(
			evt,
			dragInternalState,
			target,
			longPress,
			strokeTracker,
			nativeDrag,
			options,
			onGhostClick,
			onGhostDragEnd,
			onGhostMouseUp,
			leftClickTracker,
			moveTarget,
			getInteractionRect(target),
		);
	};

	const onInteractionCancel = () => {
		rafPending = false;
		overlayDragStarted = false;
		dragInternalState.isInteracting = false;
		dragInternalState.isDragging = false;
		dragInternalState.hasMoved = false;
		activeExPress = null;
		rightDragState.active = false;
		rightDragState.hasMoved = false;
		longPress.cancel();
		strokeTracker.reset();
		nativeDrag.reset();
		leftClickTracker.reset();
		rightClickTracker.reset();
		exClickTracker.reset();
		target.classList.remove("is-dragging");
	};

	target.addEventListener("mousedown", onPointerDown as EventListener);
	globalThis.addEventListener("mousemove", onPointerMove as EventListener);
	globalThis.addEventListener("mouseup", onPointerUp as EventListener);

	target.addEventListener("touchstart", onPointerDown as EventListener, {
		passive: false,
	});
	globalThis.addEventListener("touchmove", onPointerMove as EventListener, {
		passive: false,
	});
	globalThis.addEventListener("touchend", onPointerUp as EventListener);
	globalThis.addEventListener(
		"touchcancel",
		onInteractionCancel as EventListener,
	);
	globalThis.addEventListener("blur", onInteractionCancel as EventListener);

	const cleanup = () => {
		longPress.cleanup();
		leftClickTracker.reset();
		rightClickTracker.reset();
		exClickTracker.reset();
		activeExPress = null;
		rightDragState.active = false;
		rightDragState.hasMoved = false;
		overlayDragStarted = false;
		target.removeEventListener("mousedown", onPointerDown as EventListener);
		globalThis.removeEventListener("mousemove", onPointerMove as EventListener);
		globalThis.removeEventListener("mouseup", onPointerUp as EventListener);

		target.removeEventListener("touchstart", onPointerDown as EventListener);
		globalThis.removeEventListener("touchmove", onPointerMove as EventListener);
		globalThis.removeEventListener("touchend", onPointerUp as EventListener);
		globalThis.removeEventListener(
			"touchcancel",
			onInteractionCancel as EventListener,
		);
		globalThis.removeEventListener(
			"blur",
			onInteractionCancel as EventListener,
		);
	};

	return {
		isInteractingOrDragging: () =>
			dragInternalState.isInteracting || dragInternalState.isDragging,
		shouldSuppressContextMenu: () => Date.now() < suppressContextMenuUntil,
		cleanup,
	};
}
