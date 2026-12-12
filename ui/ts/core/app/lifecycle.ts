import { BalloonThemeManager } from "../actions/balloon-theme.js";
import { DictationManager } from "../actions/dictation.js";
import { actionMethods } from "../app-actions.js";
import { flushProfileToBackendNow, settingsMethods } from "../app-settings.js";
import { AppConfig, loadAppConfig } from "../config.js";
import {
	type AppGhostController,
	type AppInteractionManager,
	type AppModalManager,
	type AppSakuraPlayer,
	type AppSurfaceManager,
	getAppFactories,
} from "../events/app-bridge.js";
import { InternalWindowManager } from "../internal-window-manager.js";
import {
	invoke,
	isOverlayWindow,
	isTauriAvailable,
	listen,
} from "../tauri-helper.js";
import { wasmBridge } from "../wasm-bridge.js";
import { eventMethods } from "./app-events.js";
import { updateMethods } from "./app-update.js";
import {
	type CalendarSkinScanItem,
	initUIEnvironment,
	scanBalloons,
	scanPlugins,
} from "./environment.js";
import type { AppSettings } from "./types.js";
import { checkAppUpdate } from "./updater.js";

export class NanaiAndroidMascotApp {
	declare loadSettings: () => Promise<void> | void;
	declare setupEventListeners: () => Promise<void>;
	declare setupGhostInteractions: (
		targetEl?: HTMLElement | null,
		targetScopeId?: number,
	) => void;
	declare setupUiButtons: () => void;
	declare setupGlobalListeners: () => void;
	declare setupExternalMenuListeners: () => Promise<void>;
	declare applySettings: () => void;
	declare applyBalloonTheme: () => void;
	declare wait: (ms: number) => Promise<void>;
	declare sendUpdateResultSummary: (
		ghostName: string,
		success: boolean,
		detail: number | string,
		failedFile: string | null,
		checkOnly?: boolean,
	) => Promise<void>;
	declare startSecondTimer: () => void;
	declare stopSecondTimer: () => void;
	declare hideMenu: () => void;
	declare showBalloon: (message: string, scopeId?: number) => void;
	declare hideBalloon: (scopeId?: number, type?: string) => void;
	declare toggleMenu: (
		screenX?: number | null,
		screenY?: number | null,
		scope?: number,
	) => void;
	declare toggleHtmlMenu: (scope?: number) => void;
	declare hideQuickActionsPanel: () => void;
	declare toggleQuickActionsPanel: () => void;
	declare setBalloonTheme: (theme: string) => Promise<void>;
	declare recordRecentGhost: (ghostName: string) => void;
	declare onGhostClick: (
		x?: number,
		y?: number,
		rect?: unknown,
		scopeId?: number,
		clickType?: "single" | "double",
		device?: string,
		button?: number,
	) => unknown;
	declare onGhostStroke: (
		x?: number,
		y?: number,
		rect?: unknown,
		scopeId?: number,
		device?: string,
		silent?: boolean,
	) => unknown;
	declare onGhostMouseDown: (
		x?: number,
		y?: number,
		rect?: unknown,
		button?: number,
		device?: string,
		scopeId?: number,
	) => unknown;
	declare onGhostMouseUp: (
		x?: number,
		y?: number,
		rect?: unknown,
		button?: number,
		device?: string,
		scopeId?: number,
	) => unknown;
	declare onGhostWheel: (
		x?: number,
		y?: number,
		rect?: unknown,
		delta?: number,
		scopeId?: number,
		device?: string,
	) => unknown;
	declare onGhostDragStart: (
		x?: number,
		y?: number,
		rect?: unknown,
		scopeId?: number,
		button?: number,
		device?: string,
	) => unknown;
	declare onGhostDragEnd: (
		x?: number,
		y?: number,
		rect?: unknown,
		scopeId?: number,
		button?: number,
		device?: string,
	) => unknown;
	declare onGhostHover: (
		x?: number,
		y?: number,
		rect?: unknown,
		scopeId?: number,
		device?: string,
	) => unknown;
	declare handleMenuAction: (action: string, payload?: unknown) => unknown;
	declare playSakuraScript: (script: string) => Promise<void> | void;
	declare syncMenuGhosts: (
		reqScope?: unknown,
		options?: { resetSubmenu?: boolean },
	) => void;
	declare switchToNextGhost: () => void;
	declare startNetworkUpdate: (
		targetGhostName?: string | null,
		options?: { checkOnly?: boolean },
	) => Promise<unknown>;

