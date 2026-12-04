import { applyI18nToDom, setUiLanguageSetting } from "../i18n/index.js";
import {
	emit,
	invoke,
	isNativeMultiWindow,
	isOverlayWindow,
	isSinglePageUi,
	isTauriAvailable,
} from "./tauri-helper.js";

export function computeCharacterBaseFitScale(
	sakuraNaturalHeight: number,
): number {
	return sakuraNaturalHeight > 0
		? Math.min(1.5, 360 / sakuraNaturalHeight)
		: 1.0;
}

export function computeScaledCharacterSize(
	naturalWidth: number,
	naturalHeight: number,
	scaleFactorOrPercent: number,
	sakuraNaturalHeight = 0,
	minSize = 48,
): { width: number; height: number } {
	const factor =
		scaleFactorOrPercent > 10
			? scaleFactorOrPercent / 100
			: scaleFactorOrPercent;
	const safeFactor = Number.isFinite(factor) && factor > 0 ? factor : 1.0;
	const baseFitScale = computeCharacterBaseFitScale(sakuraNaturalHeight);
	return {
		width: Math.max(
			minSize,
			Math.round(naturalWidth * baseFitScale * safeFactor),
		),
		height: Math.max(
			minSize,
			Math.round(naturalHeight * baseFitScale * safeFactor),
		),
	};
}

/**
 * シングルページ/オーバーレイ上で全キャラクター表示枠を実寸比率＋シェル倍率で統一サイズ調整する
 */
export function applyCharacterScaleToDom(
	app: import("../../main.js").NanaiAndroidMascotApp,
	explicitScalePercent?: number,
): void {
	if (typeof document === "undefined") return;
	const readFallbackScale = (key: string): string | null => {
		try {
			const val = localStorage.getItem(key);
			return val && val.trim().length > 0 ? val.trim() : null;
		} catch (_e) {
			return null;
		}
	};
	const scalePercent =
		explicitScalePercent ??
		(parseInt(
			String(
				(app.settings?.shellScale as string | number | undefined) ??
					readFallbackScale("nanai_shell_scale") ??
					"100",
			),
			10,
		) ||
			100);
	const factor = scalePercent / 100;

	const getEl = (id: string) =>
		typeof document.getElementById === "function"
			? document.getElementById(id)
			: null;
	const sakuraImg =
		typeof document.querySelector === "function"
			? document.querySelector<HTMLImageElement>("#sakura-placeholder img")
			: null;
	const sakuraNaturalH = sakuraImg?.naturalHeight ?? 0;
	if (sakuraNaturalH > 0) {
		try {
			localStorage.setItem(
				"nanai_sakura_natural_height",
				String(sakuraNaturalH),
			);
		} catch (_e) {}
	}

	const containers: HTMLElement[] = [];
	const mainDisplay = app.elements?.ghostDisplay || getEl("ghost-display");
	if (mainDisplay) containers.push(mainDisplay);
	const keroDisplay = getEl("kero-display");
	if (keroDisplay) containers.push(keroDisplay);
	if (typeof document.querySelectorAll === "function") {
		for (const el of document.querySelectorAll<HTMLElement>(
			"[id^='char-display-']",
		)) {
			containers.push(el);
		}
	}

	for (const container of containers) {
		const img =
			typeof container.querySelector === "function"
				? container.querySelector<HTMLImageElement>("img")
				: null;
		const natW = img?.naturalWidth ?? 0;
		const natH = img?.naturalHeight ?? 0;
		if (natW > 0 && natH > 0) {
			const { width: w, height: h } = computeScaledCharacterSize(
				natW,
				natH,
				factor,
				sakuraNaturalH,
				48,
			);
			container.style.aspectRatio = "auto";
			container.style.width = `${w}px`;
			container.style.height = `${h}px`;
		} else {
			const isMain = container === mainDisplay;
			const baseW = isMain ? 200 : 140;
			const baseH = isMain ? 400 : 280;
			container.style.width = `${Math.round(baseW * factor)}px`;
			container.style.height = `${Math.round(baseH * factor)}px`;
		}
	}
}

