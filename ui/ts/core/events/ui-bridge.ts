/**
 * @file ui-bridge.ts
 * @brief Decouples core/ghost/surface layers from ui layer modals, context menus, and loading banners
 */

import {
	invoke,
	isNativeMultiWindow,
	isOverlayWindow,
	isTauriAvailable,
} from "../tauri-helper.js";

export interface GhostAssets {
	thumbnail?: string | null;
	ai0?: string | null;
	ai0_dark?: string | null;
	cursors?: string[];
	icons?: string[];
}

export interface BalloonContextMenuRequest {
	x: number;
	y: number;
	screenX?: number;
	screenY?: number;
	scopeId: number;
	app?: unknown;
}

type BalloonContextMenuHandler = (
	req: BalloonContextMenuRequest,
) => Promise<void> | void;

type ShowLoadingBannerHandler = (
	ghostName?: string,
	version?: string,
) => Promise<void> | void;

type HideLoadingBannerHandler = () => Promise<void> | void;

let balloonContextMenuHandler: BalloonContextMenuHandler | null = null;
let showLoadingBannerHandler: ShowLoadingBannerHandler | null = null;
let hideLoadingBannerHandler: HideLoadingBannerHandler | null = null;

export function registerBalloonContextMenuHandler(
	handler: BalloonContextMenuHandler,
): void {
	balloonContextMenuHandler = handler;
}

export function registerLoadingBannerHandlers(handlers: {
	show: ShowLoadingBannerHandler;
	hide: HideLoadingBannerHandler;
}): void {
	showLoadingBannerHandler = handlers.show;
	hideLoadingBannerHandler = handlers.hide;
}

export async function requestBalloonContextMenu(
	req: BalloonContextMenuRequest,
): Promise<void> {
	if (balloonContextMenuHandler) {
		await balloonContextMenuHandler(req);
		return;
	}
	if (isTauriAvailable()) {
		const menuX = req.screenX ?? req.x;
		const menuY = req.screenY ?? req.y;
		await invoke("show_balloon_context_menu", {
			params: {
				scope_id: req.scopeId,
				x: menuX,
				y: menuY,
			},
			scope_id: req.scopeId,
			scopeId: req.scopeId,
			x: menuX,
			y: menuY,
		}).catch(() => {});
	}
}

export async function requestShowLoadingBanner(
	ghostName?: string,
	version?: string,
): Promise<void> {
	if (showLoadingBannerHandler) {
		await showLoadingBannerHandler(ghostName, version);
		return;
	}
	if ((isOverlayWindow() || isNativeMultiWindow()) && isTauriAvailable()) {
		await invoke("show_loading_banner_window", { ghostName }).catch(() => {});
	}
}

export async function requestHideLoadingBanner(): Promise<void> {
	if (hideLoadingBannerHandler) {
		await hideLoadingBannerHandler();
		return;
	}
	if ((isOverlayWindow() || isNativeMultiWindow()) && isTauriAvailable()) {
		await invoke("hide_loading_banner_window").catch(() => {});
	}
}