	isInitialized: boolean;
	currentBalloonTheme: string;
	settings: AppSettings;
	ghostId: string;
	initialGhostName: string | null;
	ghostController: AppGhostController;
	dictationManager: DictationManager;
	interactionManager: AppInteractionManager;
	surfaceManager: AppSurfaceManager;
	sakuraPlayer: AppSakuraPlayer;
	sakuraCommandHandler: unknown;
	modalManager: AppModalManager | null;
	modalDialogController: unknown;
	elements: Record<string, HTMLElement | null>;
	availableBalloons?: unknown[];
	availablePlugins?: unknown[];
	calendarSkins?: string[];
	calendarSkinPaths?: string[];
	calendarSkinInfoMap?: Record<string, CalendarSkinScanItem>;
	calendarPlugins?: string[];
	calendarPluginPaths?: string[];
	balloonUserScale?: number;
	balloonDpiScale?: number;
	balloonDontMove?: boolean;
	balloonSyncScale?: boolean;
	balloonAlignment?: string;
	balloonThemeManager: BalloonThemeManager;
	internalWindowManager: InternalWindowManager;
	_isExiting?: boolean;
	_forceExitFn?: (() => Promise<void>) | null;
	_isBooted?: boolean;

	constructor() {
		this.isInitialized = false;
		this.currentBalloonTheme = "default";
		this.settings = {
			autoLoadGhost: true,
			enableNotifications: true,
			darkMode: false,
			alwaysOnTop: true,
			ghostSize: "medium",
			debugLevel: "info",
			autoSwitchBalloonWithGhost: true,
		};

		const search = globalThis.location?.search || "";
		const urlParams = new URLSearchParams(search);
		this.ghostId = urlParams.get("ghost_id") || "main";
		this.initialGhostName =
			urlParams.get("ghost_name") ||
			(urlParams.get("ghost_id") ? AppConfig.paths.fallbackGhostName : null);

		const factories = getAppFactories();
		this.balloonThemeManager = new BalloonThemeManager(
			this as unknown as ConstructorParameters<typeof BalloonThemeManager>[0],
		);
		this.ghostController = factories
			? factories.createGhostController(this)
			: { sendShioriEvent: async () => ({}) };
		this.dictationManager = new DictationManager(this);
		this.interactionManager = factories
			? factories.createInteractionManager(this)
			: {};
		this.surfaceManager = factories ? factories.createSurfaceManager() : {};
		this.sakuraPlayer = factories ? factories.createSakuraPlayer(this) : {};
		this.sakuraCommandHandler =
			factories?.createSakuraCommandHandler?.(this.sakuraPlayer) ?? null;
		this.internalWindowManager = new InternalWindowManager();
		this.modalManager = null;
		this.modalDialogController =
			factories?.createModalDialogController?.(this, this.sakuraPlayer) ?? null;
		this.elements = {};

		if (typeof document !== "undefined") {
			if (document.readyState === "loading") {
				document.addEventListener("DOMContentLoaded", () => {
					void this.boot();
				});
			} else {
				void this.boot();
			}
		}
	}

	async callGhost(ghostName: string) {
		if (isTauriAvailable()) {
			try {
				await invoke("spawn_ghost", { ghostName });
			} catch (e) {
				console.error("Failed to spawn ghost:", e);
			}
		}
	}

	async init() {
		return this.boot();
	}

	async boot() {
		if (this._isBooted) return;
		this._isBooted = true;
		this.isInitialized = true;

		console.log(
			"🚀 [App boot started] Nanai Android Mascot 初期化開始 (DOMContentLoaded/init)",
		);

		void wasmBridge.init();

		try {
			await loadAppConfig();
		} catch (_e) {}

		initUIEnvironment(this);

		const factories = getAppFactories();
		this.modalManager = factories ? factories.createModalManager(this) : null;
		try {
			await this.loadSettings?.();
		} catch (_e) {}

		if (typeof this.setupEventListeners === "function") {
			try {
				await this.setupEventListeners();
			} catch (e) {
				console.error("Failed to setup event listeners:", e);
			}
		}

		try {
			this.applySettings?.();
		} catch (_e) {}

		try {
			await Promise.all([this.scanBalloons?.(), this.scanPlugins?.()]);
		} catch (_e) {}

		if (this.settings?.autoLoadGhost && this.ghostController) {
			try {
				await this.ghostController.autoLoadGhost?.();
			} catch (e) {
				console.error("Failed autoLoadGhost, fallback:", e);
				await this.ghostController.selectGhost?.(
					AppConfig.paths.fallbackGhostName,
				);
			}
		} else if (this.ghostController) {
			await this.ghostController.selectGhost?.(
				AppConfig.paths.fallbackGhostName,
			);
		}

		try {
			this.startSecondTimer?.();
		} catch (_e) {}

		if (isTauriAvailable()) {
			void listen("overlay-sync-ghost", async () => {
				try {
					await this.loadSettings?.();
					this.applySettings?.();
					if (isOverlayWindow() && this.elements?.ghostDisplay) {
						const fitW = Math.round(
							Number.parseFloat(this.elements.ghostDisplay.style.width) || 180,
						);
						const fitH = Math.round(
							Number.parseFloat(this.elements.ghostDisplay.style.height) || 320,
						);
						if (fitW > 0 && fitH > 0) {
							void invoke("resize_overlay_window", {
								width: fitW,
								height: fitH,
							}).catch(() => {});
						}
					}
					const active = await invoke<{ name?: string } | null>(
						"get_current_ghost",
					).catch(() => null);
					const activeName = active?.name;
					if (
						activeName &&
						this.ghostController?.currentGhost?.name !== activeName
					) {
						await this.ghostController?.selectGhost?.(activeName);
					}
				} catch (_e) {}
			});
		}

		if (
			isTauriAvailable() &&
			(this.settings as Record<string, unknown> | undefined)
				?.autoUpdateCheck !== false
		) {
			setTimeout(() => {
				void checkAppUpdate({
					silent: true,
					modalManager: this.modalManager,
				});
			}, 3000);
		}

		console.log("✅ Nanai Android Mascot 初期化完了");
	}

