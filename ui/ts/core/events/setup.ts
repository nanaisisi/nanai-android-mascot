import {
	handleDomDropEvent,
	handleDroppedPaths,
} from "../actions/drag-drop-archive.js";
import {
	applyCharacterScaleToDom,
	getProfileSetting,
	getProfileState,
	setProfileSetting,
	setProfileState,
} from "../app-settings.js";
import {
	emit,
	frontendLog,
	invoke,
	isOverlayWindow,
	isTauriAvailable,
	listen,
} from "../tauri-helper.js";
import {
	type BalloonChoiceApp,
	requestDispatchBalloonAnchor,
	requestDispatchBalloonChoice,
} from "./ghost-bridge.js";
import { extractShioriScript } from "./mouse/click.js";
import {
	clearPartTracking,
	resetPartTracking,
	trackPartTransition,
} from "./mouse/hover.js";
import {
	type CollisionOverlayController,
	requestRenderCollisionOverlayForScope,
} from "./surface-bridge.js";
import { requestBalloonContextMenu } from "./ui-bridge.js";

type SetupAppContext = import("../../../main.js").NanaiAndroidMascotApp & {
	onGhostClick: (
		x?: number,
		y?: number,
		rect?: unknown,
		scopeId?: number,
		clickType?: "single" | "double",
		device?: string,
		button?: number,
	) => unknown;
	onGhostMouseEnter?: (
		x?: number,
		y?: number,
		rect?: unknown,
		scopeId?: number,
		isWindow?: boolean,
		device?: string,
	) => unknown;
	onGhostMouseLeave?: (
		x?: number,
		y?: number,
		rect?: unknown,
		scopeId?: number,
		isWindow?: boolean,
		device?: string,
	) => unknown;
	onGhostMouseEx?: (
		type: string,
		x?: number,
		y?: number,
		rect?: unknown,
		button?: string | number,
		device?: string,
		scopeId?: number,
	) => unknown;
	onGhostMouseClickEx?: (
		x?: number,
		y?: number,
		rect?: unknown,
		button?: string | number,
		device?: string,
		scopeId?: number,
		isDouble?: boolean,
	) => unknown;
	onGhostMultipleClick?: (
		x?: number,
		y?: number,
		rect?: unknown,
		count?: number,
		button?: number | string,
		device?: string,
		scopeId?: number,
		isEx?: boolean,
	) => unknown;
	onGhostGesture?: (
		startX: number,
		startY: number,
		startPart: string,
		endX: number,
		endY: number,
		endPart: string,
		direction: string,
		scopeId?: number,
		angle?: number,
		device?: string,
	) => unknown;
	getCollisionInfo?: (
		x?: number,
		y?: number,
		rect?: unknown,
		scopeId?: number,
	) => { name?: string; canvasX?: number; canvasY?: number; scopeId?: number };
};

interface GhostMouseEventPayload {
	type?: string;
	scopeId?: number;
	clientX?: number;
	clientY?: number;
	rect?: unknown;
	count?: number;
	button?: number | string;
	device?: string;
	isEx?: boolean;
	isDouble?: boolean;
	delta?: number;
	isWindow?: boolean;
	startX?: number;
	startY?: number;
	endX?: number;
	endY?: number;
	direction?: string;
	angle?: number;
}

function dispatchGestureWithCollision(
	app: SetupAppContext,
	startX: number | undefined,
	startY: number | undefined,
	endX: number | undefined,
	endY: number | undefined,
	direction: string,
	rect: unknown,
	scopeId: number,
	angle?: number,
	device: string = "mouse",
) {
	const startCol = app.getCollisionInfo?.(startX, startY, rect, scopeId);
	const endCol = app.getCollisionInfo?.(endX, endY, rect, scopeId);
	app.onGhostGesture?.(
		startCol?.canvasX ?? startX ?? 0,
		startCol?.canvasY ?? startY ?? 0,
		startCol?.name || "",
		endCol?.canvasX ?? endX ?? 0,
		endCol?.canvasY ?? endY ?? 0,
		endCol?.name || "",
		direction,
		scopeId,
		angle,
		device,
	);
}

const handledBalloonClickEvents = new WeakSet<object>();

function resolveBalloonElementFromTarget(
	target: HTMLElement | null | undefined,
): HTMLElement | null {
	return (
		(target?.closest?.(
			".balloon-display, .kero-balloon, [id='balloon-display'], [id='kero-balloon-display'], [id^='char-balloon-display-']",
		) as HTMLElement | null | undefined) ?? null
	);
}

function resolveBalloonScopeFromTarget(
	target: HTMLElement | null | undefined,
): number {
	const balloonEl = resolveBalloonElementFromTarget(target);
	if (!balloonEl) return 0;
	if (
		balloonEl.id === "kero-balloon-display" ||
		balloonEl.classList?.contains("kero-balloon") ||
		balloonEl.classList?.contains("char-balloon-1")
	) {
		return 1;
	}
	const idMatch = /^char-balloon-display-(\d+)$/.exec(balloonEl.id || "");
	if (idMatch) {
		return Number.parseInt(idMatch[1], 10);
	}
	const clsMatch = /\bchar-balloon-(\d+)\b/.exec(balloonEl.className || "");
	if (clsMatch) {
		return Number.parseInt(clsMatch[1], 10);
	}
	return 0;
}

function isInteractiveBalloonClickTarget(
	target: HTMLElement | null | undefined,
): boolean {
	return Boolean(
		target?.closest?.(
			"a, button, input, textarea, select, .balloon-choice-btn, .balloon-anchor, .balloon-scroll-arrow",
		),
	);
}