const OS_SPECIFIC_SETTING_KEYS = new Set([
	"androidOverlayUnified",
	"alwaysOnTop",
	"transparent",
	"opacity",
	"locationOpt",
	"tabletModeOpt",
	"autostartEnabled",
]);

function detectPlatformKey(): string {
	if (
		typeof navigator !== "undefined" &&
		/android/i.test(navigator.userAgent)
	) {
		return "android";
	}
	return "desktop";
}

function splitCommonAndOsSettings(settings: Record<string, unknown>): {
	common: Record<string, unknown>;
	osSpecific: Record<string, unknown>;
} {
	const common: Record<string, unknown> = {};
	const osEntries: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(settings)) {
		if (OS_SPECIFIC_SETTING_KEYS.has(k)) {
			osEntries[k] = v;
		} else {
			common[k] = v;
		}
	}
	return {
		common,
		osSpecific: { [detectPlatformKey()]: osEntries },
	};
}

function collectLocalStorageProfileState(): Record<string, unknown> {
	const state: Record<string, unknown> = {};
	if (typeof localStorage === "undefined") return state;
	try {
		const theme = localStorage.getItem("nanai_balloon_theme");
		if (theme) state.balloonTheme = theme;
		const recent = localStorage.getItem("nanai_recent_ghosts");
		if (recent) state.recentGhosts = JSON.parse(recent);
		const offsets: Record<string, unknown> = {};
		const bounds: Record<string, unknown> = {};
		for (let i = 0; i < localStorage.length; i++) {
			const key = localStorage.key(i);
			if (!key) continue;
			if (
				key === "nanai_balloon_offset" ||
				key.startsWith("nanai_balloon_offset_")
			) {
				const raw = localStorage.getItem(key);
				if (raw) offsets[key] = JSON.parse(raw);
			} else if (key.startsWith("char_bounds_")) {
				const raw = localStorage.getItem(key);
				if (raw) bounds[key] = JSON.parse(raw);
			}
		}
		if (Object.keys(offsets).length > 0) state.balloonOffsets = offsets;
		if (Object.keys(bounds).length > 0) state.charBounds = bounds;
	} catch (_e) {
		// localStorage アクセス不可時は空のまま返す
	}
	return state;
}

function hydrateLocalStorageFromProfileState(
	state: Record<string, unknown>,
	settings: Record<string, unknown>,
): void {
	if (typeof localStorage === "undefined") return;
	try {
		if (typeof state.balloonTheme === "string" && state.balloonTheme) {
			localStorage.setItem("nanai_balloon_theme", state.balloonTheme);
		}
		if (settings.shellScale !== undefined) {
			localStorage.setItem("nanai_shell_scale", String(settings.shellScale));
		}
		if (settings.balloonScale !== undefined) {
			localStorage.setItem(
				"nanai_balloon_scale",
				String(settings.balloonScale),
			);
		}
		if (Array.isArray(state.recentGhosts)) {
			localStorage.setItem(
				"nanai_recent_ghosts",
				JSON.stringify(state.recentGhosts),
			);
		}
		if (state.balloonOffsets && typeof state.balloonOffsets === "object") {
			for (const [k, v] of Object.entries(
				state.balloonOffsets as Record<string, unknown>,
			)) {
				localStorage.setItem(k, JSON.stringify(v));
			}
		}
		if (state.charBounds && typeof state.charBounds === "object") {
			for (const [k, v] of Object.entries(
				state.charBounds as Record<string, unknown>,
			)) {
				localStorage.setItem(k, JSON.stringify(v));
			}
		}
	} catch (_e) {
		// 書き込み失敗時は無視
	}
}

