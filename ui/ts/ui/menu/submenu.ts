/**
 * @file submenu.js
 * @brief 独立サブメニューウィンドウ制御のメインエントリポイント
 */

import {
	applyUiThemeToDocument,
	getProfileSetting,
	getProfileState,
	hydrateProfileSettingsLocal,
	setProfileSetting,
	setProfileState,
} from "../../core/app-settings.js";
import { AppConfig } from "../../core/config.js";
import {
	emit,
	invoke,
	isTauriAvailable,
	listen,
} from "../../core/tauri-helper.js";
import type {
	BalloonMenuItem,
	DressupMenuPayload,
	RecentGhostInput,
} from "../renderers/menu-balloon-dressup-renderer.js";
import type {
	MenuGhostInput,
	MenuGhostItem,
	MenuShellInput,
} from "../renderers/menu-ghost-shell-renderer.js";
import {
	type CalendarMenuState,
	createSyncRevisionGuard,
	type SubmenuSyncStatePatch,
} from "./context-menu-sync.js";
import {
	type HeadlineMenuItem,
	type PluginMenuItem,
	renderSubmenuContent,
} from "./submenu-renderer.js";
import { submenuStore } from "./submenu-store.js";
import { applyShellMenuTheme } from "./submenu-theme.js";

interface TauriSubmenuEvent<T> {
	payload: T;
}

interface SubmenuSyncGhostsPayload {
	ghosts?: MenuGhostInput[];
	currentGhost?: MenuGhostItem | string | null;
	shells?: MenuShellInput[];
	currentShell?: string | null;
	shioriMenuTheme?: Record<string, string> | null;
	recentGhosts?: RecentGhostInput[];
	plugins?: PluginMenuItem[];
	headlines?: HeadlineMenuItem[];
	dressup?: DressupMenuPayload | null;
	scope?: number;
	shellScale?: number;
	balloonScale?: number;
}

interface SubmenuSyncShellsPayload {
	shells?: MenuShellInput[];
	currentShell?: string | null;
	shioriMenuTheme?: Record<string, string> | null;
}

/**
 * [Design Invariant / 設計仕様]
 * サブメニューウィンドウは固定ポップアップとして表示されるため、
 * キャラクターやバルーンウィンドウとは異なり、ドラッグ移動不可（非ドラッグ）仕様です。
 * 誤ってウィンドウドラッグ機能（startDraggingWindow）を追加しないよう注意してください。
 */

let currentSubmenuType = "ghost";

/**
 * サブメニューのアクションをイベントとして送信
 * @param {string} action
 * @param {unknown} [payload]
 */
async function dispatchSubmenuAction(action: string, payload: unknown = null) {
	if (action.startsWith("scale-")) {
		const pct = Number.parseInt(action.replace("scale-", ""), 10);
		if (Number.isFinite(pct) && pct > 0) {
			submenuStore.update({ shellScale: pct });
			setProfileSetting("shellScale", String(pct));
			setProfileState("nanai_shell_scale", String(pct));
		}
	} else if (action.startsWith("balloon-scale-")) {
		const pct = Number.parseInt(action.replace("balloon-scale-", ""), 10);
		if (Number.isFinite(pct) && pct > 0) {
			submenuStore.update({ balloonScale: pct });
			setProfileSetting("balloonScale", String(pct));
			setProfileState("nanai_balloon_scale", String(pct));
		}
	}
	if (globalThis.parent && (globalThis.parent as unknown) !== globalThis) {
		globalThis.parent.postMessage(
			{
				type: "menu-action",
				action: action,
				payload: payload,
				timestamp: Date.now(),
			},
			"*",
		);
	}
	if (isTauriAvailable()) {
		try {
			await emit("menu-action", { action, payload });
			await Promise.all([
				invoke("hide_menu_window"),
				invoke("hide_submenu_window"),
			]);
		} catch (error) {
			console.error("サブメニューアクションの送信に失敗しました:", error);
		}
	}
}

function renderContent(options: { syncShow?: boolean } = {}) {
	const isCalendarSubmenu = currentSubmenuType.startsWith("cal-");
	document.body?.classList?.toggle?.("calendar-mode", isCalendarSubmenu);
	if (isCalendarSubmenu) {
		applyShellMenuTheme(null);
	}
	const state = submenuStore.getState();
	let currentBalloonTheme = state.currentBalloonTheme;
	if (!currentBalloonTheme) {
		currentBalloonTheme =
			getProfileState("nanai_balloon_theme") ||
			document.documentElement.getAttribute("data-balloon-theme") ||
			"nam";
		submenuStore.update({ currentBalloonTheme });
	}
	renderSubmenuContent({
		currentSubmenuType,
		cachedGhosts: state.ghosts,
		currentGhostName: state.currentGhostName,
		cachedShells: state.shells,
		currentShellName: state.currentShellName,
		cachedDressup: submenuStore.getDressup(),
		dressupScope: state.dressupScope,
		cachedBalloons: state.balloons,
		currentBalloonTheme,
		cachedRecentGhosts: state.recentGhosts,
		cachedPlugins: state.plugins,
		cachedHeadlines: state.headlines,
		currentShellScale: state.shellScale,
		currentBalloonScale: state.balloonScale,
		calendarState: state.calendar,
		dispatchSubmenuAction,
	});
	if (options.syncShow) {
		void adjustSubmenuWindowSize(true, true);
	} else {
		scheduleSubmenuWindowResize(false, false);
	}
}

