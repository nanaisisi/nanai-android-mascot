// @ts-nocheck
import { setProfileSetting, setProfileState } from "../../app-settings.js";
import { emit, invoke, isTauriAvailable } from "../../tauri-helper.js";
import {
	BALLOON_SCALE_MAP,
	MAX_BALLOON_SCALE,
	MIN_BALLOON_SCALE,
} from "./balloon-theme-constants.js";

export interface BalloonThemeManagerInterface {
	userScale: number;
	dpiScale?: number;
	currentTheme?: string;
	app?: {
		balloonUserScale?: number;
		balloonDpiScale?: number;
		currentBalloonTheme?: string;
		availableBalloons?: Array<
			| {
					dir_name?: string;
					name?: string;
					id?: string;
					[key: string]: unknown;
			  }
			| string
		>;
		ghostController?: {
			sendBalloonScalingNotify?: (
				afterX: number,
				beforeX: number,
				afterY: number,
				beforeY: number,
			) => unknown;
			sendShioriEvent?: (event: string, args?: string[]) => unknown;
			sendSelfInfoNotify?: () => Promise<unknown>;
			[key: string]: unknown;
		};
		showBalloon?: (message: string) => unknown;
		hideBalloon?: () => unknown;
		elements?: {
			balloonDisplay?: HTMLElement | null;
			[key: string]: HTMLElement | null | undefined;
		};
		applyBalloonDescript?: (props: unknown) => unknown;
		[key: string]: unknown;
	} | null;
	clearValidRectCache: (targetScopeId?: number | null) => void;
	resetDescript: () => void;
	[key: string]: unknown;
}

export function applyBalloonScale(
	manager: BalloonThemeManagerInterface,
	actionOrScale: string | number,
) {
	const prevScale = manager.userScale || 1;
	const prevPercent = Math.round(prevScale * 100);

	let rawScale = 1;
	if (typeof actionOrScale === "number") {
		rawScale = actionOrScale;
	} else if (BALLOON_SCALE_MAP[actionOrScale]) {
		rawScale = parseFloat(BALLOON_SCALE_MAP[actionOrScale]) || 1;
	} else if (actionOrScale.startsWith("balloon-scale-")) {
		const pct = Number.parseInt(
			actionOrScale.replace("balloon-scale-", ""),
			10,
		);
		rawScale = Number.isFinite(pct) && pct > 0 ? pct / 100 : 1;
	} else {
		rawScale = parseFloat(actionOrScale) || 1;
	}

	if (Number.isNaN(rawScale) || !Number.isFinite(rawScale)) {
		rawScale = 1;
	}

	// 境界値安全クランプ [0.1, 5.0]
	const scale = Math.max(
		MIN_BALLOON_SCALE,
		Math.min(MAX_BALLOON_SCALE, rawScale),
	);

	manager.userScale = scale;
	if (manager.app) {
		manager.app.balloonUserScale = scale;
	}
	const dpiScale = manager.dpiScale || manager.app?.balloonDpiScale || 1;
	const finalScale = +(scale * dpiScale).toFixed(4);
	const percent = Math.round(scale * 100);
	if (manager.app?.settings) {
		(manager.app.settings as Record<string, unknown>).balloonScale =
			String(percent);
		(manager.app as { saveSettings?: () => void }).saveSettings?.();
	}
	setProfileSetting("balloonScale", String(percent));
	setProfileState("nanai_balloon_scale", String(percent));

	if (typeof document !== "undefined") {
		const root = document.documentElement;
		if (root) {
			root.style.setProperty("--balloon-user-scale", String(scale));
		}
		if (typeof document.querySelectorAll === "function") {
			for (const balloonEl of document.querySelectorAll<HTMLElement>(
				".balloon",
			)) {
				balloonEl.style.transform = `scale(${finalScale})`;
				balloonEl.style.transformOrigin = "top left";
			}
		} else {
			const balloonEl = document.querySelector(
				".balloon",
			) as HTMLElement | null;
			if (balloonEl?.style) {
				balloonEl.style.transform = `scale(${finalScale})`;
				balloonEl.style.transformOrigin = "top left";
			}
		}
	}

	if (isTauriAvailable()) {
		emit("balloon-scale-changed", {
			userScale: scale,
			dpiScale,
			finalScale,
		});
		void invoke("set_balloon_scale", {
			user_scale: scale,
			userScale: scale,
			dpi_scale: dpiScale,
			dpiScale,
			final_scale: finalScale,
			finalScale,
		}).catch(() => {});
	}

	// UKADOC準拠: OnBalloonScaling SHIORIイベント送信
	if (percent !== prevPercent) {
		const gc = manager.app?.ghostController;
		if (gc?.sendBalloonScalingNotify) {
			void gc.sendBalloonScalingNotify(
				percent,
				prevPercent,
				percent,
				prevPercent,
			);
		} else if (gc?.sendShioriEvent) {
			void gc.sendShioriEvent("OnBalloonScaling", [
				String(percent),
				String(prevPercent),
				String(percent),
				String(prevPercent),
			]);
		}
	}

	(manager.app as { syncMenuGhosts?: () => void })?.syncMenuGhosts?.();
	return { scale, finalScale, percent };
}

