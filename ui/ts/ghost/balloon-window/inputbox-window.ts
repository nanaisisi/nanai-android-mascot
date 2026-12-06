/**
 * @file inputbox-window.ts
 * @brief Nanai Android Mascot - 独立入力ボックスウィンドウ制御 (UKADOC balloonc0-c5 / balloonc*s.txt 準拠)
 */

import { getCurrentWindow } from "@tauri-apps/api/window";
import { createModalDialogControllerInstance } from "../../core/events/ui-bridge.js";
import {
	emit,
	invoke,
	isTauriAvailable,
	listen,
} from "../../core/tauri-helper.js";
import { processChromaKey } from "../../surface/surface-compositor.js";

interface InputBoxCommandPayload {
	scopeId?: number;
	method?: string;
	args?: unknown[];
	theme?: string;
}

interface DescriptResponse {
	properties?: Record<string, string>;
}

const INTERACTIVE_SELECTOR = "input, textarea, button, select, label, a";

let activeScopeId = 0;
let activeTheme = "default";
let dialogController: Record<string, (...args: unknown[]) => unknown> | null =
	null;

function resolveBallooncIndex(method: string): number {
	switch (method) {
		case "openCommunicateBox":
			return 1;
		case "openTeachBox":
			return 2;
		case "openTextAreaBox":
			return 5;
		default:
			return 3;
	}
}

function parseRgbProp(
	props: Record<string, string>,
	prefix: string,
): string | null {
	const r = props[`${prefix}.r`];
	const g = props[`${prefix}.g`];
	const b = props[`${prefix}.b`];
	if (r !== undefined || g !== undefined || b !== undefined) {
		const rv = Number.parseInt(r || "0", 10) || 0;
		const gv = Number.parseInt(g || "0", 10) || 0;
		const bv = Number.parseInt(b || "0", 10) || 0;
		return `rgb(${rv}, ${gv}, ${bv})`;
	}
	const direct = props[prefix];
	return direct && direct.trim().length > 0 ? direct.trim() : null;
}

function measureImageDimensions(
	dataUrl: string,
): Promise<{ width: number; height: number } | null> {
	return new Promise((resolve) => {
		if (typeof Image === "undefined") {
			resolve(null);
			return;
		}
		const img = new Image();
		img.onload = () => {
			if (img.naturalWidth > 0 && img.naturalHeight > 0) {
				resolve({ width: img.naturalWidth, height: img.naturalHeight });
			} else {
				resolve(null);
			}
		};
		img.onerror = () => resolve(null);
		img.src = dataUrl;
	});
}

async function loadSkinImage(
	theme: string,
	ballooncIndex: number,
	props: Record<string, string>,
): Promise<string | null> {
	const candidates =
		ballooncIndex === 5
			? [`balloonc5.png`, "balloons0.png"]
			: [`balloonc${ballooncIndex}.png`, "balloonc0.png"];

	let rawImg: string | null = null;
	let matchedStem = "";
	for (const file of candidates) {
		const res = (await invoke("load_balloon_image", {
			name: theme,
			file,
		}).catch(() => null)) as string | null;
		if (res) {
			rawImg = res;
			matchedStem = file.replace(/\.[^.]+$/, "");
			break;
		}
	}
	if (!rawImg) return null;

	const isSvg = rawImg.startsWith("data:image/svg+xml");
	let pna: string | null = null;
	if (!isSvg && matchedStem) {
		pna = (await invoke("load_balloon_image", {
			name: theme,
			file: `${matchedStem}.pna`,
		}).catch(() => null)) as string | null;
		if (!pna && matchedStem === "balloonc0") {
			pna = (await invoke("load_balloon_image", {
				name: theme,
				file: "balloonc.pna",
			}).catch(() => null)) as string | null;
		}
	}

	const useSelfAlpha =
		props.use_self_alpha === "1" ||
		props.use_self_alpha?.toLowerCase() === "true";
	return await processChromaKey(rawImg, pna, undefined, { useSelfAlpha });
}

