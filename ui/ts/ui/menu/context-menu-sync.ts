import {
	applyUiThemeToDocument,
	getProfileState,
	hydrateProfileSettingsLocal,
} from "../../core/app-settings.js";
import { isTauriAvailable, listen } from "../../core/tauri-helper.js";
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
import type { MenuDispatcher } from "./menu-dispatcher.js";
import type { MenuSubmenuRenderer } from "./menu-submenu-renderer.js";
import type { HeadlineMenuItem, PluginMenuItem } from "./submenu-renderer.js";

export interface CalendarMenuState {
	alwaysOnTop: boolean;
	alwaysCenter: boolean;
	scale: number;
	skin: string;
	skins: string[];
	sensors: string[];
}

export interface SubmenuSyncStatePatch {
	ghosts?: MenuGhostInput[];
	currentGhostName?: string | null;
	shells?: MenuShellInput[];
	currentShellName?: string | null;
	dressup?: DressupMenuPayload | null;
	dressupScope?: number;
	balloons?: BalloonMenuItem[];
	currentBalloonTheme?: string | null;
	recentGhosts?: RecentGhostInput[];
	plugins?: PluginMenuItem[];
	headlines?: HeadlineMenuItem[];
	shellScale?: number;
	balloonScale?: number;
	calendar?: CalendarMenuState;
}

interface TauriSyncEvent<T> {
	payload: T;
}

interface SyncGhostsPayload {
	sync_revision?: number;
	ghosts?: MenuGhostInput[];
	currentGhost?: MenuGhostItem | string | null;
	shells?: MenuShellInput[];
	currentShell?: string | null;
	shioriMenuTheme?: Record<string, string> | null;
	scope?: number;
	dressup?: DressupMenuPayload | null;
	recentGhosts?: RecentGhostInput[];
	plugins?: PluginMenuItem[];
	headlines?: HeadlineMenuItem[];
	captions?: Record<string, string>;
	shellScale?: number;
	balloonScale?: number;
}

const syncGlobal = globalThis as typeof globalThis & {
	_lastBalloons?: BalloonMenuItem[] | null;
};

export function createSyncRevisionGuard() {
	let latestRevision = 0;
	return {
		accept(revision?: number): boolean {
			if (typeof revision !== "number" || !Number.isFinite(revision)) {
				return true;
			}
			if (revision < latestRevision) {
				return false;
			}
			latestRevision = revision;
			return true;
		},
		current(): number {
			return latestRevision;
		},
	};
}