export function computeProportionalBalloonDimensions(
	naturalWidth: number,
	naturalHeight: number,
	viewportWidth = 0,
	viewportHeight = 0,
): { width: number; height: number } {
	if (naturalWidth <= 0 || naturalHeight <= 0) {
		return { width: 0, height: 0 };
	}
	let scale = 1;
	if (viewportWidth > 32) {
		const maxW = Math.max(120, viewportWidth - 24);
		if (naturalWidth > maxW) {
			scale = Math.min(scale, maxW / naturalWidth);
		}
	}
	if (viewportHeight > 64) {
		const maxH = Math.max(120, Math.floor(viewportHeight * 0.7));
		if (naturalHeight > maxH) {
			scale = Math.min(scale, maxH / naturalHeight);
		}
	}
	return {
		width: Math.max(1, Math.round(naturalWidth * scale)),
		height: Math.max(1, Math.round(naturalHeight * scale)),
	};
}

export function applyBalloonImageDimensions(
	dataUrl: string,
	targetEl: HTMLElement | null | undefined,
	applyToRoot: boolean,
) {
	if (!dataUrl || typeof Image === "undefined") return;
	const img = new Image();
	img.onload = () => {
		const naturalW = img.naturalWidth || img.width || 0;
		const naturalH = img.naturalHeight || img.height || 0;
		if (naturalW <= 0 || naturalH <= 0) return;
		const vw =
			typeof globalThis.innerWidth === "number" ? globalThis.innerWidth : 0;
		const vh =
			typeof globalThis.innerHeight === "number" ? globalThis.innerHeight : 0;
		const { width: w, height: h } = computeProportionalBalloonDimensions(
			naturalW,
			naturalH,
			vw,
			vh,
		);
		const applyVars = (el: HTMLElement | null | undefined) => {
			if (!el?.style?.setProperty) return;
			el.style.setProperty("--balloon-width", `${w}px`);
			el.style.setProperty("--balloon-height", `${h}px`);
			el.style.setProperty("--balloon-min-height", `${h}px`);
			el.style.setProperty("--balloon-max-height", `${h}px`);
		};
		if (applyToRoot && typeof document !== "undefined") {
			applyVars(document.documentElement);
		}
		applyVars(targetEl);
		const inner =
			typeof targetEl?.querySelector === "function"
				? (targetEl.querySelector(".balloon") as HTMLElement | null)
				: null;
		applyVars(inner);
	};
	img.src = dataUrl;
}