async function applyInputBoxSkin(theme: string, method: string): Promise<void> {
	const shell = document.getElementById("inputbox-shell");
	const body = document.getElementById("inputbox-body");
	if (!shell || !body) return;

	const ballooncIndex = resolveBallooncIndex(method);
	const isTextarea = method === "openTextAreaBox";
	const isMultiControl =
		method === "openSliderInput" ||
		method === "openDateInput" ||
		method === "openTimeInput" ||
		method === "openIpInput";

	let props: Record<string, string> = {};
	try {
		const desc = (await invoke("get_balloon_descript", {
			name: theme,
			scope_id: activeScopeId,
			scopeId: activeScopeId,
			balloon_id: ballooncIndex,
			balloonId: ballooncIndex,
			is_input_box: true,
			isInputBox: true,
		}).catch(() => null)) as DescriptResponse | null;
		if (desc?.properties && typeof desc.properties === "object") {
			props = desc.properties;
		}
	} catch (_e) {}

	// フォント・カラー CSS 変数の反映
	const root = document.documentElement;
	const fontName = props["communicatebox.font.name"] || props["font.name"];
	const fontHeight = Number.parseInt(
		props["communicatebox.font.height"] || props["font.height"] || "",
		10,
	);
	const fontColor =
		parseRgbProp(props, "communicatebox.font.color") ||
		parseRgbProp(props, "font.color");
	const bgColor = parseRgbProp(props, "communicatebox.background.color");
	const placeholderColor = parseRgbProp(
		props,
		"communicatebox.placeholder.color",
	);

	if (fontName) {
		root.style.setProperty(
			"--communicatebox-font-family",
			`"${fontName}", sans-serif`,
		);
	} else {
		root.style.removeProperty("--communicatebox-font-family");
	}
	if (!Number.isNaN(fontHeight) && fontHeight > 0) {
		root.style.setProperty("--communicatebox-font-size", `${fontHeight}px`);
	} else {
		root.style.removeProperty("--communicatebox-font-size");
	}
	if (fontColor) {
		root.style.setProperty("--communicatebox-font-color", fontColor);
	} else {
		root.style.removeProperty("--communicatebox-font-color");
	}
	if (bgColor) {
		root.style.setProperty("--communicatebox-background-color", bgColor);
	} else {
		root.style.removeProperty("--communicatebox-background-color");
	}
	if (placeholderColor) {
		root.style.setProperty(
			"--communicatebox-placeholder-color",
			placeholderColor,
		);
	} else {
		root.style.removeProperty("--communicatebox-placeholder-color");
	}

	const skinImg = await loadSkinImage(theme, ballooncIndex, props);
	const naturalSize = skinImg ? await measureImageDimensions(skinImg) : null;

	const fallbackW = isTextarea ? 400 : 380;
	const fallbackH = isTextarea ? 180 : isMultiControl ? 92 : 68;

	if (skinImg && naturalSize) {
		const winW = Math.max(200, naturalSize.width);
		const winH = Math.max(isTextarea ? 140 : 56, naturalSize.height);
		shell.dataset.skin = "image";
		shell.style.backgroundImage = `url("${skinImg}")`;

		const cbX = Number.parseInt(props["communicatebox.x"] || "", 10);
		const cbY = Number.parseInt(props["communicatebox.y"] || "", 10);
		const cbW = Number.parseInt(props["communicatebox.width"] || "", 10);
		const cbH = Number.parseInt(props["communicatebox.height"] || "", 10);

		const x = !Number.isNaN(cbX) ? Math.max(0, cbX) : 14;
		const y = !Number.isNaN(cbY) ? Math.max(0, cbY) : 14;
		const w =
			!Number.isNaN(cbW) && cbW > 40
				? Math.min(cbW, Math.max(80, winW - x - 4))
				: Math.max(120, winW - x * 2);
		const h =
			!Number.isNaN(cbH) && cbH >= 20
				? Math.min(cbH, Math.max(24, winH - y - 4))
				: Math.max(28, winH - y * 2);

		body.style.left = `${x}px`;
		body.style.top = `${y}px`;
		body.style.width = `${w}px`;
		body.style.height = `${h}px`;

		await invoke("resize_inputbox_window", {
			width: winW,
			height: winH,
		}).catch(() => {});
	} else {
		shell.dataset.skin = "fallback";
		shell.style.backgroundImage = "none";
		body.style.left = "";
		body.style.top = "";
		body.style.width = "";
		body.style.height = "";

		await invoke("resize_inputbox_window", {
			width: fallbackW,
			height: fallbackH,
		}).catch(() => {});
	}
}

