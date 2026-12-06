/**
 * @file app-bridge.ts
 * @brief Decouples core/app/lifecycle.ts from ghost, surface, and ui layer constructors
 */

export interface AppGhostController {
	// biome-ignore lint/suspicious/noExplicitAny: Decoupled layer bridge interface
	currentGhost?: Record<string, any> | null;
	// biome-ignore lint/suspicious/noExplicitAny: Decoupled layer bridge interface
	ghosts?: Array<Record<string, any>>;
	currentShell?: string;
	currentSurfaces?: Map<number, string>;
	autoLoadGhost?: () => Promise<unknown>;
	selectGhost?: (name: string) => Promise<unknown>;
	selectShell?: (name: string) => Promise<unknown>;
	scanGhosts?: () => Promise<unknown>;
	stopSecondChangeTimer?: () => void;
	sendShioriEvent: (event: string, args?: unknown[]) => Promise<unknown>;
	// biome-ignore lint/suspicious/noExplicitAny: Decoupled layer bridge interface
	[key: string]: any;
}

export interface AppInteractionManager {
	balloonOffsetX?: number;
	balloonOffsetY?: number;
	resetShellPositions?: () => unknown;
	resetBalloonPositions?: () => unknown;
	// biome-ignore lint/suspicious/noExplicitAny: Decoupled layer bridge interface
	[key: string]: any;
}

export interface AppSurfaceManager {
	// biome-ignore lint/suspicious/noExplicitAny: Decoupled layer bridge interface
	[key: string]: any;
}

export interface AppSakuraPlayer {
	isPlaying?: boolean;
	processStep?: () => void;
	stop?: () => void;
	clearAllBalloons?: (app: unknown) => void;
	// biome-ignore lint/suspicious/noExplicitAny: Decoupled layer bridge interface
	[key: string]: any;
}

export interface AppModalManager {
	content: HTMLElement | null;
	overlay: HTMLElement | null;
	show: (contentId: string) => unknown;
	hide: () => unknown;
	// biome-ignore lint/suspicious/noExplicitAny: Decoupled layer bridge interface
	[key: string]: any;
}

export interface AppFactories {
	createGhostController: (app: unknown) => AppGhostController;
	createSakuraPlayer: (app?: unknown) => AppSakuraPlayer;
	createSakuraCommandHandler?: (player: unknown) => unknown;
	createInteractionManager: (app: unknown) => AppInteractionManager;
	createSurfaceManager: () => AppSurfaceManager;
	createModalManager: (app: unknown) => AppModalManager;
	createModalDialogController?: (app: unknown, player: unknown) => unknown;
}

let registeredFactories: AppFactories | null = null;

export function registerAppFactories(factories: AppFactories): void {
	registeredFactories = factories;
}

export function getAppFactories(): AppFactories | null {
	return registeredFactories;
}
