// @ts-nocheck
import { emit, invoke, isTauriAvailable } from "../tauri-helper.js";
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

	if (manager.app?.showBalloon) {
		manager.app.showBalloon(`バルーン倍率を ${percent}% に変更しました`);
		setTimeout(() => manager.app?.hideBalloon?.(), 1500);
	}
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
	try {
		if (typeof localStorage !== "undefined") {
			localStorage.setItem("nanai_balloon_theme", themeName);
		}
	} catch (_) {
		// localStorage unavailable
	}

	if (typeof document !== "undefined") {
		const root = document.documentElement;
		if (root) {
			root.setAttribute("data-balloon-theme", themeName);
		}
		if (document.body) {
			if (document.body.classList) {
				for (const cls of Array.from(document.body.classList)) {
					if (cls.startsWith("balloon-theme-")) {
						document.body.classList.remove(cls);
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
	if (isTauriAvailable()) {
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
					const balloonDisplay = manager.app?.elements?.balloonDisplay as
						| HTMLElement
						| null
						| undefined;
					balloonDisplay?.style?.setProperty?.("--balloon-bg-image", cssUrl);
					applyBalloonImageDimensions(dataUrl, balloonDisplay, true);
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
						void Promise.resolve(loadSkin.call(manager, themeName, 0))
							.then((dataUrl) => {
								if (dataUrl) {
									applyBgCss(dataUrl);
								}
							})
							.catch(() => {});
						void Promise.resolve(loadSkin.call(manager, themeName, 1))
							.then((keroDataUrl) => {
								if (!keroDataUrl) return;
								const keroBalloonDisplay =
									(manager.app?.elements?.keroBalloonDisplay as
										| HTMLElement
										| null
										| undefined) ||
									(typeof document !== "undefined" &&
									typeof document.getElementById === "function"
										? document.getElementById("kero-balloon-display")
										: null);
								if (keroBalloonDisplay) {
									keroBalloonDisplay.style?.setProperty?.(
										"--balloon-bg-image",
										`url("${keroDataUrl}")`,
									);
									applyBalloonImageDimensions(
										keroDataUrl,
										keroBalloonDisplay,
										false,
									);
								}
							})
							.catch(() => {});
					}
				}
			}
		} catch (_e) {
			// スキン descript 未定義の場合は無視
		}
	}

	// UKADOC 準拠: OnBalloonChange イベント送信
	const gc = manager.app?.ghostController;
	if (gc?.sendShioriEvent) {
		// NOTIFY OnNotifySelfInfo (Reference5/6 = 新しいバルーン名/パス) を先に送る
		void Promise.resolve(gc.sendSelfInfoNotify?.())
			.catch(() => {})
			.then(() => gc.sendShioriEvent?.("OnBalloonChange", [balloonDisplayName]))
			.then((res: unknown) => {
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