export async function setBalloonThemeImpl(
	manager: BalloonThemeManagerInterface,
	themeName: string | undefined,
	options?: { notifyShiori?: boolean },
) {
	console.log(
		`💬 [BalloonTheme] setBalloonThemeImpl called with theme: ${themeName}, current: ${manager.currentTheme}`,
	);
	if (!themeName) {
		console.warn("⚠️ [BalloonTheme] themeName is empty or undefined");
		return;
	}
	manager.currentTheme = themeName;
	if (manager.app) {
		manager.app.currentBalloonTheme = themeName;
	}
	setProfileState("nanai_balloon_theme", themeName);

	if (typeof document !== "undefined") {
		const root = document.documentElement;
		if (root) {
			root.setAttribute("data-balloon-theme", themeName);
		}
		if (document.body) {
			if (typeof document.body.classList?.add === "function") {
				for (const cls of Array.from(document.body.classList)) {
					if (cls.startsWith("balloon-theme-")) {
						document.body.classList?.remove?.(cls);
					}
				}
				document.body.classList.add(`balloon-theme-${themeName}`);
			} else {
				document.body.className = `balloon-theme-${themeName}`;
			}
		}
	}
	manager.app?.elements?.balloonDisplay?.setAttribute(
		"data-balloon-theme",
		themeName,
	);

	if (isTauriAvailable()) {
		emit("sync-theme", themeName);
		emit("balloon-theme-changed", { theme: themeName });
		if (themeName === "nam_vertical") {
			void invoke("set_balloon_offset", {
				scopeId: 0,
				x: -40,
				y: -210,
			}).catch(() => {});
			void invoke("set_balloon_offset", {
				scopeId: 1,
				x: -40,
				y: -210,
			}).catch(() => {});
		} else if (themeName === "nam") {
			void invoke("reset_balloon_positions").catch(() => {});
		}
	}

	manager.clearValidRectCache();
	manager.resetDescript();
	// OnBalloonChange の Reference0 は descript.txt の name (ディレクトリ名ではない)
	let balloonDisplayName = themeName;
	let balloonPath = "";
	if (isTauriAvailable()) {
		try {
			const id = (await invoke("get_balloon_identity", {
				name: themeName,
			})) as { name?: string; path?: string } | null;
			if (typeof id?.name === "string" && id.name.trim()) {
				balloonDisplayName = id.name.trim();
			}
			if (typeof id?.path === "string") {
				balloonPath = id.path;
			}
		} catch (_e) {}
		try {
			const props = (await invoke("balloon_manifest", {
				name: themeName,
			})) as Record<string, string>;
			if (props && typeof props === "object") {
				if (typeof props.name === "string" && props.name.trim()) {
					balloonDisplayName = props.name.trim();
				}
				manager.app?.applyBalloonDescript?.(props);

				const applyBgCss = (dataUrl: string) => {
					manager.computeValidRect(props, dataUrl, 0);
					const cssUrl = `url("${dataUrl}")`;
					if (typeof document !== "undefined") {
						const root = document.documentElement;
						root?.style?.setProperty?.("--balloon-bg-image", cssUrl);
					}
					const applyToElement = (
						el: HTMLElement | null | undefined,
						isRootScope: boolean,
					) => {
						if (!el) return;
						el.style?.setProperty?.("--balloon-bg-image", cssUrl);
						const inner =
							typeof el.querySelector === "function"
								? (el.querySelector(".balloon") as HTMLElement | null)
								: null;
						inner?.style?.setProperty?.("--balloon-bg-image", cssUrl);
						applyBalloonImageDimensions(dataUrl, el, isRootScope);
					};
					const balloonDisplay = manager.app?.elements?.balloonDisplay as
						| HTMLElement
						| null
						| undefined;
					applyToElement(balloonDisplay, false);
					if (typeof document !== "undefined") {
						const keroDisplay =
							(manager.app?.elements?.keroBalloonDisplay as
								| HTMLElement
								| null
								| undefined) ||
							document.getElementById?.("kero-balloon-display");
						if (keroDisplay && keroDisplay !== balloonDisplay) {
							applyToElement(keroDisplay, false);
						}
						document.querySelectorAll?.(".balloon-display")?.forEach?.((el) => {
							const htmlEl = el as HTMLElement;
							if (htmlEl !== balloonDisplay && htmlEl !== keroDisplay) {
								applyToElement(htmlEl, false);
							}
						});
					}
				};

				const bgImage = props["balloon.image"] || props.balloon_image;
				if (bgImage) {
					void invoke<string | null>("load_balloon_image", {
						name: themeName,
						file: bgImage,
					})
						.then((dataUrl) => {
							if (dataUrl) {
								applyBgCss(dataUrl);
							}
						})
						.catch(() => {});
				} else {
					const loadSkin = (
						manager as {
							loadSkinImages?: (
								theme: string,
								scopeId: number,
							) => Promise<string | null>;
						}
					).loadSkinImages;
					if (typeof loadSkin === "function") {
						const applyScopeSkin = (
							targetEl: HTMLElement | null | undefined,
							targetScope: number,
							isRootScope: boolean,
						) => {
							if (!targetEl) return;
							void Promise.resolve(
								loadSkin.call(manager, themeName, targetScope),
							)
								.then((scopeDataUrl) => {
									if (!scopeDataUrl) return;
									if (isRootScope && typeof document !== "undefined") {
										document.documentElement?.style?.setProperty?.(
											"--balloon-bg-image",
											`url("${scopeDataUrl}")`,
										);
									}
									targetEl.style?.setProperty?.(
										"--balloon-bg-image",
										`url("${scopeDataUrl}")`,
									);
									const inner =
										typeof targetEl.querySelector === "function"
											? (targetEl.querySelector(
													".balloon",
												) as HTMLElement | null)
											: null;
									inner?.style?.setProperty?.(
										"--balloon-bg-image",
										`url("${scopeDataUrl}")`,
									);
									applyBalloonImageDimensions(
										scopeDataUrl,
										targetEl,
										isRootScope,
									);
								})
								.catch(() => {});
						};

						const mainDisplay =
							(manager.app?.elements?.balloonDisplay as
								| HTMLElement
								| null
								| undefined) ||
							(typeof document !== "undefined"
								? document.getElementById?.("balloon-display")
								: null);
						const keroDisplay =
							(manager.app?.elements?.keroBalloonDisplay as
								| HTMLElement
								| null
								| undefined) ||
							(typeof document !== "undefined"
								? document.getElementById?.("kero-balloon-display")
								: null);
						applyScopeSkin(mainDisplay, 0, false);
						applyScopeSkin(keroDisplay, 1, false);
						if (typeof document !== "undefined") {
							document
								.querySelectorAll?.(".balloon-display")
								?.forEach?.((el) => {
									const htmlEl = el as HTMLElement;
									const match = /^char-balloon-display-(\d+)$/.exec(
										htmlEl.id || "",
									);
									if (match) {
										applyScopeSkin(
											htmlEl,
											Number.parseInt(match[1], 10),
											false,
										);
									}
								});
						}
					}
				}
			}
		} catch (_e) {
			// スキン descript 未定義の場合は無視
		}
	}

	// UKADOC 準拠: OnBalloonChange イベント送信
	const gc = manager.app?.ghostController;
	if (options?.notifyShiori !== false && gc?.sendShioriEvent) {
		// NOTIFY OnNotifySelfInfo (Reference5/6 = 新しいバルーン名/パス) を先に送る
		void Promise.resolve(gc.sendSelfInfoNotify?.())
			.catch(() => {})
			.then(() =>
				gc.sendShioriEvent?.("OnBalloonChange", [
					balloonDisplayName,
					balloonPath,
				]),
			)
			.then((res: unknown) => {
				if (
					res &&
					typeof res === "object" &&
					(res as { status?: number }).status === 204
				) {
					return;
				}
				const script =
					typeof res === "string"
						? res
						: (res as { value?: string; headers?: { value?: string } } | null)
								?.value ||
							(res as { value?: string; headers?: { value?: string } } | null)
								?.headers?.value ||
							"";
				if (script && typeof script === "string") {
					(
						manager.app as {
							playSakuraScript?: (s: string) => unknown;
						}
					)?.playSakuraScript?.(script);
				}
			})
			.catch(() => {});
	}
}