export const settingsMethods = {
	loadSettings() {
		const app =
			this as unknown as import("../../main.js").NanaiAndroidMascotApp;
		try {
			const saved = localStorage.getItem("nanai-android-mascot-settings");
			let parsed: Record<string, unknown> | null = null;
			if (saved) {
				parsed = JSON.parse(saved) as Record<string, unknown>;
				app.settings = {
					...app.settings,
					...parsed,
				};
			}
			if (parsed?.shellScale === undefined) {
				const fallbackShellScale = localStorage.getItem("nanai_shell_scale");
				if (fallbackShellScale) {
					app.settings = {
						...app.settings,
						shellScale: fallbackShellScale,
					};
				}
			}
			if (parsed?.balloonScale === undefined) {
				const fallbackBalloonScale = localStorage.getItem(
					"nanai_balloon_scale",
				);
				if (fallbackBalloonScale) {
					app.settings = {
						...app.settings,
						balloonScale: fallbackBalloonScale,
					};
				}
			}
			if (isTauriAvailable()) {
				void this.syncSettingsFromProfileBackend();
				this.setupProfileAutoFlush?.();
			}
		} catch (_error) {
			// 設定未保存またはパース失敗時はデフォルト維持
		}

		// デバッグビルド時・開発環境判定: 明示的未設定時はデフォルトで開発者機能を標準ON
		const isDevEnvironment =
			isTauriAvailable() ||
			(typeof location !== "undefined" &&
				(location.hostname === "localhost" ||
					location.hostname === "127.0.0.1"));

		if (
			isDevEnvironment &&
			(app.settings as Record<string, unknown>)?.developerModeEnabled ===
				undefined
		) {
			app.settings = {
				...app.settings,
				developerModeEnabled: true,
				devModeEnabled: true,
				showCollisionArea: false,
			};
		}
	},

	saveSettings() {
		const app =
			this as unknown as import("../../main.js").NanaiAndroidMascotApp;
		try {
			if (typeof localStorage !== "undefined" && app.settings) {
				localStorage.setItem(
					"nanai-android-mascot-settings",
					JSON.stringify(app.settings),
				);
			}
		} catch (_error) {
			// ストレージ保存失敗時は無視
		}
		if (isTauriAvailable() && app.settings) {
			const { common, osSpecific } = splitCommonAndOsSettings(
				app.settings as Record<string, unknown>,
			);
			const state = collectLocalStorageProfileState();
			void invoke("save_active_config_profile", {
				settings: common,
				state,
				osSpecific,
			}).catch(() => {});
		}
	},

	async syncSettingsFromProfileBackend() {
		if (!isTauriAvailable()) return;
		const app =
			this as unknown as import("../../main.js").NanaiAndroidMascotApp;
		try {
			const profile = await invoke<{
				slot_name: string;
				settings: Record<string, unknown>;
				state?: Record<string, unknown>;
				os_specific?: Record<string, unknown>;
			}>("get_active_config_profile");
			const backendSettings = profile?.settings || {};
			const backendState = profile?.state || {};
			const platformOverrides =
				(profile?.os_specific?.[detectPlatformKey()] as
					| Record<string, unknown>
					| undefined) || {};
			if (
				Object.keys(backendSettings).length > 0 ||
				Object.keys(platformOverrides).length > 0
			) {
				app.settings = {
					...app.settings,
					...backendSettings,
					...platformOverrides,
				};
				if (typeof localStorage !== "undefined") {
					localStorage.setItem(
						"nanai-android-mascot-settings",
						JSON.stringify(app.settings),
					);
				}
				hydrateLocalStorageFromProfileState(
					backendState,
					app.settings as Record<string, unknown>,
				);
				this.applySettings();
			} else if (app.settings && Object.keys(app.settings).length > 0) {
				const { common, osSpecific } = splitCommonAndOsSettings(
					app.settings as Record<string, unknown>,
				);
				await invoke("save_active_config_profile", {
					settings: common,
					state: collectLocalStorageProfileState(),
					osSpecific,
				});
			}
		} catch (_error) {
			// バックエンド未準備時はローカルキャッシュを維持
		}
	},

	setupProfileAutoFlush() {
		if (typeof document === "undefined" && typeof window === "undefined") {
			return;
		}
		const app =
			this as unknown as import("../../main.js").NanaiAndroidMascotApp & {
				_profileAutoFlushBound?: boolean;
			};
		if (app._profileAutoFlushBound) return;
		app._profileAutoFlushBound = true;

		const flush = () => {
			if (!isTauriAvailable() || !app.settings) return;
			const { common, osSpecific } = splitCommonAndOsSettings(
				app.settings as Record<string, unknown>,
			);
			const state = collectLocalStorageProfileState();
			void invoke("save_active_config_profile", {
				settings: common,
				state,
				osSpecific,
			}).catch(() => {});
		};

		if (
			typeof document !== "undefined" &&
			typeof document.addEventListener === "function"
		) {
			document.addEventListener("visibilitychange", () => {
				if (document.visibilityState === "hidden") {
					flush();
				}
			});
		}
		if (
			typeof window !== "undefined" &&
			typeof window.addEventListener === "function"
		) {
			window.addEventListener("pagehide", flush);
		}
	},

	applySettings() {
		const app =
			this as unknown as import("../../main.js").NanaiAndroidMascotApp;

		setUiLanguageSetting(app.settings?.uiLanguage);
		applyI18nToDom();

		// ダークモード設定の適用 (OS自動/ダーク/ライト)
		const dmOpt =
			(app.settings?.darkModeOpt as string) ||
			(app.settings?.darkMode ? "dark" : "auto");
		let isDark = false;
		if (dmOpt === "dark") {
			isDark = true;
		} else if (dmOpt === "light") {
			isDark = false;
		} else if (
			typeof window !== "undefined" &&
			typeof window.matchMedia === "function"
		) {
			isDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
		}
		if (typeof document !== "undefined" && document.body) {
			document.body.classList.toggle("dark-mode", isDark);
			document.documentElement?.setAttribute(
				"data-theme",
				isDark ? "dark" : "light",
			);
		}

		// シェル倍率 (50%〜200%)
		const shellScaleVal =
			(app.settings?.shellScale as string | number) ?? "100";
		const scalePercent = parseInt(String(shellScaleVal), 10) || 100;
		applyCharacterScaleToDom(app, scalePercent);
		if (isTauriAvailable()) {
			invoke("set_character_scale", {
				scale_percent: scalePercent,
				scalePercent,
				scale: scalePercent / 100,
			}).catch(() => {});
		}

		// バルーン倍率
		const balloonScaleVal =
			(app.settings?.balloonScale as string | number) ?? "100";
		const balloonPercent = parseInt(String(balloonScaleVal), 10) || 100;
		const balloonUserScale = Math.max(0.1, Math.min(5.0, balloonPercent / 100));
		const btm = (
			app as unknown as {
				balloonThemeManager?: { userScale?: number; dpiScale?: number };
			}
		).balloonThemeManager;
		if (btm) {
			btm.userScale = balloonUserScale;
		}
		app.balloonUserScale = balloonUserScale;
		const balloonDpiScale = btm?.dpiScale || app.balloonDpiScale || 1;
		const finalBalloonScale = +(balloonUserScale * balloonDpiScale).toFixed(4);
		if (typeof document !== "undefined") {
			document.documentElement?.style?.setProperty?.(
				"--balloon-user-scale",
				String(balloonUserScale),
			);
			const clearOuterScale = (el: HTMLElement | null | undefined) => {
				if (!el?.style?.transform) return;
				if (el.style.transform.includes("scale(")) {
					el.style.transform = el.style.transform.includes(
						"translate(-50%, -50%)",
					)
						? "translate(-50%, -50%)"
						: "";
				}
			};
			clearOuterScale(app.elements?.balloonDisplay);
			clearOuterScale(app.elements?.keroBalloonDisplay);
			document.querySelectorAll?.(".balloon-display")?.forEach?.((el) => {
				clearOuterScale(el as HTMLElement);
			});
			document.querySelectorAll?.(".balloon")?.forEach?.((el) => {
				const bEl = el as HTMLElement;
				bEl.style.transform =
					finalBalloonScale !== 1 ? `scale(${finalBalloonScale})` : "";
				bEl.style.transformOrigin = "top left";
			});
			const shellValEl = document.getElementById?.("android-shell-scale-value");
			if (shellValEl) {
				shellValEl.textContent = `${scalePercent}%`;
			}
			const balloonValEl = document.getElementById?.(
				"android-balloon-scale-value",
			);
			if (balloonValEl) {
				balloonValEl.textContent = `${balloonPercent}%`;
			}
		}

		app.applyBalloonTheme?.();
	},

	applyBalloonTheme() {
		const app =
			this as unknown as import("../../main.js").NanaiAndroidMascotApp;
		let savedBalloonTheme: string | null = null;
		try {
			const raw =
				typeof localStorage !== "undefined"
					? localStorage.getItem("nanai_balloon_theme")
					: null;
			if (raw && !raw.trim().startsWith("{")) {
				savedBalloonTheme = raw.trim();
			}
		} catch (_e) {}
		app.setBalloonTheme?.(
			(app.settings?.balloonTheme as string) ||
				savedBalloonTheme ||
				(app.currentBalloonTheme && app.currentBalloonTheme !== "default"
					? app.currentBalloonTheme
					: null) ||
				"default",
		);
	},

	showBalloon(text: string, scopeId: number = 0) {
		if (String(text ?? "").trim().length === 0) {
			this.hideBalloon(scopeId, "silent");
			return;
		}
		const app =
			this as unknown as import("../../main.js").NanaiAndroidMascotApp;
		const getDocEl = (id: string) =>
			typeof document !== "undefined" &&
			typeof document.getElementById === "function"
				? document.getElementById(id)
				: null;
		const balloonText =
			scopeId === 0
				? app.elements?.balloonText || getDocEl("balloon-text")
				: scopeId === 1
					? app.elements?.keroBalloonText || getDocEl("kero-balloon-text")
					: getDocEl(`char-balloon-text-${scopeId}`) ||
						app.elements?.balloonText ||
						getDocEl("balloon-text");
		const balloonDisplay =
			scopeId === 0
				? app.elements?.balloonDisplay || getDocEl("balloon-display")
				: scopeId === 1
					? app.elements?.keroBalloonDisplay || getDocEl("kero-balloon-display")
					: getDocEl(`char-balloon-display-${scopeId}`) ||
						app.elements?.balloonDisplay ||
						getDocEl("balloon-display");
		const slotEl =
			scopeId === 0
				? app.elements?.sakuraSlot || getDocEl("sakura-slot")
				: scopeId === 1
					? app.elements?.keroSlot || getDocEl("kero-slot")
					: getDocEl(`char-slot-${scopeId}`);

		if (balloonText) {
			balloonText.textContent = text;
		}
		if (balloonDisplay && isSinglePageUi() && !isOverlayWindow()) {
			balloonDisplay.style.display = "block";
		}
		if (slotEl && !isOverlayWindow()) {
			slotEl.style.display = "flex";
		}
		if (isNativeMultiWindow()) {
			const activeTheme = app.currentBalloonTheme || "default";
			const htmlContent = balloonText?.innerHTML || text;
			invoke("show_balloon_window", {
				params: { scopeId, theme: activeTheme, html: htmlContent },
				scope_id: scopeId,
				scopeId,
				theme: activeTheme,
				html: htmlContent,
			})
				.then(() => {
					emit(`update-balloon-content-${scopeId}`, {
						html: htmlContent,
						theme: activeTheme,
					});
				})
				.catch(() => {});
		}
	},

	hideBalloon(
		scopeId: number = 0,
		reason: "close" | "break" | "timeout" | "silent" = "close",
	) {
		const app =
			this as unknown as import("../../main.js").NanaiAndroidMascotApp;
		const getDocEl = (id: string) =>
			typeof document !== "undefined" &&
			typeof document.getElementById === "function"
				? document.getElementById(id)
				: null;
		const balloonDisplay =
			scopeId === 0
				? app.elements?.balloonDisplay || getDocEl("balloon-display")
				: scopeId === 1
					? app.elements?.keroBalloonDisplay || getDocEl("kero-balloon-display")
					: getDocEl(`char-balloon-display-${scopeId}`) ||
						app.elements?.balloonDisplay ||
						getDocEl("balloon-display");
		const balloonText =
			scopeId === 0
				? app.elements?.balloonText || getDocEl("balloon-text")
				: scopeId === 1
					? app.elements?.keroBalloonText || getDocEl("kero-balloon-text")
					: getDocEl(`char-balloon-text-${scopeId}`) ||
						app.elements?.balloonText ||
						getDocEl("balloon-text");
		if (balloonText) {
			balloonText.innerHTML = "";
			balloonText.textContent = "";
		}
		if (balloonDisplay && isSinglePageUi() && !isOverlayWindow()) {
			balloonDisplay.style.display = "none";
		}
		if (isNativeMultiWindow()) {
			invoke("hide_balloon_window", {
				params: { scope_id: scopeId },
				scope_id: scopeId,
				scopeId,
			}).catch(() => {});
			emit(`update-balloon-content-${scopeId}`, {
				html: "",
				theme: app.currentBalloonTheme || "default",
			}).catch(() => {});
		}
		if (reason === "close") {
			const lastScript = app.sakuraPlayer?.lastScript || "";
			const gc = app.ghostController;
			if (gc?.sendBalloonCloseNotify) {
				void gc.sendBalloonCloseNotify(lastScript, scopeId);
			} else if (gc?.sendShioriEvent) {
				void gc.sendShioriEvent("OnBalloonClose", [
					lastScript,
					String(scopeId),
				]);
			}
		} else if (reason === "break") {
			const lastScript = app.sakuraPlayer?.lastScript || "";
			const gc = app.ghostController;
			if (gc?.sendBalloonBreakNotify) {
				void gc.sendBalloonBreakNotify(lastScript, scopeId);
			} else if (gc?.sendShioriEvent) {
				void gc.sendShioriEvent("OnBalloonBreak", [
					lastScript,
					String(scopeId),
				]);
			}
		}
	},

	async playSakuraScript(script: string) {
		const app =
			this as unknown as import("../../main.js").NanaiAndroidMascotApp;
		let translated = script;
		const ghostName = app.ghostController?.currentGhost?.name;
		const shellName =
			(app.ghostController as { currentShellName?: string } | undefined)
				?.currentShellName ?? null;

		let order: string[] = ["shiori"];
		let ghostMakoto: string | null = null;
		let shellMakoto: string | null = null;
		if (ghostName) {
			try {
				const info = await invoke<{
					ghost_makoto: string | null;
					shell_makoto: string | null;
					order: string[];
				}>("get_makoto_translators", { ghostName, shellName });
				ghostMakoto = info?.ghost_makoto ?? null;
				shellMakoto = info?.shell_makoto ?? null;
				if (Array.isArray(info?.order) && info.order.length > 0) {
					order = info.order;
				}
			} catch {
				// Fallback to default shiori-only order when command is unavailable
			}
		}

		for (const stage of order) {
			if (stage === "shiori") {
				try {
					const res = await invoke<string>("send_on_translate", {
						script: translated,
					});
					if (typeof res === "string" && res.length > 0) {
						translated = res;
					}
				} catch {
					// Keep current script if OnTranslate fails or is unavailable
				}
			} else if (stage === "ghost" && ghostMakoto) {
				try {
					const res = await invoke<string>("execute_makoto_translate", {
						dllPath: ghostMakoto,
						script: translated,
					});
					if (typeof res === "string" && res.length > 0) {
						translated = res;
					}
				} catch {
					// Keep current script if ghost makoto.dll fails or is unsupported (e.g. Android)
				}
			} else if (stage === "shell" && shellMakoto) {
				try {
					const res = await invoke<string>("execute_makoto_translate", {
						dllPath: shellMakoto,
						script: translated,
					});
					if (typeof res === "string" && res.length > 0) {
						translated = res;
					}
				} catch {
					// Keep current script if shell makoto.dll fails or is unsupported (e.g. Android)
				}
			}
		}

		return app.sakuraPlayer?.play?.(translated);
	},

	startSecondTimer() {
		document.addEventListener("visibilitychange", () => {
			if (document.visibilityState === "visible") {
				const app =
					this as unknown as import("../../main.js").NanaiAndroidMascotApp;
				app.loadSettings?.();
				app.applySettings?.();
				if (isOverlayWindow() && app.elements?.ghostDisplay) {
					const fitW = Math.round(
						Number.parseFloat(app.elements.ghostDisplay.style.width) || 180,
					);
					const fitH = Math.round(
						Number.parseFloat(app.elements.ghostDisplay.style.height) || 320,
					);
					if (fitW > 0 && fitH > 0) {
						void invoke("resize_overlay_window", {
							width: fitW,
							height: fitH,
						}).catch(() => {});
					}
				}
				void app.ghostController?.sendShioriEvent?.("OnWindowStateRestore");
			}
		});
	},
};