export function setupContextMenuSync(
	dispatcher: MenuDispatcher,
	renderer: MenuSubmenuRenderer,
	onScopeSync?: () => void,
	onContentUpdate?: () => void,
	onDataSync?: (patch: SubmenuSyncStatePatch) => void,
) {
	const revisionGuard = createSyncRevisionGuard();
	if (isTauriAvailable()) {
		listen("sync-menu-scope", (rawEvent) => {
			const event = rawEvent as TauriSyncEvent<number | string>;
			const scope =
				typeof event.payload === "number"
					? event.payload
					: parseInt(String(event.payload), 10);
			if (!Number.isNaN(scope)) {
				dispatcher.setScope(scope);
				onScopeSync?.();
				if (scope < 0) {
					return;
				}
				renderer.renderDressupSubmenu(null, scope);
				onDataSync?.({ dressupScope: scope });
				dispatcher.dispatchAction("request-sync");
			}
		});
		listen("sync-calendar-menu", (rawEvent) => {
			const event = rawEvent as TauriSyncEvent<CalendarMenuState | null>;
			if (event.payload) {
				onDataSync?.({ calendar: event.payload });
			}
		});
		listen("sync-ghosts", (rawEvent) => {
			const event = rawEvent as TauriSyncEvent<SyncGhostsPayload | null>;
			const data = event.payload;
			if (dispatcher.currentScope < 0) {
				return;
			}
			if (data && revisionGuard.accept(data.sync_revision)) {
				const syncRev = data.sync_revision;
				const ghostName =
					typeof data.currentGhost === "string"
						? data.currentGhost
						: data.currentGhost?.name;
				renderer.renderGhostSubmenu(data.ghosts || [], data.currentGhost);
				renderer.renderCallGhostSubmenu(data.ghosts || []);
				if (data.shells) {
					renderer.renderShellSubmenu(
						data.shells,
						data.currentShell,
						ghostName,
					);
				}
				if (data.dressup) {
					renderer.renderDressupSubmenu(data.dressup, dispatcher.currentScope);
				}
				renderer.renderRecentSubmenu(data.recentGhosts || []);
				const activeShell =
					data.shells?.find(
						(s) =>
							typeof s === "object" &&
							s !== null &&
							s.name === data.currentShell,
					) || data.shells?.[0];
				const themePromise = renderer.applyShellTheme(
					activeShell,
					data.shioriMenuTheme,
					data.scope ?? dispatcher.currentScope,
				);
				if (data.captions) {
					renderer.applyCaptions(data.captions);
				}
				onDataSync?.({
					ghosts: data.ghosts || [],
					currentGhostName: ghostName ?? null,
					shells: data.shells,
					currentShellName: data.currentShell ?? null,
					dressup: data.dressup,
					dressupScope: dispatcher.currentScope,
					recentGhosts: data.recentGhosts || [],
					plugins: data.plugins,
					headlines: data.headlines,
					shellScale: data.shellScale,
					balloonScale: data.balloonScale,
				});
				if (
					themePromise &&
					typeof (themePromise as Promise<unknown>).then === "function"
				) {
					void themePromise.then(() => {
						if (
							typeof syncRev === "number" &&
							syncRev < revisionGuard.current()
						) {
							return;
						}
						onContentUpdate?.();
					});
				} else {
					onContentUpdate?.();
				}
			}
		});
		listen("sync-menu-captions", (rawEvent) => {
			const event = rawEvent as TauriSyncEvent<
				Record<string, string> | undefined
			>;
			if (event.payload) {
				renderer.applyCaptions(event.payload);
				onContentUpdate?.();
			}
		});
		listen("sync-theme", (rawEvent) => {
			const event = rawEvent as TauriSyncEvent<string | null | undefined>;
			if (dispatcher.currentScope < 0) {
				return;
			}
			renderer.applyTheme(event.payload ?? "");
			const theme =
				event.payload ||
				document.documentElement.getAttribute("data-balloon-theme") ||
				getProfileState("nanai_balloon_theme") ||
				"nam";
			onDataSync?.({ currentBalloonTheme: theme });
			if (syncGlobal._lastBalloons) {
				renderer.renderBalloonSubmenu(syncGlobal._lastBalloons, theme);
			}
			onContentUpdate?.();
		});
		listen("sync-balloons", (rawEvent) => {
			const event = rawEvent as TauriSyncEvent<BalloonMenuItem[] | null>;
			syncGlobal._lastBalloons = event.payload;
			const theme =
				document.documentElement.getAttribute("data-balloon-theme") ||
				getProfileState("nanai_balloon_theme") ||
				"nam";
			renderer.renderBalloonSubmenu(event.payload, theme);
			onDataSync?.({
				balloons: event.payload || [],
				currentBalloonTheme: theme,
			});
		});
		listen("sync-ui-theme", (rawEvent) => {
			const event = rawEvent as TauriSyncEvent<{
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
			onContentUpdate?.();
		});
	}

	globalThis.addEventListener("message", (event) => {
		if (event.data?.type === "sync-scope") {
			const scope =
				typeof event.data.scope === "number"
					? event.data.scope
					: parseInt(event.data.scope, 10);
			if (!Number.isNaN(scope)) {
				dispatcher.setScope(scope);
				if (event.data.resetSubmenu !== false) {
					onScopeSync?.();
				}
				renderer.renderDressupSubmenu(null, scope);
				onDataSync?.({ dressupScope: scope });
			}
		} else if (
			event.data?.type === "sync-ghosts" &&
			revisionGuard.accept(event.data.sync_revision)
		) {
			const ghostName =
				typeof event.data.currentGhost === "string"
					? event.data.currentGhost
					: event.data.currentGhost?.name;
			renderer.renderGhostSubmenu(
				event.data.ghosts || [],
				event.data.currentGhost,
			);
			renderer.renderCallGhostSubmenu(event.data.ghosts || []);
			const syncedShells =
				Array.isArray(event.data.shells) && event.data.shells.length > 0
					? event.data.shells
					: undefined;
			const msgScope =
				typeof event.data.scope === "number"
					? event.data.scope
					: dispatcher.currentScope;
			if (syncedShells) {
				const activeShellName = event.data.currentShell || "master";
				renderer.renderShellSubmenu(syncedShells, activeShellName, ghostName);
				const activeShell =
					syncedShells.find(
						(s: MenuShellInput) =>
							typeof s === "object" && s !== null && s.name === activeShellName,
					) || syncedShells[0];
				renderer.applyShellTheme(
					activeShell,
					event.data.shioriMenuTheme,
					msgScope,
				);
			} else if (event.data.shioriMenuTheme) {
				renderer.applyShellTheme(null, event.data.shioriMenuTheme, msgScope);
			}
			if (event.data.dressup) {
				renderer.renderDressupSubmenu(
					event.data.dressup,
					event.data.scope ?? dispatcher.currentScope,
				);
			}
			renderer.renderRecentSubmenu(event.data.recentGhosts || []);
			if (event.data.captions) {
				renderer.applyCaptions(event.data.captions);
			}
			onDataSync?.({
				ghosts: event.data.ghosts || [],
				currentGhostName: ghostName ?? null,
				shells: syncedShells,
				currentShellName:
					event.data.currentShell ?? (syncedShells ? "master" : undefined),
				dressup: event.data.dressup,
				dressupScope: event.data.scope ?? dispatcher.currentScope,
				recentGhosts: event.data.recentGhosts || [],
				plugins: event.data.plugins,
				headlines: event.data.headlines,
				shellScale: event.data.shellScale,
				balloonScale: event.data.balloonScale,
			});
		} else if (event.data?.type === "sync-shells") {
			const ghostName =
				typeof event.data.currentGhost === "string"
					? event.data.currentGhost
					: event.data.currentGhost?.name;
			const shells =
				Array.isArray(event.data.shells) && event.data.shells.length > 0
					? event.data.shells
					: ["master"];
			const currentShell = event.data.currentShell || "master";
			renderer.renderShellSubmenu(shells, currentShell, ghostName);
			const activeShell =
				shells.find(
					(s: MenuShellInput) =>
						typeof s === "object" && s !== null && s.name === currentShell,
				) || shells[0];
			if (activeShell) {
				renderer.applyShellTheme(
					activeShell,
					event.data.shioriMenuTheme,
					dispatcher.currentScope,
				);
			} else {
				renderer.applyShellTheme(
					null,
					event.data.shioriMenuTheme,
					dispatcher.currentScope,
				);
			}
			if (event.data.captions) {
				renderer.applyCaptions(event.data.captions);
			}
			onDataSync?.({
				shells,
				currentShellName: currentShell,
				currentGhostName: ghostName ?? undefined,
			});
		} else if (event.data?.type === "sync-menu-captions") {
			if (event.data.captions) {
				renderer.applyCaptions(event.data.captions);
			}
		} else if (event.data?.type === "sync-theme") {
			renderer.applyTheme(event.data.theme);
			const theme =
				event.data.theme ||
				document.documentElement.getAttribute("data-balloon-theme") ||
				getProfileState("nanai_balloon_theme") ||
				"nam";
			onDataSync?.({ currentBalloonTheme: theme });
			if (syncGlobal._lastBalloons) {
				renderer.renderBalloonSubmenu(syncGlobal._lastBalloons, theme);
			}
		} else if (event.data?.type === "sync-balloons") {
			syncGlobal._lastBalloons = event.data.balloons;
			const theme =
				document.documentElement.getAttribute("data-balloon-theme") ||
				getProfileState("nanai_balloon_theme") ||
				"nam";
			renderer.renderBalloonSubmenu(event.data.balloons, theme);
			onDataSync?.({
				balloons: event.data.balloons || [],
				currentBalloonTheme: theme,
			});
		} else if (event.data?.type === "sync-ui-theme") {
			const resolved = applyUiThemeToDocument(
				event.data.darkModeOpt,
				event.data.darkMode,
			);
			hydrateProfileSettingsLocal({
				darkModeOpt: resolved.mode,
				darkMode: resolved.isDark,
			});
			onContentUpdate?.();
		}
	});
}