function handleBalloonTapAction(
	appContext: SetupAppContext & {
		sakuraPlayer?: { isPlaying?: boolean; skip?: () => void };
		hideBalloon?: (scopeId?: number, reason?: string) => void;
	},
	scopeId: number,
	event?: Event | null,
	balloonEl?: HTMLElement | null,
) {
	if (event && typeof event === "object") {
		if (handledBalloonClickEvents.has(event)) return;
		const target = (event as { target?: HTMLElement | null }).target ?? null;
		if (isInteractiveBalloonClickTarget(target)) return;
		const resolvedEl = balloonEl ?? resolveBalloonElementFromTarget(target);
		if (resolvedEl?.dataset?.justDragged === "1") return;
		if (resolvedEl?.querySelector?.(".balloon-inputbox-form")) return;
		handledBalloonClickEvents.add(event);
	}
	const activeBoxes = (
		appContext.modalDialogController as
			| { activeBoxes?: Map<string, unknown> }
			| null
			| undefined
	)?.activeBoxes;
	if (activeBoxes && activeBoxes.size > 0) return;
	if (appContext.sakuraPlayer?.isPlaying) {
		appContext.sakuraPlayer.skip?.();
	} else {
		appContext.hideBalloon?.(scopeId, "close");
	}
}

export const setupMethods = {
	async setupEventListeners() {
		if (
			(this as unknown as { _eventListenersSet?: boolean })._eventListenersSet
		) {
			return;
		}
		(this as unknown as { _eventListenersSet?: boolean })._eventListenersSet =
			true;

		(
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp
		).setupGhostInteractions();
		(
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp
		).setupUiButtons();
		(
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp
		).setupGlobalListeners();
		await (
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp
		).setupExternalMenuListeners();
	},

	setupGhostInteractions(
		targetEl?: HTMLElement | null,
		targetScopeId?: number,
	) {
		const app = this as unknown as SetupAppContext & {
			_boundGhostElements?: WeakSet<object>;
		};
		app._boundGhostElements ??= new WeakSet<object>();
		const boundElements = app._boundGhostElements;
		const bind = (el: HTMLElement | null | undefined, scopeId: number) => {
			if (!el || !app.interactionManager || boundElements.has(el)) return;
			boundElements.add(el);
			const dragResult = app.interactionManager.setupDragging(
				el,
				(
					x: number,
					y: number,
					rect: unknown,
					clickType?: "single" | "double",
					device?: string,
					button?: number,
				) =>
					button !== undefined
						? app.onGhostClick(x, y, rect, scopeId, clickType, device, button)
						: device !== undefined
							? app.onGhostClick(x, y, rect, scopeId, clickType, device)
							: app.onGhostClick(x, y, rect, scopeId, clickType),
				(x: number, y: number, rect: unknown, device?: string) => {
					void trackPartTransition(app, x, y, rect, scopeId);
					return app.onGhostStroke(x, y, rect, scopeId, device);
				},
				{
					onGhostMouseDown: (
						x: number,
						y: number,
						rect: unknown,
						button: number,
						device: string,
					) => app.onGhostMouseDown(x, y, rect, button, device, scopeId),
					onGhostMouseUp: (
						x: number,
						y: number,
						rect: unknown,
						button: number,
						device: string,
					) => app.onGhostMouseUp(x, y, rect, button, device, scopeId),
					onGhostMouseEx: (
						type: string,
						x: number,
						y: number,
						rect: unknown,
						button: string | number,
						device: string,
					) => app.onGhostMouseEx?.(type, x, y, rect, button, device, scopeId),
					onGhostMouseClickEx: (
						x: number,
						y: number,
						rect: unknown,
						button: string | number,
						device: string,
						isDouble: boolean,
					) =>
						app.onGhostMouseClickEx?.(
							x,
							y,
							rect,
							button,
							device,
							scopeId,
							isDouble,
						),
					onGhostMultipleClick: (
						x: number,
						y: number,
						rect: unknown,
						count: number,
						button: number | string,
						device: string,
						isEx: boolean,
					) =>
						app.onGhostMultipleClick?.(
							x,
							y,
							rect,
							count,
							button,
							device,
							scopeId,
							isEx,
						),
					onGhostWheel: (
						x: number,
						y: number,
						rect: unknown,
						delta: number,
						device?: string,
					) => app.onGhostWheel(x, y, rect, delta, scopeId, device),
					scopeId,
					onGhostDragStart: (
						x: number,
						y: number,
						rect: unknown,
						button?: number,
						device?: string,
					) => app.onGhostDragStart(x, y, rect, scopeId, button, device),
					onGhostDragEnd: (
						x: number,
						y: number,
						rect: unknown,
						button?: number,
						device?: string,
					) => app.onGhostDragEnd(x, y, rect, scopeId, button, device),
					onGhostHover: (
						x: number,
						y: number,
						rect: unknown,
						device?: string,
					) => {
						void trackPartTransition(app, x, y, rect, scopeId);
						return app.onGhostHover(x, y, rect, scopeId, device);
					},
					onGhostMouseEnter: (
						x: number,
						y: number,
						rect: unknown,
						isWindow?: boolean,
						device?: string,
					) => app.onGhostMouseEnter?.(x, y, rect, scopeId, isWindow, device),
					onGhostMouseLeave: (
						x: number,
						y: number,
						rect: unknown,
						isWindow?: boolean,
						device?: string,
					) => {
						if (isWindow) {
							void resetPartTracking(app, scopeId, x, y, rect);
						} else {
							clearPartTracking(app, scopeId);
						}
						return app.onGhostMouseLeave?.(
							x,
							y,
							rect,
							scopeId,
							isWindow,
							device,
						);
					},
					onGhostGesture: (
						startX: number,
						startY: number,
						endX: number,
						endY: number,
						direction: string,
						rect: unknown,
						angle?: number,
						device?: string,
					) =>
						dispatchGestureWithCollision(
							app,
							startX,
							startY,
							endX,
							endY,
							direction,
							rect,
							scopeId,
							angle,
							device,
						),
					resolveCollisionPart: (x: number, y: number, rect: DOMRect) =>
						app.getCollisionInfo?.(x, y, rect, scopeId)?.name || undefined,
					isNoDragAtPoint: (x: number, y: number, rect: unknown) => {
						const part = app.getCollisionInfo?.(x, y, rect, scopeId)?.name;
						if (!part) return false;
						const sm = app.surfaceManager as unknown as
							| {
									isNoDragCollision?: (
										scopeId: number,
										part: string,
									) => boolean;
							  }
							| undefined;
						return Boolean(sm?.isNoDragCollision?.(scopeId, part));
					},
				},
			);
			el.addEventListener("contextmenu", (e: MouseEvent) => {
				e.preventDefault();
				e.stopPropagation();
				const suppress = (
					dragResult as
						| { shouldSuppressContextMenu?: () => boolean }
						| undefined
				)?.shouldSuppressContextMenu?.();
				if (suppress) return;
				const img = el.querySelector?.("img") as HTMLElement | null;
				if (
					img &&
					app.interactionManager?.isPixelTransparent?.(
						img,
						e.clientX,
						e.clientY,
					)
				) {
					return;
				}
				const rect =
					img?.getBoundingClientRect?.() ?? el.getBoundingClientRect();
				const part = app.getCollisionInfo?.(
					e.clientX,
					e.clientY,
					rect,
					scopeId,
				)?.name;
				const sm = app.surfaceManager as unknown as
					| {
							isNoContextMenuCollision?: (
								scopeId: number,
								part: string,
							) => boolean;
					  }
					| undefined;
				if (part && sm?.isNoContextMenuCollision?.(scopeId, part)) {
					return;
				}
				app.toggleMenu(e.screenX, e.screenY, scopeId);
			});
		};
		if (targetEl && typeof targetScopeId === "number") {
			bind(targetEl, targetScopeId);
			return;
		}
		bind(
			app.elements?.ghostDisplay ??
				(typeof document !== "undefined"
					? document.getElementById("ghost-display")
					: null),
			0,
		);
		bind(
			app.elements?.keroDisplay ??
				(typeof document !== "undefined"
					? document.getElementById("kero-display")
					: null),
			1,
		);

		const bindBalloon = (
			el: HTMLElement | null | undefined,
			scopeId: number,
		) => {
			if (!el) return;
			const handler = (e: MouseEvent) => {
				e.preventDefault();
				e.stopPropagation();
				const posX = e.clientX || e.pageX || 100;
				const posY = e.clientY || e.pageY || 100;
				void requestBalloonContextMenu({
					x: posX,
					y: posY,
					scopeId,
					app: this,
				});
				return false;
			};
			el.addEventListener("contextmenu", handler, true);
		};

		bindBalloon(
			(this as unknown as import("../../../main.js").NanaiAndroidMascotApp)
				.elements?.balloonDisplay ||
				(typeof document !== "undefined"
					? document.getElementById("balloon-display")
					: null),
			0,
		);
		bindBalloon(
			(this as unknown as import("../../../main.js").NanaiAndroidMascotApp)
				.elements?.keroBalloonDisplay ||
				(typeof document !== "undefined"
					? document.getElementById("kero-balloon-display")
					: null),
			1,
		);

		if (
			typeof document !== "undefined" &&
			typeof document.querySelectorAll === "function"
		) {
			document.querySelectorAll(".balloon-display").forEach((el, idx) => {
				bindBalloon(el as HTMLElement, idx);
			});
		}
	},

	setupUiButtons() {
		(
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp
		).elements?.menuBtn?.addEventListener("click", (e: MouseEvent) => {
			e.stopPropagation();
			const menuBtn = (
				this as unknown as import("../../../main.js").NanaiAndroidMascotApp
			).elements?.menuBtn;
			if (!menuBtn) return;
			const rect = menuBtn.getBoundingClientRect();
			const sX = (globalThis as unknown as { screenX?: number }).screenX ?? 0;
			const sY = (globalThis as unknown as { screenY?: number }).screenY ?? 0;
			(
				this as unknown as import("../../../main.js").NanaiAndroidMascotApp
			).toggleMenu(e.screenX || sX + rect.right, e.screenY || sY + rect.bottom);
		});

		const app =
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp;
		const androidBtn = app.elements?.androidMenuBtn;
		const androidPanel = app.elements?.androidMenuPanel;
		const readScalePercent = (
			settingKey: "shellScale" | "balloonScale",
			legacyKey: string,
		): number => {
			const fromSettings = (
				app.settings as Record<string, unknown> | undefined
			)?.[settingKey];
			const parsedSettings =
				fromSettings !== undefined && fromSettings !== null
					? Number.parseInt(String(fromSettings), 10)
					: Number.NaN;
			if (Number.isFinite(parsedSettings) && parsedSettings > 0) {
				return parsedSettings;
			}
			const fromProfile = getProfileSetting<string | number>(settingKey);
			const parsedProfile =
				fromProfile !== undefined && fromProfile !== null
					? Number.parseInt(String(fromProfile), 10)
					: Number.NaN;
			if (Number.isFinite(parsedProfile) && parsedProfile > 0) {
				return parsedProfile;
			}
			const raw = getProfileState(legacyKey) || getProfileState(settingKey);
			const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
			if (Number.isFinite(parsed) && parsed > 0) return parsed;
			return 100;
		};
		const syncAndroidScaleLabels = () => {
			const shellValEl = document.getElementById("android-shell-scale-value");
			if (shellValEl) {
				shellValEl.textContent = `${readScalePercent("shellScale", "nanai_shell_scale")}%`;
			}
			const balloonValEl = document.getElementById(
				"android-balloon-scale-value",
			);
			if (balloonValEl) {
				balloonValEl.textContent = `${readScalePercent("balloonScale", "nanai_balloon_scale")}%`;
			}
		};
		const closeAndroidMenu = () => {
			if (androidPanel) {
				androidPanel.hidden = true;
			}
			androidBtn?.setAttribute("aria-expanded", "false");
		};
		androidBtn?.addEventListener("click", (e: MouseEvent) => {
			e.stopPropagation();
			if (!androidPanel) return;
			const nextOpen = androidPanel.hidden;
			if (nextOpen && app.elements?.menuContainer) {
				app.elements.menuContainer.style.display = "none";
			}
			if (nextOpen) {
				syncAndroidScaleLabels();
			}
			androidPanel.hidden = !nextOpen;
			androidBtn.setAttribute("aria-expanded", nextOpen ? "true" : "false");
		});
		androidPanel?.addEventListener("click", (e: MouseEvent) => {
			e.stopPropagation();
			const scaleBtn = (e.target as HTMLElement | null)?.closest?.(
				"[data-android-scale]",
			) as HTMLElement | null;
			const scaleSpec = scaleBtn?.dataset?.androidScale;
			if (scaleSpec) {
				const [kind, op] = scaleSpec.split(":");
				const isBalloon = kind === "balloon";
				const current = readScalePercent(
					isBalloon ? "balloonScale" : "shellScale",
					isBalloon ? "nanai_balloon_scale" : "nanai_shell_scale",
				);
				const nextRaw =
					op === "100" ? 100 : current + (Number.parseInt(op, 10) || 0);
				const next = Math.max(25, Math.min(300, nextRaw));
				if (app.settings) {
					(app.settings as Record<string, unknown>)[
						isBalloon ? "balloonScale" : "shellScale"
					] = String(next);
					(app as { saveSettings?: () => void }).saveSettings?.();
				}
				setProfileSetting(
					isBalloon ? "balloonScale" : "shellScale",
					String(next),
				);
				setProfileState(
					isBalloon ? "nanai_balloon_scale" : "nanai_shell_scale",
					String(next),
				);
				void app.handleMenuAction(
					isBalloon ? `balloon-scale-${next}` : `scale-${next}`,
				);
				syncAndroidScaleLabels();
				return;
			}

			const target = (e.target as HTMLElement | null)?.closest?.(
				"[data-android-action]",
			) as HTMLElement | null;
			const action = target?.dataset?.androidAction;
			if (!action) return;
			closeAndroidMenu();
			switch (action) {
				case "toggle-overlay": {
					void (async () => {
						try {
							if (isOverlayWindow()) {
								frontendLog("オーバーレイ表示を終了し、アプリ画面へ戻ります");
								await invoke("setup_foreground_service", { enabled: false });
								return;
							}
							const granted = await invoke<boolean>(
								"get_overlay_permission_state",
							).catch((err) => {
								frontendLog(
									`get_overlay_permission_state failed: ${err}`,
									"warn",
								);
								return false;
							});
							if (!granted) {
								frontendLog("オーバーレイ権限が未許可のため設定画面を開きます");
								await invoke("request_overlay_permission");
								return;
							}
							frontendLog("オーバーレイ表示へ切り替えます");
							await invoke("setup_foreground_service", { enabled: true });
						} catch (err) {
							frontendLog(`toggle-overlay failed: ${err}`, "warn");
							console.warn("toggle-overlay failed:", err);
						}
					})();
					break;
				}
				case "import-nar":
					void app.handleMenuAction("open-file");
					break;
				case "ghost-manager":
					app.modalManager?.show("ghost-modal-content");
					break;
				case "balloon-manager":
					app.modalManager?.show("balloon-modal-content");
					break;
				case "command-palette":
				case "shell-scale-other":
				case "balloon-scale-other":
				case "reset-shell-position":
				case "reset-balloon-position":
				case "settings":
				case "license":
				case "close-all":
					void app.handleMenuAction(action);
					break;
			}
		});

		(
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp
		).elements?.quickBubble?.addEventListener("click", (e: MouseEvent) => {
			e.stopPropagation();
			(
				this as unknown as import("../../../main.js").NanaiAndroidMascotApp
			).toggleQuickActionsPanel();
		});

		const quick: Record<string, () => void> = {
			"qa-talk-btn": () =>
				(
					this as unknown as import("../../../main.js").NanaiAndroidMascotApp
				).onGhostClick(),
			"qa-ghost-btn": () =>
				(
					this as unknown as import("../../../main.js").NanaiAndroidMascotApp
				).switchToNextGhost(),
			"qa-balloon-btn": () =>
				(
					this as unknown as import("../../../main.js").NanaiAndroidMascotApp
				).handleMenuAction("balloon"),
			"qa-minimize-btn": () =>
				(
					this as unknown as import("../../../main.js").NanaiAndroidMascotApp
				).handleMenuAction("minimize"),
		};
		for (const [id, fn] of Object.entries(quick)) {
			document
				.getElementById(id)
				?.addEventListener("click", (e: MouseEvent) => {
					e.stopPropagation();
					(
						this as unknown as import("../../../main.js").NanaiAndroidMascotApp
					).hideQuickActionsPanel();
					fn();
				});
		}

		const appForBalloon = this as unknown as SetupAppContext & {
			sakuraPlayer?: { isPlaying?: boolean; skip?: () => void };
			hideBalloon?: (scopeId?: number, reason?: string) => void;
			elements?: {
				balloonDisplay?: HTMLElement | null;
				keroBalloonDisplay?: HTMLElement | null;
			};
		};
		const bindBalloonClick = (
			el: HTMLElement | null | undefined,
			scopeId: number,
		) => {
			el?.addEventListener("click", (e?: Event) => {
				handleBalloonTapAction(appForBalloon, scopeId, e ?? null, el);
			});
		};
		bindBalloonClick(appForBalloon.elements?.balloonDisplay, 0);
		bindBalloonClick(appForBalloon.elements?.keroBalloonDisplay, 1);
	},

	setupGlobalListeners() {
		document.addEventListener("click", (e: MouseEvent) => {
			const target = (e?.target as HTMLElement | null) ?? null;
			const balloonEl = resolveBalloonElementFromTarget(target);
			if (balloonEl) {
				const scopeId = resolveBalloonScopeFromTarget(target);
				handleBalloonTapAction(
					this as unknown as SetupAppContext & {
						sakuraPlayer?: { isPlaying?: boolean; skip?: () => void };
						hideBalloon?: (scopeId?: number, reason?: string) => void;
					},
					scopeId,
					e,
					balloonEl,
				);
			}
			(
				this as unknown as import("../../../main.js").NanaiAndroidMascotApp
			).hideMenu();
			(
				this as unknown as import("../../../main.js").NanaiAndroidMascotApp
			).hideQuickActionsPanel();
		});

		const globalContextMenuHandler = (e: MouseEvent) => {
			const target = e.target as HTMLElement | null;
			const isInput =
				target &&
				(target.tagName === "INPUT" ||
					target.tagName === "TEXTAREA" ||
					target.isContentEditable);
			const isCharacterTarget = Boolean(
				target?.closest?.(
					".ghost-display, .character-slot, .ghost-character, #ghost-display, #kero-display, [id^='char-display-']",
				),
			);
			const isCalendarTarget = Boolean(
				target?.closest?.("#calendar-window, .calendar-window"),
			);
			const calendarWin =
				!isCalendarTarget &&
				target?.closest?.(".modal-overlay, .modal") &&
				typeof document !== "undefined" &&
				typeof document.querySelector === "function"
					? document.querySelector("#calendar-window")
					: null;
			if (calendarWin) {
				e.preventDefault?.();
				e.stopPropagation?.();
				if (typeof MouseEvent === "function") {
					calendarWin.dispatchEvent(
						new MouseEvent("contextmenu", {
							bubbles: true,
							cancelable: true,
							clientX: e.clientX,
							clientY: e.clientY,
							screenX: e.screenX,
							screenY: e.screenY,
						}),
					);
				}
				return;
			}
			if (isCharacterTarget || isCalendarTarget) {
				if (isCharacterTarget) e.preventDefault?.();
				return;
			}
			if (!isInput) {
				e.preventDefault?.();
				e.stopPropagation?.();
			}

			const isBalloonClick = Boolean(
				target?.closest?.(
					".balloon-display, .balloon, .balloon-text, .kero-balloon, [id*='balloon'], [class*='balloon']",
				),
			);

			const posX = e.clientX || e.pageX || 100;
			const posY = e.clientY || e.pageY || 100;
			const sX = e.screenX || posX;
			const sY = e.screenY || posY;

			console.log(
				`🖱️ [ContextMenu Event] 右クリック検知: isBalloon=${isBalloonClick}, target=${target?.tagName}#${target?.id}.${target?.className}, posX=${posX}, posY=${posY}`,
			);
			frontendLog(
				`🖱️ [ContextMenu Event] 右クリック検知: isBalloon=${isBalloonClick}, target=${target?.tagName}#${target?.id}.${target?.className}, posX=${posX}, posY=${posY}`,
			);

			if (isBalloonClick) {
				const scopeId = resolveBalloonScopeFromTarget(target);

				void requestBalloonContextMenu({
					x: posX,
					y: posY,
					screenX: sX,
					screenY: sY,
					scopeId,
					app: this,
				});
				return false;
			}
			if (!isInput) {
				(
					this as unknown as import("../../../main.js").NanaiAndroidMascotApp
				).toggleMenu(sX, sY);
			}
			return false;
		};

		document.addEventListener("contextmenu", globalContextMenuHandler, true);
		if (typeof window !== "undefined") {
			window.addEventListener("contextmenu", globalContextMenuHandler, true);
			try {
				(window as unknown as { oncontextmenu?: unknown }).oncontextmenu =
					globalContextMenuHandler;
			} catch (_) {}
		}
		try {
			(document as unknown as { oncontextmenu?: unknown }).oncontextmenu =
				globalContextMenuHandler;
		} catch (_) {}

		document.addEventListener("keydown", (e: KeyboardEvent) => {
			const key = e.key.toLowerCase();
			if (e.key === "Escape") {
				(
					this as unknown as import("../../../main.js").NanaiAndroidMascotApp
				).modalManager?.hide();
				(
					this as unknown as import("../../../main.js").NanaiAndroidMascotApp
				).hideMenu();
			} else if ((e.ctrlKey || e.metaKey) && e.shiftKey && key === "p") {
				e.preventDefault();
				(
					this as unknown as import("../../../main.js").NanaiAndroidMascotApp
				).handleMenuAction?.("command-palette");
			} else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && key === "i") {
				e.preventDefault();
				(
					this as unknown as import("../../../main.js").NanaiAndroidMascotApp
				).handleMenuAction?.("minimize");
			} else if ((e.ctrlKey || e.metaKey) && (key === "w" || key === "q")) {
				e.preventDefault();
				(
					this as unknown as import("../../../main.js").NanaiAndroidMascotApp
				).closeApp();
			} else if (
				e.ctrlKey &&
				e.shiftKey &&
				(e.key === "F10" || key === "f10")
			) {
				e.preventDefault();
				if (isTauriAvailable()) {
					void invoke("reset_balloon_positions").catch(() => {});
				}
			}
		});
	},

	async setupExternalMenuListeners() {
		const app = this as unknown as SetupAppContext;
		const forward = (event: unknown) => {
			const data = (
				event as { payload?: { action?: string; payload?: { scope?: number } } }
			)?.payload;
			if (!data) return;
			if (data.action === "request-sync") {
				const reqScope = data.payload?.scope ?? 0;
				app.syncMenuGhosts(reqScope);
				return;
			}
			if (data.action) {
				app.handleMenuAction(data.action, data.payload);
			}
		};
		await listen("menu-action", forward);
		await listen("native-menu-action", forward);
		await listen("modal-close-requested", () => {
			app.modalManager?.hide?.();
			const devPalette = document.getElementById("nanai-dev-palette-window");
			if (devPalette) {
				devPalette.remove();
			}
			const cmdPalette = document.getElementById("nanai-command-palette");
			if (cmdPalette) {
				cmdPalette.remove();
			}
		});
		await listen("mcp-play-script", (event: unknown) => {
			const script = (event as { payload?: { script?: unknown } })?.payload
				?.script;
			if (typeof script === "string" && script.length > 0) {
				void (
					app as unknown as {
						playSakuraScript?: (s: string) => unknown;
					}
				).playSakuraScript?.(script);
			}
		});

		await listen("character-scale-changed", (event: unknown) => {
			const payload = (
				event as {
					payload?: {
						scale?: unknown;
						scalePercent?: unknown;
						scale_percent?: unknown;
					};
				}
			)?.payload;
			if (!payload) return;
			let scalePercent: number | null = null;
			if (
				typeof payload.scalePercent === "number" &&
				Number.isFinite(payload.scalePercent)
			) {
				scalePercent = Math.round(payload.scalePercent);
			} else if (
				typeof payload.scale_percent === "number" &&
				Number.isFinite(payload.scale_percent)
			) {
				scalePercent = Math.round(payload.scale_percent);
			} else if (
				typeof payload.scale === "number" &&
				Number.isFinite(payload.scale)
			) {
				scalePercent = Math.round(
					payload.scale > 10 ? payload.scale : payload.scale * 100,
				);
			}
			if (scalePercent === null || scalePercent <= 0) return;
			const scaleApp = app as SetupAppContext & {
				settings?: Record<string, unknown>;
				saveSettings?: () => void;
				applySettings?: () => void;
				elements?: { ghostDisplay?: HTMLElement | null };
			};
			if (scaleApp.settings) {
				scaleApp.settings.shellScale = String(scalePercent);
				scaleApp.saveSettings?.();
			}
			setProfileSetting("shellScale", String(scalePercent));
			setProfileState("nanai_shell_scale", String(scalePercent));
			applyCharacterScaleToDom(
				scaleApp as unknown as import("../../../main.js").NanaiAndroidMascotApp,
				scalePercent,
			);
			const shellValEl = document.getElementById?.("android-shell-scale-value");
			if (shellValEl) {
				shellValEl.textContent = `${scalePercent}%`;
			}
			if (isOverlayWindow() && scaleApp.elements?.ghostDisplay) {
				const fitW = Math.round(
					Number.parseFloat(scaleApp.elements.ghostDisplay.style.width) || 180,
				);
				const fitH = Math.round(
					Number.parseFloat(scaleApp.elements.ghostDisplay.style.height) || 320,
				);
				if (fitW > 0 && fitH > 0) {
					void invoke("resize_overlay_window", {
						width: fitW,
						height: fitH,
					}).catch(() => {});
				}
			}
		});

		await listen("balloon-scale-changed", (event: unknown) => {
			const payload = (
				event as {
					payload?:
						| {
								userScale?: unknown;
								scale?: unknown;
								dpiScale?: unknown;
								finalScale?: unknown;
						  }
						| number;
				}
			)?.payload;
			const raw =
				typeof payload === "object" && payload !== null
					? (payload.userScale ?? payload.scale)
					: payload;
			if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) return;
			const pct = Math.round(raw > 10 ? raw : raw * 100);
			const scaleFactor = pct / 100;
			const scaleApp = app as SetupAppContext & {
				settings?: Record<string, unknown>;
				saveSettings?: () => void;
				balloonUserScale?: number;
				balloonThemeManager?: { userScale?: number; dpiScale?: number };
			};
			if (
				scaleApp.settings &&
				String(scaleApp.settings.balloonScale) !== String(pct)
			) {
				scaleApp.settings.balloonScale = String(pct);
				scaleApp.saveSettings?.();
			}
			setProfileSetting("balloonScale", String(pct));
			setProfileState("nanai_balloon_scale", String(pct));
			if (scaleApp.balloonThemeManager) {
				scaleApp.balloonThemeManager.userScale = scaleFactor;
			}
			scaleApp.balloonUserScale = scaleFactor;
			const finalScale =
				typeof payload === "object" &&
				payload !== null &&
				typeof payload.finalScale === "number" &&
				Number.isFinite(payload.finalScale)
					? payload.finalScale
					: +(
							scaleFactor * (scaleApp.balloonThemeManager?.dpiScale || 1)
						).toFixed(4);
			if (typeof document !== "undefined") {
				document.documentElement?.style?.setProperty?.(
					"--balloon-user-scale",
					String(scaleFactor),
				);
				document.querySelectorAll?.(".balloon")?.forEach?.((el) => {
					const bEl = el as HTMLElement;
					bEl.style.transform = finalScale !== 1 ? `scale(${finalScale})` : "";
					bEl.style.transformOrigin = "top left";
				});
				const balloonValEl = document.getElementById?.(
					"android-balloon-scale-value",
				);
				if (balloonValEl) {
					balloonValEl.textContent = `${pct}%`;
				}
			}
		});

		await listen("balloon-clicked", (event: unknown) => {
			const scopeId =
				(event as { payload?: { scopeId?: number } })?.payload?.scopeId ?? 0;
			const clickApp = app as SetupAppContext & {
				sakuraPlayer?: {
					isPlaying?: boolean;
					isChoiceWaiting?: boolean;
					skip?: () => void;
				};
				hideBalloon?: (scopeId?: number, reason?: string) => void;
			};
			const activeBoxes = (
				clickApp.modalDialogController as
					| { activeBoxes?: Map<string, unknown> }
					| null
					| undefined
			)?.activeBoxes;
			if (activeBoxes && activeBoxes.size > 0) return;
			if (clickApp.sakuraPlayer?.isPlaying) {
				if (clickApp.sakuraPlayer.isChoiceWaiting) return;
				clickApp.sakuraPlayer.skip?.();
			} else {
				clickApp.hideBalloon?.(scopeId, "close");
			}
		});

		await listen("balloon-close-requested", (event: unknown) => {
			const scopeId =
				(event as { payload?: { scopeId?: number } })?.payload?.scopeId ?? 0;
			const closeApp = app as SetupAppContext & {
				sakuraPlayer?: { isPlaying?: boolean };
				hideBalloon?: (scopeId?: number, reason?: string) => void;
			};
			const reason = closeApp.sakuraPlayer?.isPlaying ? "break" : "close";
			closeApp.hideBalloon?.(scopeId, reason);
		});

		await listen("balloon-choice-selected", (event: unknown) => {
			const payload = (
				event as {
					payload?: {
						scopeId?: number;
						choiceId?: string | null;
						choiceText?: string | null;
					};
				}
			)?.payload;
			void requestDispatchBalloonChoice(
				app as unknown as BalloonChoiceApp,
				payload?.choiceId,
				payload?.choiceText,
			);
		});

		await listen("balloon-anchor-selected", (event: unknown) => {
			const payload = (
				event as {
					payload?: {
						scopeId?: number;
						anchorId?: string | null;
						anchorText?: string | null;
					};
				}
			)?.payload;
			void requestDispatchBalloonAnchor(
				app as unknown as BalloonChoiceApp,
				payload?.anchorId,
				payload?.anchorText,
			);
		});

		await listen("balloon-dialog-shiori-event", async (event: unknown) => {
			const payload = (
				event as {
					payload?: {
						scopeId?: number;
						event?: string;
						refs?: unknown[];
					};
				}
			)?.payload;
			if (!payload?.event) return;
			try {
				const res = await app.ghostController?.sendShioriEvent?.(
					payload.event,
					Array.isArray(payload.refs) ? payload.refs : [],
				);
				const obj = res as
					| { value?: unknown; headers?: { value?: unknown } }
					| string
					| null
					| undefined;
				const rawScript =
					typeof obj === "string"
						? obj
						: typeof obj?.value === "string"
							? obj.value
							: typeof obj?.headers?.value === "string"
								? obj.headers.value
								: "";
				if (rawScript.trim().length > 0) {
					const choiceApp = app as unknown as BalloonChoiceApp;
					await Promise.resolve(choiceApp.playSakuraScript?.(rawScript));
				}
			} catch (_e) {}
		});

		await listen("balloon-dialog-shiori-request", async (event: unknown) => {
			const payload = (
				event as {
					payload?: {
						requestId?: string;
						event?: string;
						refs?: unknown[];
					};
				}
			)?.payload;
			if (!payload?.requestId || !payload?.event) return;
			let result: unknown = null;
			try {
				result = await app.ghostController?.sendShioriEvent?.(
					payload.event,
					Array.isArray(payload.refs) ? payload.refs : [],
				);
			} catch {
				result = null;
			}
			await emit(`balloon-dialog-shiori-response-${payload.requestId}`, {
				result,
			}).catch(() => {});
		});

		await listen("balloon-dialog-teach-input", (event: unknown) => {
			const payload = (
				event as {
					payload?: {
						value?: string;
					};
				}
			)?.payload;
			if (typeof payload?.value !== "string") return;
			void (
				app.ghostController as
					| { sendTeachInput?: (val: string) => unknown }
					| undefined
			)?.sendTeachInput?.(payload.value);
		});

		await listen("balloon-dialog-clear-teach", () => {
			(
				app.ghostController as { clearTeachHistory?: () => unknown } | undefined
			)?.clearTeachHistory?.();
		});

		await listen("balloon-ready", (event: unknown) => {
			const rawScope = (event as { payload?: { scopeId?: number } })?.payload
				?.scopeId;
			const scopeId =
				typeof rawScope === "number" && Number.isFinite(rawScope)
					? rawScope
					: 0;
			const textEl =
				scopeId === 0
					? app.elements?.balloonText ||
						(typeof document !== "undefined"
							? document.getElementById("balloon-text")
							: null)
					: scopeId === 1
						? app.elements?.keroBalloonText ||
							(typeof document !== "undefined"
								? document.getElementById("kero-balloon-text")
								: null)
						: typeof document !== "undefined"
							? document.getElementById(`char-balloon-text-${scopeId}`)
							: null;
			const html = textEl?.innerHTML || textEl?.textContent || "";
			if (html.trim().length > 0) {
				const marker =
					(
						app.sakuraPlayer as
							| { getBalloonMarker?: (scope: number) => string }
							| undefined
					)?.getBalloonMarker?.(scopeId) ?? "";
				void emit(`update-balloon-content-${scopeId}`, {
					html,
					theme: app.currentBalloonTheme || "default",
					marker,
				});
			}
		});

		await listen("request-subchar-image", (event: unknown) => {
			const scopeId = (event as { payload?: { scopeId?: number } })?.payload
				?.scopeId;
			if (typeof scopeId === "number") {
				const cachedSrc = app.ghostController?.currentSurfaces?.get(scopeId);
				if (cachedSrc) {
					emit(`update-subchar-image-${scopeId}`, { src: cachedSrc });
				}
				const gc = app.ghostController as unknown as
					| CollisionOverlayController
					| undefined;
				const controller: CollisionOverlayController = gc
					? {
							...gc,
							app:
								gc.app ?? (app as unknown as CollisionOverlayController["app"]),
						}
					: {
							app: app as unknown as CollisionOverlayController["app"],
						};
				requestRenderCollisionOverlayForScope(controller, scopeId, null, null);
			}
		});

		const pendingMouseUpByKey = new Map<
			string,
			{ time: number; promise: Promise<boolean> }
		>();
		(
			app as unknown as {
				_pendingMouseUpByKey?: Map<
					string,
					{ time: number; promise: Promise<boolean> }
				>;
			}
		)._pendingMouseUpByKey = pendingMouseUpByKey;

		const trackMouseUpResult = (key: string, res: unknown) => {
			const promise = Promise.resolve(res)
				.then((r) => Boolean(extractShioriScript(r)))
				.catch(() => false);
			pendingMouseUpByKey.set(key, { time: Date.now(), promise });
		};

		const consumeMouseUpSuppressed = async (key: string): Promise<boolean> => {
			const entry = pendingMouseUpByKey.get(key);
			if (!entry) return false;
			pendingMouseUpByKey.delete(key);
			if (Date.now() - entry.time > 1000) return false;
			return await entry.promise;
		};

		await listen("ghost-mouse-event", async (event: unknown) => {
			const p = (
				event as { payload?: GhostMouseEventPayload } | null | undefined
			)?.payload;
			if (!p?.type) return;
			const scopeId = p.scopeId ?? 0;

			switch (p.type) {
				case "click": {
					const btn = typeof p.button === "number" ? p.button : 0;
					if (await consumeMouseUpSuppressed(`std:${scopeId}:${btn}`)) break;
					app.onGhostClick?.(
						p.clientX,
						p.clientY,
						p.rect,
						scopeId,
						"single",
						p.device ?? "mouse",
						btn,
					);
					break;
				}
				case "dblclick":
					app.onGhostClick?.(
						p.clientX,
						p.clientY,
						p.rect,
						scopeId,
						"double",
						p.device ?? "mouse",
						typeof p.button === "number" ? p.button : 0,
					);
					break;
				case "multipleclick":
					app.onGhostMultipleClick?.(
						p.clientX,
						p.clientY,
						p.rect,
						p.count ?? 3,
						p.button ?? 0,
						p.device ?? "mouse",
						scopeId,
						Boolean(p.isEx),
					);
					break;
				case "mousemove":
					void trackPartTransition(app, p.clientX, p.clientY, p.rect, scopeId);
					app.onGhostStroke?.(
						p.clientX,
						p.clientY,
						p.rect,
						scopeId,
						p.device ?? "mouse",
						true,
					);
					break;
				case "stroke":
					void trackPartTransition(app, p.clientX, p.clientY, p.rect, scopeId);
					app.onGhostStroke?.(
						p.clientX,
						p.clientY,
						p.rect,
						scopeId,
						p.device ?? "mouse",
					);
					break;
				case "mousedown":
					app.onGhostMouseDown?.(
						p.clientX,
						p.clientY,
						p.rect,
						(p.button ?? 0) as number,
						p.device ?? "mouse",
						scopeId,
					);
					break;
				case "mouseup": {
					const btn = (p.button ?? 0) as number;
					const res = app.onGhostMouseUp?.(
						p.clientX,
						p.clientY,
						p.rect,
						btn,
						p.device ?? "mouse",
						scopeId,
					);
					trackMouseUpResult(`std:${scopeId}:${btn}`, res);
					break;
				}
				case "mousedown-ex":
					app.onGhostMouseEx?.(
						"down",
						p.clientX,
						p.clientY,
						p.rect,
						p.button ?? "middle",
						p.device ?? "mouse",
						scopeId,
					);
					break;
				case "mouseup-ex": {
					const btn = p.button ?? "middle";
					const res = app.onGhostMouseEx?.(
						"up",
						p.clientX,
						p.clientY,
						p.rect,
						btn,
						p.device ?? "mouse",
						scopeId,
					);
					trackMouseUpResult(`ex:${scopeId}:${String(btn)}`, res);
					break;
				}
				case "click-ex": {
					const btn = p.button ?? "middle";
					if (
						!p.isDouble &&
						(await consumeMouseUpSuppressed(`ex:${scopeId}:${String(btn)}`))
					) {
						break;
					}
					app.onGhostMouseClickEx?.(
						p.clientX,
						p.clientY,
						p.rect,
						btn,
						p.device ?? "mouse",
						scopeId,
						Boolean(p.isDouble),
					);
					break;
				}
				case "wheel":
					app.onGhostWheel?.(
						p.clientX,
						p.clientY,
						p.rect,
						p.delta ?? 0,
						scopeId,
						p.device ?? "mouse",
					);
					break;
				case "dragstart":
					app.onGhostDragStart?.(
						p.clientX,
						p.clientY,
						p.rect,
						scopeId,
						typeof p.button === "number" ? p.button : 0,
						p.device ?? "mouse",
					);
					break;
				case "dragend":
					app.onGhostDragEnd?.(
						p.clientX,
						p.clientY,
						p.rect,
						scopeId,
						typeof p.button === "number" ? p.button : 0,
						p.device ?? "mouse",
					);
					break;
				case "hover":
					void trackPartTransition(app, p.clientX, p.clientY, p.rect, scopeId);
					app.onGhostHover?.(
						p.clientX,
						p.clientY,
						p.rect,
						scopeId,
						p.device ?? "mouse",
					);
					break;
				case "mouseenter":
					app.onGhostMouseEnter?.(
						p.clientX,
						p.clientY,
						p.rect,
						scopeId,
						Boolean(p.isWindow ?? true),
						p.device ?? "mouse",
					);
					break;
				case "mouseleave":
					void resetPartTracking(app, scopeId, p.clientX, p.clientY, p.rect);
					app.onGhostMouseLeave?.(
						p.clientX,
						p.clientY,
						p.rect,
						scopeId,
						Boolean(p.isWindow ?? true),
						p.device ?? "mouse",
					);
					break;
				case "gesture":
					dispatchGestureWithCollision(
						app,
						p.startX,
						p.startY,
						p.endX,
						p.endY,
						p.direction || "",
						p.rect,
						scopeId,
						p.angle,
						p.device ?? "mouse",
					);
					break;
			}
		});

		globalThis.addEventListener("message", (event: MessageEvent) => {
			if (event.data?.type !== "menu-action") return;
			const action = event.data.action;
			if (action === "request-sync") {
				const activeHtmlScope = (app as { _activeHtmlMenuScope?: number })
					._activeHtmlMenuScope;
				const reqScope =
					typeof activeHtmlScope === "number"
						? activeHtmlScope
						: (event.data.payload?.scope ?? 0);
				app.syncMenuGhosts(reqScope);
				return;
			}
			app.hideMenu();
			app.handleMenuAction(action, event.data.payload);
		});

		// ファイル・フォルダ D&D 解凍（NAR/ZIP 展開）および凍結（フォルダ→NAR 作成）
		if (isTauriAvailable()) {
			void listen("tauri://drag-drop", (event: unknown) => {
				const paths = (
					event as {
						payload?: { paths?: string[]; position?: { x: number; y: number } };
					}
				)?.payload?.paths;
				if (!Array.isArray(paths) || paths.length === 0) return;
				void handleDroppedPaths(
					paths,
					app as unknown as import("../actions/drag-drop-archive.js").DragDropArchiveContext,
				);
			});
		}
		if (typeof globalThis.addEventListener === "function") {
			globalThis.addEventListener("dragover", (event) => {
				event.preventDefault();
			});
			globalThis.addEventListener("drop", (event) => {
				event.preventDefault();
				if (!isTauriAvailable()) {
					void handleDomDropEvent(
						event as DragEvent,
						app as unknown as import("../actions/drag-drop-archive.js").DragDropArchiveContext,
					);
				}
			});
		}
	},
};