	async scanBalloons() {
		return scanBalloons(this);
	}

	async scanPlugins() {
		return scanPlugins(this);
	}

	async checkAppUpdate(silent = false) {
		return checkAppUpdate({
			silent,
			modalManager: this.modalManager,
		});
	}

	initUIEnvironment() {
		initUIEnvironment(this);
	}

	async closeApp(
		reason: "user" | "system" | "menu" = "user",
		timeoutMs = 10000,
		options?: { closeAll?: boolean },
	) {
		if (this._isExiting) {
			if (this._forceExitFn) {
				await this._forceExitFn();
			}
			return;
		}
		this._isExiting = true;
		this.ghostController?.stopSecondChangeTimer?.();

		const clampedTimeoutMs = Math.min(30000, Math.max(5000, timeoutMs));
		let exited = false;
		let forceExitTimer: ReturnType<typeof setTimeout> | null = null;

		const extractCloseScript = (res: unknown): string => {
			if (typeof res === "string") return res;
			if (!res || typeof res !== "object") return "";
			const obj = res as {
				value?: unknown;
				headers?: { value?: unknown };
			};
			if (typeof obj.value === "string" && obj.value.length > 0) {
				return obj.value;
			}
			if (
				typeof obj.headers?.value === "string" &&
				obj.headers.value.length > 0
			) {
				return obj.headers.value;
			}
			return "";
		};

		const exit = async () => {
			if (exited) return;
			exited = true;
			if (forceExitTimer !== null) {
				clearTimeout(forceExitTimer);
				forceExitTimer = null;
			}
			this._forceExitFn = null;
			this.ghostController?.stopSecondChangeTimer?.();
			(this.sakuraPlayer as { stop?: () => void } | null | undefined)?.stop?.();
			try {
				await (
					this.ghostController as
						| { sendDestroy?: () => Promise<unknown> }
						| undefined
				)?.sendDestroy?.();
			} catch (_e) {}
			await flushProfileToBackendNow(this);
			if (isTauriAvailable()) {
				try {
					await invoke("hide_menu_window");
				} catch (_e) {}
				try {
					await invoke("hide_inputbox_window");
				} catch (_e) {}
				try {
					await invoke("unload_current_ghost");
				} catch (_e) {}
				try {
					await invoke("close_ghost", { ghostId: this.ghostId });
					return;
				} catch (_e) {
					try {
						await invoke("exit_app");
						return;
					} catch (_err) {}
				}
			}
			globalThis.window?.close();
		};

		this._forceExitFn = exit;
		forceExitTimer = setTimeout(() => {
			void exit();
		}, clampedTimeoutMs);

		const sendCloseEvent = async (eventId: "OnClose" | "OnCloseAll") => {
			if (exited) return undefined;
			return await Promise.race([
				this.ghostController?.sendShioriEvent?.(eventId, [reason]),
				new Promise<undefined>((resolve) =>
					setTimeout(() => resolve(undefined), clampedTimeoutMs),
				),
			]);
		};

		try {
			this.hideMenu?.();
			this.modalManager?.hide?.();
			let closeScript = "";
			if (options?.closeAll) {
				try {
					closeScript = extractCloseScript(await sendCloseEvent("OnCloseAll"));
				} catch (_e) {}
			}
			if (!exited && !closeScript) {
				try {
					closeScript = extractCloseScript(await sendCloseEvent("OnClose"));
				} catch (_e) {}
			}

			if (
				!exited &&
				closeScript.trim().length > 0 &&
				typeof this.playSakuraScript === "function"
			) {
				try {
					await Promise.race([
						Promise.resolve(this.playSakuraScript(closeScript)),
						new Promise<void>((resolve) =>
							setTimeout(resolve, clampedTimeoutMs),
						),
					]);
				} catch (_e) {}
			}

			while (!exited && this.sakuraPlayer?.isPlaying) {
				await new Promise((resolve) => setTimeout(resolve, 50));
			}
			await exit();
		} catch (_err) {
			await exit();
		}
	}
}

Object.assign(
	NanaiAndroidMascotApp.prototype,
	actionMethods,
	eventMethods,
	settingsMethods,
	updateMethods,
);
