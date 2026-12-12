import { actionMethods } from "../app-actions.js";
import {
	getProfileState,
	removeProfileState,
	setProfileState,
} from "../app-settings.js";
import {
	invoke,
	isOverlayWindow,
	isSinglePageUi,
	isTauriAvailable,
} from "../tauri-helper.js";

export async function scanBalloons(appContext: {
	scanBalloons?: () => Promise<unknown[]>;
}): Promise<unknown[]> {
	return (
		(
			actionMethods as unknown as Record<string, () => Promise<unknown[]>>
		).scanBalloons?.call(appContext) || []
	);
}

export interface CalendarSkinScanItem {
	name: string;
	dir_name: string;
	path: string;
	descript?: Record<string, string>;
}

export interface CalendarPluginScanItem {
	name: string;
	dir_name: string;
	path: string;
}

export async function scanCalendarAssets(appContext: {
	calendarSkins?: string[];
	calendarSkinPaths?: string[];
	calendarSkinInfoMap?: Record<string, CalendarSkinScanItem>;
	calendarPlugins?: string[];
	calendarPluginPaths?: string[];
}): Promise<void> {
	if (!isTauriAvailable()) return;
	try {
		const [skins, plugins] = await Promise.all([
			invoke<CalendarSkinScanItem[]>("scan_calendar_skins").catch(() => []),
			invoke<CalendarPluginScanItem[]>("scan_calendar_plugins").catch(() => []),
		]);
		if (Array.isArray(skins)) {
			appContext.calendarSkins = skins.map((s) => s.name);
			appContext.calendarSkinPaths = skins.map((s) => s.path);
			const infoMap: Record<string, CalendarSkinScanItem> = {};
			for (const s of skins) {
				infoMap[s.name] = s;
				if (s.dir_name && !infoMap[s.dir_name]) {
					infoMap[s.dir_name] = s;
				}
			}
			appContext.calendarSkinInfoMap = infoMap;
		}
		if (Array.isArray(plugins)) {
			appContext.calendarPlugins = plugins.map((p) => p.name);
			appContext.calendarPluginPaths = plugins.map((p) => p.path);
		}
	} catch (e) {
		console.warn("カレンダースキン/センサスキャン失敗:", e);
	}
}

export async function scanPlugins(appContext: {
	availablePlugins?: unknown[];
	calendarSkins?: string[];
	calendarSkinPaths?: string[];
	calendarSkinInfoMap?: Record<string, CalendarSkinScanItem>;
	calendarPlugins?: string[];
	calendarPluginPaths?: string[];
}): Promise<void> {
	if (!isTauriAvailable()) return;
	await scanCalendarAssets(appContext);
	try {
		const plugins = await invoke<string[]>("scan_plugins");
		if (Array.isArray(plugins) && plugins.length > 0) {
			appContext.availablePlugins = plugins;
			console.log("✨ プラグインスキャン完了:", plugins.length);
		}
	} catch (e) {
		console.error("プラグインスキャン失敗:", e);
	}
}

const BG_STORAGE_KEY = "nanai_android_bg_image";

export function applyAndroidBackgroundImage(dataUrl?: string | null): void {
	if (typeof document === "undefined" || !document.body?.style) return;
	const url = dataUrl !== undefined ? dataUrl : getProfileState(BG_STORAGE_KEY);
	if (url) {
		document.body.style.backgroundImage = `url("${url}")`;
		document.body.style.backgroundSize = "cover";
		document.body.style.backgroundPosition = "center";
		document.body.style.backgroundRepeat = "no-repeat";
	} else {
		document.body.style.backgroundImage = "";
	}
}

export function saveAndroidBackgroundImage(dataUrl: string | null): void {
	if (dataUrl) {
		setProfileState(BG_STORAGE_KEY, dataUrl);
	} else {
		removeProfileState(BG_STORAGE_KEY);
	}
	applyAndroidBackgroundImage(dataUrl);
}

export function initUIEnvironment(appContext: {
	elements: Record<string, HTMLElement | null>;
}): void {
	if (isTauriAvailable() && !isSinglePageUi()) {
		const menuBtn = document.getElementById("menu-btn");
		if (menuBtn) menuBtn.style.display = "none";
		const androidMenuBtn = document.getElementById("android-menu-btn");
		if (androidMenuBtn) androidMenuBtn.style.display = "none";
	}
	if (isOverlayWindow() && typeof document !== "undefined" && document.body) {
		document.body.classList.add("is-android-overlay");
		const topRightMenu = document.querySelector<HTMLElement>(".top-right-menu");
		if (topRightMenu) topRightMenu.style.display = "none";
	}
	if (isSinglePageUi() && !isOverlayWindow()) {
		applyAndroidBackgroundImage();
	}
	const ids: Record<string, string> = {
		ghostDisplay: "ghost-display",
		ghostCharacter: "ghost-character",
		keroDisplay: "kero-display",
		keroCharacter: "kero-character",
		sakuraSlot: "sakura-slot",
		keroSlot: "kero-slot",
		balloonDisplay: "balloon-display",
		balloonText: "balloon-text",
		keroBalloonDisplay: "kero-balloon-display",
		keroBalloonText: "kero-balloon-text",
		menuContainer: "menu-iframe-container",
		menuBtn: "menu-btn",
		androidMenuBtn: "android-menu-btn",
		androidMenuPanel: "android-menu-panel",
		quickBubble: "quick-bubble",
		quickActionsPanel: "quick-actions-panel",
	};
	appContext.elements = Object.fromEntries(
		Object.entries(ids).map(([key, id]) => [key, document.getElementById(id)]),
	);
}
