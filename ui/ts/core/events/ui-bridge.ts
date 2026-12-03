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

export interface CommandPaletteRequest {
	handleMenuAction?: (action: string, payload?: unknown) => unknown;
	ghostController?: {
		currentGhost?: { name?: string } | null;
		ghosts?: Array<{ name?: string }> | null;
	} | null;
	availableBalloons?: Array<{ name?: string; dir_name?: string }> | null;
	settings?: Record<string, unknown> | null;
	isDevMode?: boolean;
}

export interface DevPaletteRequest {
	ghostName?: string;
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
type CommandPaletteHandler = (req: CommandPaletteRequest) => void;
type DevPaletteHandler = (req: DevPaletteRequest) => void;

export type ModalDialogControllerFactory = (options: {
	app?: unknown;
	player?: unknown;
}) => unknown;

let balloonContextMenuHandler: BalloonContextMenuHandler | null = null;
let showLoadingBannerHandler: ShowLoadingBannerHandler | null = null;
let hideLoadingBannerHandler: HideLoadingBannerHandler | null = null;
let commandPaletteHandler: CommandPaletteHandler | null = null;
let devPaletteHandler: DevPaletteHandler | null = null;
let modalDialogControllerFactory: ModalDialogControllerFactory | null = null;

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

export function registerCommandPaletteHandler(
	handler: CommandPaletteHandler,
): void {
	commandPaletteHandler = handler;
}

export function registerDevPaletteHandler(handler: DevPaletteHandler): void {
	devPaletteHandler = handler;
}

export function requestCommandPalette(req: CommandPaletteRequest): void {
	commandPaletteHandler?.(req);
}

export function requestDevPalette(req: DevPaletteRequest): void {
	devPaletteHandler?.(req);
}

export function registerModalDialogControllerFactory(
	factory: ModalDialogControllerFactory,
): void {
	modalDialogControllerFactory = factory;
}

export function createModalDialogControllerInstance(options: {
	app?: unknown;
	player?: unknown;
}): unknown {
	return modalDialogControllerFactory?.(options) ?? null;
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