function getDialogController() {
	if (!dialogController) {
		const contentHost = document.getElementById("inputbox-content");
		const proxyApp = {
			elements: {
				balloonText: contentHost,
				keroBalloonText: contentHost,
			},
			ghostController: {
				sendShioriEvent: async (eventName: string, refs: unknown[] = []) => {
					if (eventName === "inputbox.autocomplete") {
						const requestId = `inputbox-${Date.now()}-${Math.random().toString(36).slice(2)}`;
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
										scopeId: activeScopeId,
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
						scopeId: activeScopeId,
						event: eventName,
						refs,
					});
					return undefined;
				},
				sendTeachInput: (val: string) => {
					void emit("balloon-dialog-teach-input", {
						scopeId: activeScopeId,
						value: val,
					}).catch(() => {});
				},
				clearTeachHistory: () => {
					void emit("balloon-dialog-clear-teach", {
						scopeId: activeScopeId,
					}).catch(() => {});
				},
			},
		};
		dialogController = createModalDialogControllerInstance({
			app: proxyApp,
			player: { currentScope: activeScopeId },
		}) as Record<string, (...args: unknown[]) => unknown> | null;
	}
	return dialogController;
}

async function handleInputBoxCommand(
	payload?: InputBoxCommandPayload | null,
): Promise<void> {
	if (!payload?.method) return;
	if (typeof payload.scopeId === "number") {
		activeScopeId = payload.scopeId;
	}
	if (typeof payload.theme === "string" && payload.theme.trim().length > 0) {
		activeTheme = payload.theme.trim();
	}

	const controller = getDialogController();
	const fn = controller?.[payload.method];
	if (typeof fn !== "function") return;

	if (payload.method.startsWith("open")) {
		await applyInputBoxSkin(activeTheme, payload.method);
	}

	const result = await Promise.resolve(
		fn.apply(controller, Array.isArray(payload.args) ? payload.args : []),
	);
	if (result instanceof HTMLElement) {
		result.style.marginTop = "0";
	}

	const contentHost = document.getElementById("inputbox-content");
	if (
		(payload.method.startsWith("close") || !contentHost?.children.length) &&
		(!contentHost || contentHost.children.length === 0)
	) {
		void invoke("hide_inputbox_window").catch(() => {});
	}
}

function setupWindowDrag() {
	const shell = document.getElementById("inputbox-shell");
	if (!shell) return;
	shell.addEventListener("pointerdown", (e: PointerEvent) => {
		if (e.button !== 0) return;
		const target = e.target as HTMLElement | null;
		if (target?.closest(INTERACTIVE_SELECTOR)) return;
		if (isTauriAvailable()) {
			void getCurrentWindow()
				.startDragging()
				.catch(() => {});
		}
	});
}

function setupAutoHideObserver() {
	const contentHost = document.getElementById("inputbox-content");
	if (!contentHost || typeof MutationObserver === "undefined") return;
	let hadForm = false;
	const observer = new MutationObserver(() => {
		const count = contentHost.children.length;
		if (count > 0) {
			hadForm = true;
		} else if (hadForm) {
			hadForm = false;
			void invoke("hide_inputbox_window").catch(() => {});
		}
	});
	observer.observe(contentHost, { childList: true });
}

async function initInputBoxWindow() {
	setupWindowDrag();
	setupAutoHideObserver();

	if (!isTauriAvailable()) return;

	await listen("inputbox-command", (event: unknown) => {
		const payload = (event as { payload?: InputBoxCommandPayload })?.payload;
		void handleInputBoxCommand(payload);
	});

	try {
		const pending = (await invoke(
			"take_pending_inputbox_command",
		)) as InputBoxCommandPayload | null;
		if (pending) {
			await handleInputBoxCommand(pending);
		}
	} catch (_e) {}
}

if (typeof document !== "undefined") {
	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", () => {
			void initInputBoxWindow();
		});
	} else {
		void initInputBoxWindow();
	}
}
