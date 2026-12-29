/**
 * @file balloon-window.ts
 * @brief Nanai Android Mascot - 独立バルーンウィンドウ制御スクリプト
 */

import {
	getProfileSetting,
	getProfileState,
	setProfileState,
} from "../core/app-settings.js";
import { createModalDialogControllerInstance } from "../core/events/ui-bridge.js";
import {
	emit,
	invoke,
	isOverlayWindow,
	isTauriAvailable,
	listen,
} from "../core/tauri-helper.js";
import { buildAlphaMaskFromImageUrl } from "../surface/interaction/alpha-hit-mask.js";
import {
	collectVisibleElementRects,
	readConfiguredAlphaThreshold,
	syncBalloonHitMask,
} from "../surface/interaction/window-hit-sync.js";
import { updateBalloonMarkerTextElement } from "./balloon-window/balloon-marker-dom.js";
import { setupWindowGestures } from "./balloon-window/gesture.js";
import { setupInteractiveElements } from "./balloon-window/interactive.js";
import { updateBalloonWindowScale } from "./balloon-window/scale.js";
import {
	applyBalloonDescript as applyThemeDescript,
	BALLOON_WINDOW_PADDING,
	getBalloonBaseDimensions,
	resizeBalloonWindowForScale,
} from "./balloon-window/theme.js";

type BalloonSide = "left" | "right" | "top" | "auto";

const BOX_DRAWING_RUN_RE = /[\u2500-\u257f]{2,}/g;

function wrapBoxDrawingRuns(root: HTMLElement): void {
	if (
		typeof document === "undefined" ||
		typeof document.createTreeWalker !== "function"
	) {
		return;
	}
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	const textNodes: Text[] = [];
	let node: Node | null = walker.nextNode();
	while (node) {
		if (
			node.nodeValue &&
			BOX_DRAWING_RUN_RE.test(node.nodeValue) &&
			!node.parentElement?.classList?.contains("balloon-box-line")
		) {
			textNodes.push(node as Text);
		}
		BOX_DRAWING_RUN_RE.lastIndex = 0;
		node = walker.nextNode();
	}
	for (const textNode of textNodes) {
		const raw = textNode.nodeValue || "";
		BOX_DRAWING_RUN_RE.lastIndex = 0;
		const frag = document.createDocumentFragment();
		let lastIdx = 0;
		let match: RegExpExecArray | null = BOX_DRAWING_RUN_RE.exec(raw);
		while (match) {
			if (match.index > lastIdx) {
				frag.appendChild(
					document.createTextNode(raw.slice(lastIdx, match.index)),
				);
			}
			const span = document.createElement("span");
			const runText = match[0];
			if (/^\u2500{2,}$/.test(runText)) {
				span.className = "balloon-box-line balloon-box-hrule";
			} else if (/^\u2501{2,}$/.test(runText)) {
				span.className =
					"balloon-box-line balloon-box-hrule balloon-box-hrule-heavy";
			} else if (/^\u2550{2,}$/.test(runText)) {
				span.className =
					"balloon-box-line balloon-box-hrule balloon-box-hrule-double";
			} else {
				span.className = "balloon-box-line";
			}
			span.textContent = runText;
			frag.appendChild(span);
			lastIdx = match.index + match[0].length;
			match = BOX_DRAWING_RUN_RE.exec(raw);
		}
		if (lastIdx < raw.length) {
			frag.appendChild(document.createTextNode(raw.slice(lastIdx)));
		}
		textNode.replaceWith(frag);
	}
}

const urlParams = new URLSearchParams(globalThis.location?.search || "");
const scopeId = parseInt(urlParams.get("scope") || "0", 10);
let appliedTheme: string | null = null;
let appliedBalloonId: number | null = null;
let currentBalloonId: number | null = null;
let appliedSide: BalloonSide = "auto";
let currentSide: BalloonSide = "auto";
let applyingKey: string | null = null;
let currentDpiScale = 1;
function readSavedBalloonScale(): number {
	try {
		const rawScale = getProfileState("nanai_balloon_scale");
		if (rawScale) {
			const pct = Number.parseFloat(rawScale);
			if (Number.isFinite(pct) && pct > 0) {
				return pct > 10 ? pct / 100 : pct;
			}
		}
		const settingScale = getProfileSetting<string | number>("balloonScale");
		if (settingScale !== undefined && settingScale !== null) {
			const pct = Number.parseFloat(String(settingScale));
			if (Number.isFinite(pct) && pct > 0) {
				return pct > 10 ? pct / 100 : pct;
			}
		}
	} catch (_e) {}
	return 1;
}
let currentUserScale = readSavedBalloonScale();
let _descriptBalloonDontMove = false;
let _scriptBalloonMoveLocked = false;
let _isBalloonDontMove = false;
function syncStandaloneBalloonDontMove(): void {
	_isBalloonDontMove = _descriptBalloonDontMove || _scriptBalloonMoveLocked;
}
let balloonHitSyncRafId: number | null = null;