let lastSubmenuWidth: number | null = null;
let lastSubmenuHeight: number | null = null;

export function computeSubmenuWindowSize(): {
	width: number;
	height: number;
} | null {
	const container = document.getElementById("submenu-content");
	const rect =
		container?.getBoundingClientRect?.() ||
		document.body?.getBoundingClientRect?.();
	if (!rect || rect.width <= 0 || rect.height <= 0) {
		return null;
	}
	const width = Math.min(360, Math.max(120, Math.ceil(rect.width)));
	const height = Math.min(520, Math.max(32, Math.ceil(rect.height)));
	return { width, height };
}

export async function adjustSubmenuWindowSize(force = false, show = false) {
	if (!isTauriAvailable()) return;
	const measured = computeSubmenuWindowSize();
	const size = measured ?? (show ? { width: 220, height: 320 } : null);
	if (!size) return;
	if (
		!force &&
		!show &&
		lastSubmenuWidth === size.width &&
		lastSubmenuHeight === size.height
	) {
		return;
	}
	try {
		await invoke("resize_submenu_window", {
			width: size.width,
			height: size.height,
			show,
		});
		lastSubmenuWidth = size.width;
		lastSubmenuHeight = size.height;
	} catch (e) {
		console.warn("Failed to resize submenu window:", e);
	}
}

export function scheduleSubmenuWindowResize(force = false, show = false) {
	if (typeof requestAnimationFrame === "function") {
		requestAnimationFrame(() => {
			void adjustSubmenuWindowSize(force, show);
		});
	} else {
		void adjustSubmenuWindowSize(force, show);
	}
}

if (isTauriAvailable() && typeof ResizeObserver !== "undefined") {
	const observer = new ResizeObserver(() => {
		scheduleSubmenuWindowResize(false, false);
	});
	observer.observe(document.body);
}

