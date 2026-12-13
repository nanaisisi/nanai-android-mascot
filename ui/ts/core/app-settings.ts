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
	const scalePercent =
		explicitScalePercent ??
		(parseInt(
			String(
				(app.settings?.shellScale as string | number | undefined) ??
					getProfileSetting<string | number>("shellScale") ??
					getProfileState("nanai_shell_scale") ??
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
		setProfileState("nanai_sakura_natural_height", String(sakuraNaturalH));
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
		if (v === undefined || v === null) continue;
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

const PROFILE_SETTINGS_FALLBACK_KEY = "nanai-android-mascot-settings";
const PROFILE_FLUSH_DEBOUNCE_MS = 150;

const profileSettingsStore: Record<string, unknown> = {};
const profileStateStore = new Map<string, string>();
let activeAppRef: import("../../main.js").NanaiAndroidMascotApp | null = null;
let profileFlushTimer: ReturnType<typeof setTimeout> | null = null;
let profileBackendSyncFailed = false;

function buildProfileStatePayload(): Record<string, unknown> {
	const state: Record<string, unknown> = {};
	const offsets: Record<string, unknown> = {};
	const bounds: Record<string, unknown> = {};

	const entries = new Map<string, string>(profileStateStore);
	if (!isTauriAvailable() && typeof localStorage !== "undefined") {
		try {
			for (let i = 0; i < localStorage.length; i++) {
				const k = localStorage.key(i);
				if (!k || entries.has(k)) continue;
				const v = localStorage.getItem(k);
				if (v !== null) entries.set(k, v);
			}
		} catch (_e) {}
	}

	for (const [key, raw] of entries) {
		if (!raw) continue;
		if (key === "nanai_shell_scale" || key === "nanai_balloon_scale") {
			continue;
		}
		if (key === "nanai_balloon_theme") {
			state.balloonTheme = raw;
		} else if (key === "nanai_android_bg_image") {
			state.androidBgImage = raw;
		} else if (key === "nanai_sakura_natural_height") {
			state.sakuraNaturalHeight = raw;
		} else if (key === "nanai_recent_ghosts") {
			try {
				state.recentGhosts = JSON.parse(raw);
			} catch (_e) {}
		} else if (
			key === "nanai_balloon_offset" ||
			key.startsWith("nanai_balloon_offset_")
		) {
			try {
				offsets[key] = JSON.parse(raw);
			} catch (_e) {}
		} else if (key.startsWith("char_bounds_")) {
			try {
				bounds[key] = JSON.parse(raw);
			} catch (_e) {}
		} else {
			state[key] = raw;
		}
	}

	if (Object.keys(offsets).length > 0) state.balloonOffsets = offsets;
	if (Object.keys(bounds).length > 0) state.charBounds = bounds;
	return state;
}

function hydrateProfileStoreFromBackend(
	state: Record<string, unknown>,
	settings: Record<string, unknown>,
): void {
	profileStateStore.clear();
	const setKnown = (key: string, value: unknown, json = false) => {
		if (value === undefined || value === null) return;
		profileStateStore.set(key, json ? JSON.stringify(value) : String(value));
	};
	if (typeof state.balloonTheme === "string" && state.balloonTheme) {
		setKnown("nanai_balloon_theme", state.balloonTheme);
	}
	if (typeof state.androidBgImage === "string" && state.androidBgImage) {
		setKnown("nanai_android_bg_image", state.androidBgImage);
	}
	if (state.sakuraNaturalHeight !== undefined) {
		setKnown("nanai_sakura_natural_height", state.sakuraNaturalHeight);
	}
	setKnown("nanai_shell_scale", settings.shellScale);
	setKnown("nanai_balloon_scale", settings.balloonScale);
	if (Array.isArray(state.recentGhosts)) {
		setKnown("nanai_recent_ghosts", state.recentGhosts, true);
	}
	for (const group of [state.balloonOffsets, state.charBounds]) {
		if (group && typeof group === "object") {
			for (const [k, v] of Object.entries(group as Record<string, unknown>)) {
				setKnown(k, v, true);
			}
		}
	}
	const reserved = new Set([
		"balloonTheme",
		"androidBgImage",
		"sakuraNaturalHeight",
		"recentGhosts",
		"balloonOffsets",
		"charBounds",
	]);
	for (const [k, v] of Object.entries(state)) {
		if (!reserved.has(k) && v !== undefined && v !== null) {
			profileStateStore.set(k, typeof v === "string" ? v : JSON.stringify(v));
		}
	}
}

function buildProfileSavePayload(
	appOverride?: import("../../main.js").NanaiAndroidMascotApp | null,
): {
	settings: Record<string, unknown>;
	state: Record<string, unknown>;
	osSpecific: Record<string, unknown>;
} {
	const targetApp = appOverride ?? activeAppRef;
	const mergedSettings: Record<string, unknown> =
		(targetApp?.settings as Record<string, unknown> | undefined) ??
		profileSettingsStore;
	const { common, osSpecific } = splitCommonAndOsSettings(mergedSettings);
	const state = buildProfileStatePayload();
	return { settings: common, state, osSpecific };
}

function flushProfileToBackend(
	appOverride?: import("../../main.js").NanaiAndroidMascotApp | null,
): void {
	if (profileFlushTimer !== null) {
		clearTimeout(profileFlushTimer);
		profileFlushTimer = null;
	}
	if (!isTauriAvailable() || profileBackendSyncFailed) return;
	const payload = buildProfileSavePayload(appOverride);
	void invoke("save_active_config_profile", payload).catch(() => {});
}

/** プロファイル設定・状態を即座にバックエンドへフラッシュ保存する */
export async function flushProfileToBackendNow(
	appOverride?: import("../../main.js").NanaiAndroidMascotApp | null,
): Promise<void> {
	if (profileFlushTimer !== null) {
		clearTimeout(profileFlushTimer);
		profileFlushTimer = null;
	}
	if (!isTauriAvailable() || profileBackendSyncFailed) return;
	const payload = buildProfileSavePayload(appOverride);
	await invoke("save_active_config_profile", payload).catch(() => {});
}

function scheduleProfileFlush(): void {
	if (!isTauriAvailable()) return;
	if (profileFlushTimer !== null) {
		clearTimeout(profileFlushTimer);
	}
	profileFlushTimer = setTimeout(() => {
		profileFlushTimer = null;
		flushProfileToBackend();
	}, PROFILE_FLUSH_DEBOUNCE_MS);
}

/** プロファイル設定キャッシュをローカルのみ更新する（セカンダリウィンドウの同期用・バックエンド保存なし） */
export function hydrateProfileSettingsLocal(
	partial: Record<string, unknown>,
): void {
	Object.assign(profileSettingsStore, partial);
	if (activeAppRef?.settings) {
		Object.assign(activeAppRef.settings, partial);
	}
}

export type DarkModeOption = "auto" | "light" | "dark";

/** 後方互換性を維持しつつダークモード設定を解決する */
export function resolveDarkModeState(
	darkModeOpt?: unknown,
	legacyDarkMode?: unknown,
): { mode: DarkModeOption; isDark: boolean } {
	const mode: DarkModeOption =
		darkModeOpt === "light" || darkModeOpt === "dark" || darkModeOpt === "auto"
			? darkModeOpt
			: legacyDarkMode === true
				? "dark"
				: "auto";
	let isDark = false;
	if (mode === "dark") {
		isDark = true;
	} else if (mode === "light") {
		isDark = false;
	} else if (
		typeof window !== "undefined" &&
		typeof window.matchMedia === "function"
	) {
		isDark = Boolean(window.matchMedia("(prefers-color-scheme: dark)").matches);
	}
	return { mode, isDark };
}

/** DOM へライト/ダークテーマクラスと属性を適用する */
export function applyUiThemeToDocument(
	darkModeOpt?: unknown,
	legacyDarkMode?: unknown,
): { mode: DarkModeOption; isDark: boolean } {
	const resolved = resolveDarkModeState(darkModeOpt, legacyDarkMode);
	if (typeof document !== "undefined") {
		if (typeof document.body?.classList?.toggle === "function") {
			document.body.classList.toggle("dark-mode", resolved.isDark);
			document.body.classList.toggle("light-mode", !resolved.isDark);
		}
		if (typeof document.documentElement?.setAttribute === "function") {
			document.documentElement.setAttribute(
				"data-theme",
				resolved.isDark ? "dark" : "light",
			);
		}
	}
	return resolved;
}

/** プロファイル設定値を取得する（Tauri時はメモリ/バックエンド優先、非Tauri時はlocalStorageフォールバック） */
export function getProfileSetting<T = unknown>(key: string): T | undefined {
	if (activeAppRef?.settings && key in activeAppRef.settings) {
		return (activeAppRef.settings as Record<string, unknown>)[key] as T;
	}
	if (key in profileSettingsStore) {
		return profileSettingsStore[key] as T;
	}
	if (!isTauriAvailable() && typeof localStorage !== "undefined") {
		try {
			const raw = localStorage.getItem(PROFILE_SETTINGS_FALLBACK_KEY);
			if (raw) {
				const parsed = JSON.parse(raw) as Record<string, unknown>;
				if (parsed && key in parsed) {
					profileSettingsStore[key] = parsed[key];
					return parsed[key] as T;
				}
			}
		} catch (_e) {}
	}
	return undefined;
}

/** プロファイル設定値を保存する（Tauri時はデバウンス付きバックエンド同期、非Tauri時はlocalStorageフォールバック） */
export function setProfileSetting(key: string, value: unknown): void {
	profileSettingsStore[key] = value;
	if (activeAppRef?.settings) {
		(activeAppRef.settings as Record<string, unknown>)[key] = value;
	}
	if (isTauriAvailable()) {
		scheduleProfileFlush();
		return;
	}
	if (typeof localStorage !== "undefined") {
		try {
			const raw = localStorage.getItem(PROFILE_SETTINGS_FALLBACK_KEY);
			const parsed = raw
				? (JSON.parse(raw) as Record<string, unknown>)
				: ({} as Record<string, unknown>);
			parsed[key] = value;
			localStorage.setItem(
				PROFILE_SETTINGS_FALLBACK_KEY,
				JSON.stringify(parsed),
			);
		} catch (_e) {}
	}
}

/** プロファイル状態値を取得する（Tauri時はメモリ/バックエンド優先、非Tauri時はlocalStorageフォールバック） */
export function getProfileState(key: string): string | null {
	if (!isTauriAvailable() && typeof localStorage !== "undefined") {
		try {
			const val = localStorage.getItem(key);
			if (val !== null) {
				profileStateStore.set(key, val);
				return val;
			}
			profileStateStore.delete(key);
			return null;
		} catch (_e) {
			return profileStateStore.get(key) ?? null;
		}
	}
	return profileStateStore.get(key) ?? null;
}

/** プロファイル状態値を保存する（Tauri時はデバウンス付きバックエンド同期、非Tauri時はlocalStorageフォールバック） */
export function setProfileState(key: string, value: string): void {
	profileStateStore.set(key, value);
	if (isTauriAvailable()) {
		scheduleProfileFlush();
		return;
	}
	if (typeof localStorage !== "undefined") {
		try {
			localStorage.setItem(key, value);
		} catch (_e) {}
	}
}

/** プロファイル状態値を削除する（Tauri時はデバウンス付きバックエンド同期、非Tauri時はlocalStorageフォールバック） */
export function removeProfileState(key: string): void {
	profileStateStore.delete(key);
	if (isTauriAvailable()) {
		scheduleProfileFlush();
		return;
	}
	if (typeof localStorage !== "undefined") {
		try {
			localStorage.removeItem(key);
		} catch (_e) {}
	}
}

/** 保持されているプロファイル状態キーの一覧を返す */
export function getAllProfileStateKeys(): string[] {
	if (isTauriAvailable()) {
		return Array.from(profileStateStore.keys());
	}
	const keys = new Set<string>(profileStateStore.keys());
	if (typeof localStorage !== "undefined") {
		try {
			for (let i = 0; i < localStorage.length; i++) {
				const k = localStorage.key(i);
				if (k) keys.add(k);
			}
		} catch (_e) {}
	}
	return Array.from(keys);
}

export const settingsMethods = {
	async loadSettings() {
		const app =
			this as unknown as import("../../main.js").NanaiAndroidMascotApp;
		activeAppRef = app;
		try {
			if (isTauriAvailable()) {
				if (app.settings) {
					Object.assign(profileSettingsStore, app.settings);
				}
				this.setupProfileAutoFlush?.();
				await this.syncSettingsFromProfileBackend();
			} else if (typeof localStorage !== "undefined") {
				const saved = localStorage.getItem(PROFILE_SETTINGS_FALLBACK_KEY);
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
				if (app.settings) {
					Object.assign(profileSettingsStore, app.settings);
				}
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
		activeAppRef = app;
		if (app.settings) {
			Object.assign(profileSettingsStore, app.settings);
		}
		if (isTauriAvailable()) {
			flushProfileToBackend(app);
			return;
		}
		try {
			if (typeof localStorage !== "undefined" && app.settings) {
				localStorage.setItem(
					PROFILE_SETTINGS_FALLBACK_KEY,
					JSON.stringify(app.settings),
				);
			}
		} catch (_error) {
			// ストレージ保存失敗時は無視
		}
	},

	async syncSettingsFromProfileBackend() {
		if (!isTauriAvailable()) return;
		const app =
			this as unknown as import("../../main.js").NanaiAndroidMascotApp;
		activeAppRef = app;
		try {
			const profile = await invoke<{
				slot_name: string;
				settings: Record<string, unknown>;
				state?: Record<string, unknown>;
				os_specific?: Record<string, unknown>;
			}>("get_active_config_profile");
			profileBackendSyncFailed = false;
			const backendSettings = profile?.settings || {};
			const backendState = profile?.state || {};
			const platformOverrides =
				(profile?.os_specific?.[detectPlatformKey()] as
					| Record<string, unknown>
					| undefined) || {};
			if (
				Object.keys(backendSettings).length > 0 ||
				Object.keys(platformOverrides).length > 0 ||
				Object.keys(backendState).length > 0
			) {
				for (const k of Object.keys(profileSettingsStore)) {
					delete profileSettingsStore[k];
				}
				Object.assign(profileSettingsStore, backendSettings, platformOverrides);
				app.settings = {
					...app.settings,
					...backendSettings,
					...platformOverrides,
				};
				hydrateProfileStoreFromBackend(
					backendState,
					app.settings as Record<string, unknown>,
				);
				this.applySettings();
			} else if (app.settings && Object.keys(app.settings).length > 0) {
				Object.assign(profileSettingsStore, app.settings);
				const { common, osSpecific } = splitCommonAndOsSettings(
					app.settings as Record<string, unknown>,
				);
				await invoke("save_active_config_profile", {
					settings: common,
					state: buildProfileStatePayload(),
					osSpecific,
				});
			}
		} catch (error) {
			// 読み込み失敗時は既存プロファイルの上書き保存を抑止する
			profileBackendSyncFailed = true;
			console.warn("Failed to sync settings from profile backend:", error);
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
		activeAppRef = app;
		if (app._profileAutoFlushBound) return;
		app._profileAutoFlushBound = true;

		const flush = () => {
			if (!isTauriAvailable() || !app.settings) return;
			flushProfileToBackend(app);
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
		const { mode: dmOpt, isDark } = applyUiThemeToDocument(
			app.settings?.darkModeOpt,
			app.settings?.darkMode,
		);
		if (isTauriAvailable()) {
			void emit("sync-ui-theme", {
				darkModeOpt: dmOpt,
				darkMode: isDark,
			}).catch(() => {});
		}
		if (
			typeof document !== "undefined" &&
			typeof document.getElementById === "function"
		) {
			const menuWin = (
				document.getElementById("menu-iframe") as HTMLIFrameElement | null
			)?.contentWindow;
			menuWin?.postMessage(
				{ type: "sync-ui-theme", darkModeOpt: dmOpt, darkMode: isDark },
				"*",
			);
		}

		// シェル倍率 (50%〜200%)
		const shellScaleVal =
			(app.settings?.shellScale as string | number) ?? "100";
		const scalePercent = parseInt(String(shellScaleVal), 10) || 100;
		applyCharacterScaleToDom(app, scalePercent);

		// Android バックグラウンド音声ポリシー同期 (#324)
		if (isTauriAvailable()) {
			const allowBgAudio =
				(app.settings?.allowBackgroundAudio as boolean | undefined) ?? true;
			void invoke("set_android_background_audio_policy", {
				allowBackgroundAudio: Boolean(allowBgAudio),
				allow_background_audio: Boolean(allowBgAudio),
			}).catch(() => {});
		}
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
		const raw = getProfileState("nanai_balloon_theme");
		if (raw && !raw.trim().startsWith("{")) {
			savedBalloonTheme = raw.trim();
		}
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
			balloonText.scrollTop = 0;
		}
		balloonDisplay
			?.querySelectorAll?.(".balloon-pos-image, .clickwait-marker")
			?.forEach?.((el) => {
				el.remove();
			});
		const markerEl = balloonDisplay?.querySelector?.(".balloon-marker-text");
		if (markerEl) {
			markerEl.textContent = "";
			(markerEl as HTMLElement).style.display = "none";
		}
		if (balloonDisplay && isSinglePageUi() && !isOverlayWindow()) {
			balloonDisplay.style.display = "none";
		}
		const player = app.sakuraPlayer as
			| {
					isPlaying?: boolean;
					stop?: () => void;
					clearBalloonTimeoutTimer?: () => void;
			  }
			| undefined;
		player?.clearBalloonTimeoutTimer?.();
		if (reason !== "silent") {
			if (player?.isPlaying) {
				player.stop?.();
			}
			const mdc = app.modalDialogController as
				| {
						choiceTimeoutTimer?: ReturnType<typeof setTimeout> | null;
						closeInputBox?: (
							id?: string,
							scope?: number,
							notify?: boolean,
						) => void;
						closeTextAreaBox?: (
							id?: string,
							scope?: number,
							notify?: boolean,
						) => void;
						closeTeachBox?: (notify?: boolean) => void;
						closeCommunicateBox?: (notify?: boolean) => void;
				  }
				| null
				| undefined;
			if (mdc) {
				if (mdc.choiceTimeoutTimer) {
					clearTimeout(mdc.choiceTimeoutTimer);
					mdc.choiceTimeoutTimer = null;
				}
				mdc.closeInputBox?.(undefined, scopeId, false);
				mdc.closeTextAreaBox?.(undefined, scopeId, false);
				if (scopeId === 0) {
					mdc.closeTeachBox?.(false);
					mdc.closeCommunicateBox?.(false);
				}
			}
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
		} else if (reason === "timeout") {
			const lastScript = app.sakuraPlayer?.lastScript || "";
			const gc = app.ghostController as
				| {
						sendBalloonTimeoutNotify?: (
							script?: string,
							scopeId?: number | string,
						) => unknown;
				  }
				| undefined;
			if (gc?.sendBalloonTimeoutNotify) {
				void gc.sendBalloonTimeoutNotify(lastScript, scopeId);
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
				void Promise.resolve(app.loadSettings?.()).then(() => {
					app.applySettings?.();
				});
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