export function extractBalloonBgUrl(balloonBox: HTMLElement | null): string {
	if (!balloonBox) return "";
	let raw = readCssVar(balloonBox, "--balloon-bg-image");
	if (!raw && typeof document !== "undefined") {
		raw = readCssVar(document.documentElement, "--balloon-bg-image");
	}
	if (!raw && typeof globalThis.getComputedStyle === "function") {
		try {
			const cs = globalThis.getComputedStyle(balloonBox);
			raw =
				cs.getPropertyValue("--balloon-bg-image").trim() ||
				cs.backgroundImage?.trim() ||
				"";
		} catch {
			// ignore
		}
	}
	if (!raw || raw === "none") return "";
	const match = /url\(\s*(['"]?)(.*?)\1\s*\)/i.exec(raw);
	return match?.[2] ?? "";
}

export function scheduleBalloonHitMaskSync(
	balloonBox: HTMLElement | null,
): void {
	if (!balloonBox || !isTauriAvailable() || isOverlayWindow()) return;
	const run = async () => {
		balloonHitSyncRafId = null;
		const useInputAlpha = balloonBox.dataset?.useInputAlpha === "1";
		const boxRect = balloonBox.getBoundingClientRect?.();
		const containedRect = {
			x: boxRect?.left ?? 0,
			y: boxRect?.top ?? 0,
			width: boxRect?.width ?? 0,
			height: boxRect?.height ?? 0,
		};
		if (!useInputAlpha) {
			await syncBalloonHitMask({
				mask: null,
				containedRect,
				protectedRects: [],
				enabled: false,
			});
			return;
		}
		const bgUrl = extractBalloonBgUrl(balloonBox);
		const mask = bgUrl
			? await buildAlphaMaskFromImageUrl(bgUrl, readConfiguredAlphaThreshold())
			: null;
		const protectedRects = collectVisibleElementRects(balloonBox, [
			".balloon-choice-btn",
			".balloon-anchor",
			"#balloon-text",
			".balloon-scroll-arrow",
			"#coord-popup",
		]);
		await syncBalloonHitMask({
			mask,
			containedRect,
			protectedRects,
			enabled: Boolean(mask),
		});
	};
	if (typeof globalThis.requestAnimationFrame === "function") {
		if (balloonHitSyncRafId !== null) return;
		let executed = false;
		const id = globalThis.requestAnimationFrame(() => {
			executed = true;
			balloonHitSyncRafId = null;
			void run();
		});
		if (!executed) {
			balloonHitSyncRafId = id;
		}
	} else {
		void run();
	}
}

function isValidBalloonSide(side: unknown): side is BalloonSide {
	return (
		side === "left" || side === "right" || side === "top" || side === "auto"
	);
}

function resolveActiveTheme(theme?: unknown): string {
	if (typeof theme === "string" && theme) return theme;
	if (appliedTheme) return appliedTheme;
	if (typeof document !== "undefined") {
		const attrTheme =
			document.documentElement.getAttribute("data-balloon-theme");
		if (attrTheme) return attrTheme;
	}
	const paramTheme = urlParams.get("theme");
	if (paramTheme) return paramTheme;
	try {
		const saved = getProfileState("nanai_balloon_theme");
		if (saved) return saved;
	} catch (_e) {}
	return "default";
}

const ARROW_CLICK_SCROLL_STEP = 36;
const WHEEL_SCROLL_STEP = 28;
const boundScrollBoxes = new WeakSet<object>();
const boundScrollTexts = new WeakSet<object>();
const boundScrollArrows = new WeakSet<object>();

function findArrowElement(
	balloonBox: HTMLElement | null,
	selector: string,
	fallbackId: string,
): HTMLElement | null {
	const boxAny = balloonBox as unknown as {
		querySelector?: (s: string) => HTMLElement | null;
	} | null;
	if (typeof boxAny?.querySelector === "function") {
		const found = boxAny.querySelector(selector);
		if (found) return found;
	}
	if (typeof document !== "undefined") {
		if (typeof document.getElementById === "function") {
			const byId = document.getElementById(fallbackId);
			if (byId) return byId;
		}
		if (typeof document.querySelector === "function") {
			const bySel = document.querySelector(selector) as HTMLElement | null;
			if (bySel) return bySel;
		}
	}
	return null;
}

function readCssVar(el: HTMLElement | null, propName: string): string {
	if (!el?.style) return "";
	if (typeof el.style.getPropertyValue === "function") {
		return el.style.getPropertyValue(propName).trim();
	}
	return String(
		(el.style as unknown as Record<string, unknown>)[propName] || "",
	).trim();
}

function syncArrowImageFlag(
	arrowEl: HTMLElement | null,
	balloonBox: HTMLElement | null,
	cssVarName: string,
) {
	if (!arrowEl || typeof arrowEl.setAttribute !== "function") return;
	const root =
		typeof document !== "undefined" ? document.documentElement : null;
	let value =
		readCssVar(balloonBox, cssVarName) || readCssVar(root, cssVarName);
	if (!value && typeof globalThis.getComputedStyle === "function") {
		try {
			value = globalThis
				.getComputedStyle(arrowEl)
				.getPropertyValue(cssVarName)
				.trim();
		} catch (_e) {}
	}
	const hasImage = Boolean(value && value !== "none" && value.includes("url("));
	if (hasImage) {
		arrowEl.setAttribute("data-has-image", "true");
	} else if (typeof arrowEl.removeAttribute === "function") {
		arrowEl.removeAttribute("data-has-image");
	}
}

function setArrowVisible(arrowEl: HTMLElement | null, visible: boolean) {
	if (!arrowEl) return;
	if (visible) {
		if (typeof arrowEl.setAttribute === "function") {
			arrowEl.setAttribute("data-visible", "true");
		}
	} else if (typeof arrowEl.removeAttribute === "function") {
		arrowEl.removeAttribute("data-visible");
	}
}

function applyScrollDelta(balloonText: HTMLElement, delta: number) {
	const current =
		typeof balloonText.scrollTop === "number" ? balloonText.scrollTop : 0;
	let next = Math.max(0, current + delta);
	if (
		typeof balloonText.scrollHeight === "number" &&
		typeof balloonText.clientHeight === "number"
	) {
		const maxScroll = Math.max(
			0,
			balloonText.scrollHeight - balloonText.clientHeight,
		);
		next = Math.min(maxScroll, next);
	}
	balloonText.scrollTop = next;
}

function isBalloonHtmlBlank(html: string): boolean {
	const raw = String(html ?? "");
	if (/<(?:button|a|img|input|textarea|select)\b/i.test(raw)) {
		return false;
	}
	const stripped = raw
		.replace(/<[^>]*>/g, "")
		.replace(/&nbsp;|\u00a0/gi, " ")
		.trim();
	return stripped.length === 0;
}

export function updateBalloonScrollArrows(
	balloonBox: HTMLElement | null,
	balloonText: HTMLElement | null,
) {
	if (!balloonBox || !balloonText) return;
	const arrowUp = findArrowElement(
		balloonBox,
		".balloon-scroll-arrow-up",
		"balloon-arrow-up",
	);
	const arrowDown = findArrowElement(
		balloonBox,
		".balloon-scroll-arrow-down",
		"balloon-arrow-down",
	);

	syncArrowImageFlag(arrowUp, balloonBox, "--balloon-arrow0-image");
	syncArrowImageFlag(arrowDown, balloonBox, "--balloon-arrow1-image");

	if (
		typeof balloonText.scrollHeight !== "number" ||
		typeof balloonText.clientHeight !== "number"
	) {
		setArrowVisible(arrowUp, false);
		setArrowVisible(arrowDown, false);
		return;
	}

	const scrollTop =
		typeof balloonText.scrollTop === "number" ? balloonText.scrollTop : 0;
	const canScrollUp = scrollTop > 0;
	const canScrollDown =
		scrollTop + balloonText.clientHeight < balloonText.scrollHeight - 1;

	setArrowVisible(arrowUp, canScrollUp);
	setArrowVisible(arrowDown, canScrollDown);
}

export function setupBalloonScroll(
	balloonBox: HTMLElement | null,
	balloonText: HTMLElement | null,
) {
	if (!balloonBox || !balloonText) return;

	const onWheel = (e: Event) => {
		const we = e as WheelEvent;
		we?.preventDefault?.();
		we?.stopPropagation?.();
		const deltaY = typeof we?.deltaY === "number" ? we.deltaY : 0;
		if (deltaY === 0) return;
		applyScrollDelta(
			balloonText,
			deltaY > 0 ? WHEEL_SCROLL_STEP : -WHEEL_SCROLL_STEP,
		);
		updateBalloonScrollArrows(balloonBox, balloonText);
	};

	if (!boundScrollTexts.has(balloonText)) {
		boundScrollTexts.add(balloonText);
		balloonText.addEventListener("scroll", () => {
			updateBalloonScrollArrows(balloonBox, balloonText);
		});
		balloonText.addEventListener("wheel", onWheel, { passive: false });

		if (typeof MutationObserver === "function") {
			try {
				const textObserver = new MutationObserver(() => {
					updateBalloonScrollArrows(balloonBox, balloonText);
				});
				textObserver.observe(balloonText, {
					childList: true,
					characterData: true,
					subtree: true,
				});
			} catch (_e) {}
		}
	}

	if (!boundScrollBoxes.has(balloonBox)) {
		boundScrollBoxes.add(balloonBox);
		balloonBox.addEventListener("wheel", onWheel, { passive: false });

		if (typeof MutationObserver === "function") {
			try {
				const styleObserver = new MutationObserver(() => {
					updateBalloonScrollArrows(balloonBox, balloonText);
				});
				styleObserver.observe(balloonBox, {
					attributes: true,
					attributeFilter: ["style"],
				});
				if (typeof document !== "undefined" && document.documentElement) {
					styleObserver.observe(document.documentElement, {
						attributes: true,
						attributeFilter: ["style"],
					});
				}
			} catch (_e) {}
		}
	}

	const bindArrow = (arrowEl: HTMLElement | null, delta: number) => {
		if (!arrowEl || boundScrollArrows.has(arrowEl)) return;
		boundScrollArrows.add(arrowEl);
		const stop = (e: Event) => {
			e?.stopPropagation?.();
		};
		arrowEl.addEventListener("mousedown", stop);
		arrowEl.addEventListener("touchstart", stop, { passive: true });
		arrowEl.addEventListener("click", (e: Event) => {
			e?.stopPropagation?.();
			applyScrollDelta(balloonText, delta);
			updateBalloonScrollArrows(balloonBox, balloonText);
		});
	};

	const arrowUp = findArrowElement(
		balloonBox,
		".balloon-scroll-arrow-up",
		"balloon-arrow-up",
	);
	const arrowDown = findArrowElement(
		balloonBox,
		".balloon-scroll-arrow-down",
		"balloon-arrow-down",
	);
	bindArrow(arrowUp, -ARROW_CLICK_SCROLL_STEP);
	bindArrow(arrowDown, ARROW_CLICK_SCROLL_STEP);

	updateBalloonScrollArrows(balloonBox, balloonText);
}

export {
	setupInteractiveElements,
	setupWindowGestures,
	updateBalloonWindowScale,
};

let registeredShortcutHandler: ((e: KeyboardEvent) => void) | null = null;

/**
 * バルーンウィンドウ内のキーボードショートカット処理 (`Ctrl+Shift+F10` でバルーン位置初期化)
 */
export function handleBalloonWindowKeydown(e: KeyboardEvent): boolean {
	const key = typeof e?.key === "string" ? e.key.toLowerCase() : "";
	if (
		e?.ctrlKey &&
		e?.shiftKey &&
		!e?.altKey &&
		!e?.metaKey &&
		!e?.repeat &&
		key === "f10"
	) {
		e.preventDefault?.();
		if (isTauriAvailable()) {
			void invoke("reset_balloon_positions").catch(() => {});
		}
		return true;
	}
	if (
		!e?.ctrlKey &&
		!e?.shiftKey &&
		!e?.altKey &&
		!e?.metaKey &&
		!e?.repeat &&
		key === "escape"
	) {
		const target = e?.target as HTMLElement | null | undefined;
		const tag = target?.tagName;
		if (
			tag === "INPUT" ||
			tag === "TEXTAREA" ||
			tag === "SELECT" ||
			target?.isContentEditable
		) {
			return false;
		}
		void emit("balloon-close-requested", { scopeId, reason: "escape" });
		return true;
	}
	return false;
}

export async function applyBalloonDescript(
	theme: string,
	balloonId: number | null = currentBalloonId,
	side: BalloonSide = currentSide,
) {
	if (!isTauriAvailable()) return;
	const stateKey = `${theme}::${balloonId ?? "default"}::${side}`;
	if (
		appliedTheme === theme &&
		appliedBalloonId === balloonId &&
		appliedSide === side
	) {
		if (typeof document !== "undefined") {
			const boxEl = document.getElementById("balloon-box");
			applyFittedOverlayBalloonScale(boxEl);
			resizeBalloonWindowForScale(
				boxEl,
				scopeId,
				currentUserScale,
				currentDpiScale,
			);
			scheduleBalloonHitMaskSync(boxEl);
		}
		return;
	}
	if (applyingKey === stateKey) return;
	applyingKey = stateKey;
	try {
		const result = (await applyThemeDescript({
			theme,
			scopeId,
			balloonId,
			side,
			currentUserScale,
			onDpiScaleChange: (newDpiScale: number) => {
				currentDpiScale = newDpiScale;
			},
			onDontMoveChange: (dontMove: boolean) => {
				_descriptBalloonDontMove = dontMove;
				syncStandaloneBalloonDontMove();
			},
		})) as { dpiScale?: number; isBalloonDontMove?: boolean } | null;
		if (result) {
			currentDpiScale = result.dpiScale ?? currentDpiScale;
			if (typeof result.isBalloonDontMove === "boolean") {
				_descriptBalloonDontMove = result.isBalloonDontMove;
				syncStandaloneBalloonDontMove();
			}
			appliedTheme = theme;
			appliedBalloonId = balloonId;
			appliedSide = side;
			if (typeof document !== "undefined") {
				const boxEl = document.getElementById("balloon-box");
				applyFittedOverlayBalloonScale(boxEl);
				updateBalloonScrollArrows(
					boxEl,
					document.getElementById("balloon-text"),
				);
				scheduleBalloonHitMaskSync(boxEl);
			}
		}
	} catch (_e) {
	} finally {
		if (applyingKey === stateKey) applyingKey = null;
	}
}

function applyFittedOverlayBalloonScale(balloonBox: HTMLElement | null) {
	if (!balloonBox) return;
	const baseScale = +(currentUserScale * currentDpiScale).toFixed(4);
	if (!isOverlayWindow()) {
		updateBalloonWindowScale(balloonBox, currentUserScale, currentDpiScale);
		return;
	}
	const viewportW = globalThis.innerWidth || 0;
	const viewportH = globalThis.innerHeight || 0;
	if (viewportW <= 0 || viewportH <= 0) {
		updateBalloonWindowScale(balloonBox, currentUserScale, currentDpiScale);
		return;
	}
	const { width: baseW, height: baseH } = getBalloonBaseDimensions(
		balloonBox,
		scopeId,
	);
	const expectedW = baseW * baseScale;
	const expectedH = baseH * baseScale;
	const pad = Math.min(BALLOON_WINDOW_PADDING, 8);
	const availW = Math.max(80, viewportW - pad);
	const availH = Math.max(48, viewportH - pad);
	const fitRatio =
		expectedW > 0 && expectedH > 0
			? Math.min(1, availW / expectedW, availH / expectedH)
			: 1;
	updateBalloonWindowScale(
		balloonBox,
		currentUserScale * fitRatio,
		currentDpiScale,
	);
}

export function initBalloonWindow() {
	appliedTheme = null;
	appliedBalloonId = null;
	appliedSide = "auto";
	currentBalloonId = null;
	currentSide = "auto";
	applyingKey = null;

	if (typeof document !== "undefined" && isOverlayWindow()) {
		document.documentElement?.setAttribute?.("data-overlay", "1");
	}

	const balloonBox = document.getElementById("balloon-box");
	const balloonText = document.getElementById("balloon-text");

	const savedTheme =
		urlParams.get("theme") ||
		getProfileState("nanai_balloon_theme") ||
		"default";
	document.documentElement.setAttribute("data-balloon-theme", savedTheme);
	void applyBalloonDescript(savedTheme, currentBalloonId, currentSide);

	setupBalloonScroll(balloonBox, balloonText);
	if (isOverlayWindow() && typeof globalThis.addEventListener === "function") {
		globalThis.addEventListener("resize", () => {
			applyFittedOverlayBalloonScale(document.getElementById("balloon-box"));
		});
	}
	setupWindowGestures(balloonBox, {
		scopeId,
		getIsBalloonDontMove: () => _isBalloonDontMove,
		getUserScale: () => currentUserScale,
		getDpiScale: () => currentDpiScale,
		onUserScaleChange: (newScale: number) => {
			currentUserScale = newScale;
		},
	});

	if (
		typeof document !== "undefined" &&
		typeof document.addEventListener === "function"
	) {
		if (
			registeredShortcutHandler &&
			typeof document.removeEventListener === "function"
		) {
			document.removeEventListener("keydown", registeredShortcutHandler);
		}
		registeredShortcutHandler = (e: KeyboardEvent) => {
			handleBalloonWindowKeydown(e);
		};
		document.addEventListener("keydown", registeredShortcutHandler);
	}

	if (!isTauriAvailable()) return;

	const applyBalloonContentUpdate = (payload?: {
		scopeId?: number;
		html?: string;
		theme?: string;
		balloonId?: number | null;
		side?: BalloonSide;
		isSstp?: boolean;
		sstp?: boolean;
		marker?: string;
	}) => {
		const { html, theme, balloonId, side, isSstp, sstp, marker } =
			payload || {};
		const hasTheme = typeof theme === "string" && theme.length > 0;
		const hasBalloonId = typeof balloonId === "number" || balloonId === null;
		const hasSide = isValidBalloonSide(side);
		if (hasBalloonId) {
			currentBalloonId = balloonId;
		}
		if (hasSide) {
			currentSide = side;
		}
		if (hasTheme) {
			document.documentElement.setAttribute("data-balloon-theme", theme);
		}
		if (hasTheme || hasBalloonId || hasSide) {
			void applyBalloonDescript(
				resolveActiveTheme(theme),
				currentBalloonId,
				currentSide,
			);
		}
		const targetText = document.getElementById("balloon-text");
		if (targetText && html !== undefined) {
			if (isBalloonHtmlBlank(html)) {
				currentBalloonId = null;
				appliedBalloonId = null;
				setBalloonMarkerVisible(balloonBox, "sstp-marker", false);
				updateBalloonMarkerTextElement(balloonBox, "");
				targetText.innerHTML = "";
				targetText.scrollTop = 0;
				if (balloonBox?.style) {
					balloonBox.style.display = "none";
				}
				updateBalloonScrollArrows(balloonBox, targetText);
				findArrowElement(
					balloonBox,
					".balloon-scroll-arrow-up",
					"balloon-arrow-up",
				)?.removeAttribute?.("data-visible");
				findArrowElement(
					balloonBox,
					".balloon-scroll-arrow-down",
					"balloon-arrow-down",
				)?.removeAttribute?.("data-visible");
				void invoke("hide_balloon_window", {
					params: { scope_id: scopeId },
					scope_id: scopeId,
					scopeId,
				}).catch(() => {});
			} else {
				if (
					isSstp !== undefined ||
					sstp !== undefined ||
					marker !== undefined
				) {
					const showSstpMarker =
						isSstp !== undefined || sstp !== undefined
							? Boolean(isSstp ?? sstp)
							: typeof marker === "string" && marker.length > 0;
					setBalloonMarkerVisible(balloonBox, "sstp-marker", showSstpMarker);
				}
				if (marker !== undefined) {
					updateBalloonMarkerTextElement(balloonBox, marker);
				}
				if (balloonBox?.style && balloonBox.style.display === "none") {
					balloonBox.style.display = "";
				}
				const activeDialogForms = Array.from(
					targetText.querySelectorAll(
						".balloon-inputbox-form, .balloon-teachbox-form, .balloon-communicatebox-form, .balloon-textareabox-form, .balloon-slider-form, .balloon-date-form, .balloon-time-form, .balloon-ip-form",
					),
				);
				targetText.innerHTML = html;
				wrapBoxDrawingRuns(targetText);
				setupInteractiveElements(targetText, scopeId);
				for (const formEl of activeDialogForms) {
					targetText.appendChild(formEl);
				}
				targetText.scrollTop =
					typeof targetText.scrollHeight === "number"
						? targetText.scrollHeight
						: 0;
				updateBalloonScrollArrows(balloonBox, targetText);
				scheduleBalloonHitMaskSync(balloonBox);
			}
		}
	};

	void listen(`update-balloon-content-${scopeId}`, (event: unknown) => {
		const ev = event as {
			payload?: {
				html?: string;
				theme?: string;
				balloonId?: number | null;
				side?: BalloonSide;
				isSstp?: boolean;
				sstp?: boolean;
				marker?: string;
			};
		};
		applyBalloonContentUpdate(ev.payload);
	});

	let balloonDialogController: Record<
		string,
		(...args: unknown[]) => unknown
	> | null = null;
	const getBalloonDialogController = () => {
		if (!balloonDialogController) {
			const textHost = document.getElementById("balloon-text");
			const proxyApp = {
				elements: {
					balloonText: textHost,
					keroBalloonText: textHost,
				},
				ghostController: {
					sendShioriEvent: async (eventName: string, refs: unknown[] = []) => {
						if (eventName === "inputbox.autocomplete") {
							const requestId = `${scopeId}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
							return await new Promise<unknown>((resolve) => {
								let settled = false;
								let unlistenFn: (() => void) | null = null;
								const timer = setTimeout(() => {
									if (settled) return;
									settled = true;
									unlistenFn?.();
									resolve(null);
								}, 1500);
								void listen(
									`balloon-dialog-shiori-response-${requestId}`,
									(respEvent: unknown) => {
										if (settled) return;
										settled = true;
										clearTimeout(timer);
										unlistenFn?.();
										const payload = (
											respEvent as { payload?: { result?: unknown } }
										)?.payload;
										resolve(payload?.result ?? null);
									},
								)
									.then((unlisten) => {
										unlistenFn = unlisten;
										if (settled) {
											unlisten();
											return;
										}
										return emit("balloon-dialog-shiori-request", {
											requestId,
											scopeId,
											event: eventName,
											refs,
										});
									})
									.catch(() => {
										if (settled) return;
										settled = true;
										clearTimeout(timer);
										resolve(null);
									});
							});
						}
						await emit("balloon-dialog-shiori-event", {
							scopeId,
							event: eventName,
							refs,
						});
						return undefined;
					},
					sendTeachInput: (val: string) => {
						void emit("balloon-dialog-teach-input", {
							scopeId,
							value: val,
						}).catch(() => {});
					},
					clearTeachHistory: () => {
						void emit("balloon-dialog-clear-teach", {
							scopeId,
						}).catch(() => {});
					},
				},
			};
			balloonDialogController = createModalDialogControllerInstance({
				app: proxyApp,
				player: { currentScope: scopeId },
			}) as Record<string, (...args: unknown[]) => unknown> | null;
		}
		return balloonDialogController;
	};

	void listen(`balloon-dialog-command-${scopeId}`, (event: unknown) => {
		const payload = (
			event as {
				payload?: {
					method?: string;
					args?: unknown[];
				};
			}
		)?.payload;
		if (!payload?.method) return;
		const controller = getBalloonDialogController();
		const fn = controller?.[payload.method];
		if (typeof fn === "function") {
			if (
				payload.method.startsWith("open") &&
				balloonBox?.style &&
				balloonBox.style.display === "none"
			) {
				balloonBox.style.display = "";
			}
			void Promise.resolve(
				fn.apply(controller, Array.isArray(payload.args) ? payload.args : []),
			).finally(() => {
				const targetBox = document.getElementById("balloon-box");
				const targetText = document.getElementById("balloon-text");
				if (targetText) {
					targetText.scrollTop =
						typeof targetText.scrollHeight === "number"
							? targetText.scrollHeight
							: 0;
				}
				updateBalloonScrollArrows(targetBox, targetText);
			});
		}
	});

	void listen("balloon-update", (event: unknown) => {
		const ev = event as {
			payload?: {
				scopeId?: number;
				html?: string;
				theme?: string;
				balloonId?: number | null;
				side?: BalloonSide;
				isSstp?: boolean;
				sstp?: boolean;
				marker?: string;
			};
		};
		const payload = ev.payload;
		if (!payload) return;
		if (payload.scopeId !== undefined && Number(payload.scopeId) !== scopeId) {
			return;
		}
		applyBalloonContentUpdate(payload);
	});

	void listen("balloon-state-changed", (event: unknown) => {
		const ev = event as {
			payload?: {
				scopeId?: number;
				theme?: string;
				balloonId?: number | null;
				side?: BalloonSide;
			};
		};
		const payload = ev.payload;
		if (!payload) return;
		if (payload.scopeId !== undefined && payload.scopeId !== scopeId) return;
		if (typeof payload.balloonId === "number" || payload.balloonId === null) {
			currentBalloonId = payload.balloonId;
		}
		if (isValidBalloonSide(payload.side)) {
			currentSide = payload.side;
		}
		if (typeof payload.theme === "string" && payload.theme) {
			document.documentElement.setAttribute(
				"data-balloon-theme",
				payload.theme,
			);
		}
		void applyBalloonDescript(
			resolveActiveTheme(payload.theme),
			currentBalloonId,
			currentSide,
		);
	});

	void listen("balloon-theme-changed", (event: unknown) => {
		const ev = event as {
			payload?:
				| { theme?: string; balloonId?: number | null; side?: BalloonSide }
				| string;
		};
		const payload = ev.payload;
		const theme =
			typeof payload === "object" && payload !== null
				? (payload as { theme?: string }).theme
				: payload;
		if (typeof payload === "object" && payload !== null) {
			const obj = payload as {
				balloonId?: number | null;
				side?: BalloonSide;
			};
			if (typeof obj.balloonId === "number" || obj.balloonId === null) {
				currentBalloonId = obj.balloonId;
			}
			if (isValidBalloonSide(obj.side)) {
				currentSide = obj.side;
			}
		}
		if (typeof theme === "string" && theme) {
			document.documentElement.setAttribute("data-balloon-theme", theme);
			setProfileState("nanai_balloon_theme", theme);
			void applyBalloonDescript(theme, currentBalloonId, currentSide);
		}
	});

	void listen("balloon-state-override", (event: unknown) => {
		const payload = (
			event as {
				payload?: {
					scopeId?: number;
					scriptBalloonMoveLocked?: boolean;
					scriptBalloonAlignment?: string | null;
				};
			}
		)?.payload;
		if (!payload) return;
		if (typeof payload.scopeId === "number" && payload.scopeId !== scopeId) {
			return;
		}
		if (typeof payload.scriptBalloonMoveLocked === "boolean") {
			_scriptBalloonMoveLocked = payload.scriptBalloonMoveLocked;
			syncStandaloneBalloonDontMove();
		}
		if (payload.scriptBalloonAlignment !== undefined && balloonBox) {
			if (payload.scriptBalloonAlignment) {
				balloonBox.dataset.balloonAlignment = payload.scriptBalloonAlignment;
				document.documentElement.style.setProperty(
					"--balloon-alignment",
					payload.scriptBalloonAlignment,
				);
			} else {
				delete balloonBox.dataset.balloonAlignment;
				if (appliedTheme) {
					void applyBalloonDescript(
						appliedTheme,
						currentBalloonId,
						currentSide,
					);
				}
			}
		}
	});

	function setBalloonMarkerVisible(
		balloonBox: HTMLElement | null,
		className: string,
		visible: boolean,
	): void {
		if (!balloonBox || typeof balloonBox.querySelector !== "function") return;
		const existing = balloonBox.querySelector(`.${className}`);
		if (visible) {
			if (!existing) {
				const marker = document.createElement("div");
				marker.className = className;
				marker.setAttribute("aria-hidden", "true");
				balloonBox.appendChild(marker);
			}
		} else if (existing) {
			existing.remove();
		}
	}

	void listen("balloon-scale-changed", (event: unknown) => {
		const ev = event as {
			payload?: { userScale?: number; scale?: number } | number;
		};
		const payload = ev.payload;
		const scale =
			typeof payload === "object" && payload !== null
				? ((payload as { userScale?: number; scale?: number }).userScale ??
					(payload as { userScale?: number; scale?: number }).scale)
				: payload;
		if (typeof scale === "number" && !Number.isNaN(scale)) {
			currentUserScale = scale;
			if (balloonBox) {
				applyFittedOverlayBalloonScale(balloonBox);
				resizeBalloonWindowForScale(
					balloonBox,
					scopeId,
					currentUserScale,
					currentDpiScale,
				);
				scheduleBalloonHitMaskSync(balloonBox);
			}
		}
	});

	void listen("overlay-sync-scale", () => {
		currentUserScale = readSavedBalloonScale();
		if (balloonBox) {
			applyFittedOverlayBalloonScale(balloonBox);
			resizeBalloonWindowForScale(
				balloonBox,
				scopeId,
				currentUserScale,
				currentDpiScale,
			);
			scheduleBalloonHitMaskSync(balloonBox);
		}
	});

	void listen("balloon-sstp-state", (event: unknown) => {
		const ev = event as { payload?: { active?: boolean; visible?: boolean } };
		const visible = Boolean(ev.payload?.visible ?? ev.payload?.active);
		setBalloonMarkerVisible(balloonBox, "sstp-marker", visible);
	});

	void listen("balloon-online-state", (event: unknown) => {
		const ev = event as { payload?: { active?: boolean; visible?: boolean } };
		const active = Boolean(ev.payload?.active ?? ev.payload?.visible);
		setBalloonMarkerVisible(balloonBox, "online-marker", active);
	});

	void emit("balloon-ready", { scopeId });
}

if (typeof document !== "undefined") {
	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", () => {
			initBalloonWindow();
		});
	} else {
		initBalloonWindow();
	}
}