if (isTauriAvailable()) {
	listen("set-submenu-type", (rawEvent) => {
		const event = rawEvent as TauriSubmenuEvent<{ type?: string } | null>;
		if (event.payload?.type) {
			currentSubmenuType = event.payload.type;
			renderContent({ syncShow: true });
			if (currentSubmenuType.startsWith("cal-")) {
				void emit("menu-action", { action: "request-calendar-sync" });
				if (!submenuStore.getState().calendar) {
					void Promise.all([
						invoke<Array<{ name: string }>>("scan_calendar_skins").catch(
							() => [],
						),
						invoke<Array<{ name: string }>>("scan_calendar_plugins").catch(
							() => [],
						),
					]).then(([skins, plugins]) => {
						if (!submenuStore.getState().calendar) {
							submenuStore.update({
								calendar: {
									alwaysOnTop: false,
									alwaysCenter: false,
									scale: 1,
									skin: "default",
									skins: Array.isArray(skins) ? skins.map((s) => s.name) : [],
									sensors: Array.isArray(plugins)
										? plugins.map((p) => p.name)
										: [],
								},
							});
							if (currentSubmenuType.startsWith("cal-")) {
								renderContent();
							}
						}
					});
				}
			} else if (
				(currentSubmenuType === "ghost" ||
					currentSubmenuType === "call-ghost") &&
				submenuStore.getState().ghosts.length === 0
			) {
				void emit("menu-action", { action: "request-sync" });
				invoke("scan_ghosts", {
					ghostPath: AppConfig.paths.defaultGhostDir || "assets/ghost",
				})
					.then((res: unknown) => {
						if (
							res &&
							typeof res === "object" &&
							Array.isArray((res as { ghosts?: unknown[] }).ghosts) &&
							(res as { ghosts: unknown[] }).ghosts.length > 0 &&
							submenuStore.getState().ghosts.length === 0
						) {
							submenuStore.update({
								ghosts: (res as { ghosts: MenuGhostInput[] }).ghosts,
							});
							renderContent();
						}
					})
					.catch(() => {});
			}
		}
	});

	listen("sync-calendar-menu", (rawEvent) => {
		const event = rawEvent as TauriSubmenuEvent<CalendarMenuState | null>;
		if (event.payload) {
			submenuStore.update({ calendar: event.payload });
			if (currentSubmenuType.startsWith("cal-")) {
				renderContent();
			}
		}
	});

	const submenuRevisionGuard = createSyncRevisionGuard();
	listen("sync-ghosts", (rawEvent) => {
		const event = rawEvent as TauriSubmenuEvent<
			(SubmenuSyncGhostsPayload & { sync_revision?: number }) | null
		>;
		const data = event.payload;
		if (data && submenuRevisionGuard.accept(data.sync_revision)) {
			const currentGhostName =
				typeof data.currentGhost === "string"
					? data.currentGhost
					: (data.currentGhost?.name ?? null);
			const patch: SubmenuSyncStatePatch = {
				ghosts: data.ghosts || [],
				currentGhostName,
				shells: data.shells || [],
				currentShellName: data.currentShell ?? null,
				recentGhosts: data.recentGhosts || [],
			};
			if (Array.isArray(data.plugins)) {
				patch.plugins = data.plugins;
			}
			if (Array.isArray(data.headlines)) {
				patch.headlines = data.headlines;
			}
			if (typeof data.scope === "number") {
				patch.dressupScope = data.scope;
			}
			if (data.dressup) {
				patch.dressup = data.dressup;
			}
			if (typeof data.shellScale === "number" && data.shellScale > 0) {
				patch.shellScale = data.shellScale;
			}
			if (typeof data.balloonScale === "number" && data.balloonScale > 0) {
				patch.balloonScale = data.balloonScale;
			}
			submenuStore.update(patch);
			const activeShell =
				data.shells?.find(
					(s) =>
						typeof s === "object" && s !== null && s.name === data.currentShell,
				) || data.shells?.[0];
			applyShellMenuTheme(
				activeShell,
				data.shioriMenuTheme,
				submenuStore.getState().dressupScope,
			);
			renderContent();
		}
	});

	listen("sync-shells", (rawEvent) => {
		const event =
			rawEvent as TauriSubmenuEvent<SubmenuSyncShellsPayload | null>;
		const data = event.payload;
		if (data) {
			const prev = submenuStore.getState();
			const shells = data.shells || prev.shells;
			const currentShellName = data.currentShell || prev.currentShellName;
			submenuStore.update({ shells, currentShellName });
			const activeShell =
				shells?.find(
					(s) =>
						typeof s === "object" && s !== null && s.name === currentShellName,
				) || shells?.[0];
			applyShellMenuTheme(activeShell, data.shioriMenuTheme, prev.dressupScope);
			renderContent();
		}
	});

	listen("sync-balloons", (rawEvent) => {
		const event = rawEvent as TauriSubmenuEvent<BalloonMenuItem[] | null>;
		submenuStore.update({ balloons: event.payload || [] });
		renderContent();
	});

	listen("sync-theme", (rawEvent) => {
		const event = rawEvent as TauriSubmenuEvent<string | null | undefined>;
		const currentBalloonTheme = event.payload || null;
		submenuStore.update({ currentBalloonTheme });
		document.documentElement.setAttribute(
			"data-balloon-theme",
			currentBalloonTheme || "",
		);
		for (const cls of Array.from(document.body.classList)) {
			if (cls.startsWith("balloon-theme-")) {
				document.body.classList.remove(cls);
			}
		}
		if (currentBalloonTheme) {
			document.body.classList.add(`balloon-theme-${currentBalloonTheme}`);
		}
		renderContent();
	});

	listen("sync-menu-scope", (rawEvent) => {
		const event = rawEvent as TauriSubmenuEvent<number | string>;
		const scope =
			typeof event.payload === "number"
				? event.payload
				: parseInt(String(event.payload), 10);
		if (!Number.isNaN(scope)) {
			submenuStore.update({ dressupScope: scope });
			if (currentSubmenuType === "dressup") {
				renderContent();
			}
		}
	});

	listen("sync-ui-theme", (rawEvent) => {
		const event = rawEvent as TauriSubmenuEvent<{
			darkModeOpt?: unknown;
			darkMode?: unknown;
		} | null>;
		const payload = event.payload;
		if (!payload) return;
		const resolved = applyUiThemeToDocument(
			payload.darkModeOpt,
			payload.darkMode,
		);
		hydrateProfileSettingsLocal({
			darkModeOpt: resolved.mode,
			darkMode: resolved.isDark,
		});
		if (
			currentSubmenuType === "settings" ||
			currentSubmenuType === "settings-root" ||
			currentSubmenuType === "preferences"
		) {
			renderContent();
		}
	});
}

globalThis.addEventListener("DOMContentLoaded", () => {
	applyUiThemeToDocument(
		getProfileSetting("darkModeOpt"),
		getProfileSetting("darkMode"),
	);
	const savedTheme = getProfileState("nanai_balloon_theme");
	if (savedTheme) {
		document.documentElement.setAttribute("data-balloon-theme", savedTheme);
		document.body.classList.add(`balloon-theme-${savedTheme}`);
	}
	renderContent();
	if (isTauriAvailable()) {
		void emit("menu-action", { action: "request-sync" });
		invoke("notify_submenu_ready").catch(() => {});
	}
});
