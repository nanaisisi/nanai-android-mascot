import {
	getProfileSetting,
	removeProfileState,
	resolveDarkModeState,
	setProfileSetting,
} from "../app-settings.js";
import { AppConfig } from "../config.js";
import {
	type CollisionOverlayController,
	requestRenderAllCollisionOverlays,
} from "../events/surface-bridge.js";
import {
	requestCommandPalette,
	requestDevPalette,
} from "../events/ui-bridge.js";
import { invoke, isTauriAvailable } from "../tauri-helper.js";
import { confirmBalloonSwitch } from "./balloon-recommend-guard.js";
import { handleSystemMenuAction } from "./menu-action-system.js";

/** SHIORIイベントへ単純転送するアクション */
const SHIORI_ACTIONS: Record<string, [string, string[]?]> = {
	recommend: ["OnChoiceSelect", ["recommendlink"]],
	portal: ["OnChoiceSelect", ["portal"]],
	update: ["OnUpdate"],
	headline: ["OnHeadline"],
};

export interface MenuActionContext {
	ghostController?: {
		currentGhost?: { name?: string; isTemporary?: boolean };
		sendShioriEvent?: (event: string, args?: unknown[]) => Promise<unknown>;
		sendShioriNotify?: (
			event: string,
			references?: unknown[],
		) => Promise<unknown>;
		selectGhost?: (name: string) => Promise<unknown>;
		selectShell?: (name: string) => Promise<unknown>;
		scanGhosts?: () => Promise<unknown>;
	};
	onGhostClick?: (
		arg0?: unknown,
		arg1?: unknown,
		arg2?: unknown,
		scopeId?: number,
		clickType?: "single" | "double",
		device?: string,
		button?: number,
	) => unknown;
	startNetworkUpdate?: (
		target?: string | null,
		options?: { checkOnly?: boolean },
	) => unknown;
	showGhostInformation?: () => unknown;
	handleMenuAction?: (action: string, payload?: unknown) => unknown;
	showBalloon?: (message: string) => unknown;
	hideBalloon?: (scopeId?: number, reason?: string) => unknown;
	elements?: {
		ghostDisplay?: HTMLElement | null;
		[key: string]: HTMLElement | null | undefined;
	};
	interactionManager?: {
		balloonOffsetX?: number;
		balloonOffsetY?: number;
		resetShellPositions?: () => unknown;
		resetBalloonPositions?: () => unknown;
		[key: string]: unknown;
	};
	sakuraPlayer?: {
		isPlaying?: boolean;
		processStep?: () => void;
		stop?: () => void;
		[key: string]: unknown;
	};
	balloonThemeManager?: {
		toggleBalloonSide?: (scopeId: number) => void;
		[key: string]: unknown;
	};
	toggleBalloonSide?: (scopeId: number) => void;
	app?: {
		settings?: Record<string, unknown>;
		saveSettings?: () => unknown;
		applySettings?: () => unknown;
		sakuraPlayer?: unknown;
		balloonThemeManager?: unknown;
		renderCollisionOverlay?: () => void;
		[key: string]: unknown;
	};
	checkEmail?: () => unknown;
	syncMenuGhosts?: () => unknown;
	syncMenuState?: () => unknown;
	uninstallCurrentGhost?: () => unknown;
	installGhostFromMenu?: () => unknown;
	cycleBalloonTheme?: () => unknown;
	setBalloonTheme?: (theme: string) => unknown;
	availableBalloons?: Array<{
		name?: string;
		dir_name?: string;
		[key: string]: unknown;
	}>;
	applyShellScaleAction?: (action: string) => unknown;
	applyBalloonScaleAction?: (action: string) => unknown;
	closeApp?: (
		reason?: "user" | "system" | "menu",
		timeoutMs?: number,
		options?: { closeAll?: boolean },
	) => unknown;
	minimizeApp?: () => unknown;
	callGhost?: (name: string) => unknown;
	handleDressupToggle?: (payload: unknown) => unknown;
	checkAppUpdate?: (silent?: boolean) => unknown;
	modalManager?: {
		show: (contentId: string) => unknown;
		hide: () => unknown;
	};
	[key: string]: unknown;
}

interface NamedPayload {
	name?: string;
	ghostName?: string;
	shellName?: string;
	scope?: number;
	clientX?: number;
	clientY?: number;
	rect?: unknown;
	clickType?: "single" | "double";
	device?: string;
	button?: number;
	[key: string]: unknown;
}

export async function handleMenuActionImpl(
	context: MenuActionContext,
	action: string,
	payload: unknown = null,
) {
	if (!action) return;
	const gc = context.ghostController;

	if (action === "talk") {
		const p =
			payload && typeof payload === "object"
				? (payload as NamedPayload)
				: undefined;
		const scopeId = p?.scope ?? 0;
		const button = typeof p?.button === "number" ? p.button : 0;
		const pendingMap = (
			context as unknown as {
				_pendingMouseUpByKey?: Map<
					string,
					{ time: number; promise: Promise<boolean> }
				>;
			}
		)._pendingMouseUpByKey;
		const key = `std:${scopeId}:${button}`;
		const entry = pendingMap?.get(key);
		if (entry) {
			pendingMap?.delete(key);
			if (Date.now() - entry.time <= 1000 && (await entry.promise)) {
				return;
			}
		}
		return context.onGhostClick?.(
			p?.clientX,
			p?.clientY,
			p?.rect,
			scopeId,
			p?.clickType,
			p?.device,
			p?.button,
		);
	}

	// バルーン専用ネイティブコンテキストメニューアクション
	if (action === "balloon-none") {
		return;
	}
	if (action === "balloon-leftclick") {
		const scopeId =
			payload && typeof payload === "object" && "scope" in payload
				? ((payload as NamedPayload).scope ?? 0)
				: 0;
		const sp = (context.sakuraPlayer ||
			(context.app as { sakuraPlayer?: unknown })?.sakuraPlayer) as
			| { isPlaying?: boolean; processStep: () => void }
			| undefined;
		if (sp?.isPlaying) {
			sp.processStep();
		} else {
			context.onGhostClick?.(undefined, undefined, undefined, scopeId);
		}
		return;
	}
	if (action === "balloon-break" || action === "break") {
		const scopeId =
			payload && typeof payload === "object" && "scope" in payload
				? ((payload as NamedPayload).scope ?? 0)
				: 0;
		const sp = (context.sakuraPlayer ||
			(context.app as { sakuraPlayer?: unknown })?.sakuraPlayer) as
			| { stop: () => void }
			| undefined;
		if (sp?.stop) {
			sp.stop();
		}
		return context.hideBalloon?.(scopeId, "break");
	}
	if (action === "balloon-flip" || action === "balloon-side-switch") {
		const scopeId =
			payload && typeof payload === "object" && "scope" in payload
				? ((payload as NamedPayload).scope ?? 0)
				: 0;
		const btm = (context.balloonThemeManager ||
			(context.app as { balloonThemeManager?: unknown })
				?.balloonThemeManager) as
			| { toggleBalloonSide?: (scopeId: number) => void }
			| undefined;
		if (btm?.toggleBalloonSide) {
			btm.toggleBalloonSide(scopeId);
		} else if (typeof context.toggleBalloonSide === "function") {
			(context.toggleBalloonSide as (scopeId: number) => void)(scopeId);
		}
		return;
	}
	if (action === "balloon-reset-pos") {
		return handleMenuActionImpl(context, "reset-balloon-position", payload);
	}
	if (action === "balloon-move-ghost") {
		const scopeId =
			payload && typeof payload === "object" && "scope" in payload
				? ((payload as NamedPayload).scope ?? 0)
				: 0;
		if (isTauriAvailable()) {
			void invoke("show_subchar_window", {
				scopeId,
				scope_id: scopeId,
			}).catch(() => {});
		}
		return context.onGhostClick?.(undefined, undefined, undefined, scopeId);
	}

	if (action === "hide-character" || action === "close-character") {
		const scopeId =
			payload && typeof payload === "object" && "scope" in payload
				? ((payload as NamedPayload).scope ?? 1)
				: 1;
		if (isTauriAvailable()) {
			void invoke("hide_subchar_window", {
				scopeId,
				scope_id: scopeId,
			}).catch(() => {});
		}
		return;
	}

	if (action === "update") {
		return context.startNetworkUpdate?.();
	}

	if (action === "updatecheck") {
		return context.startNetworkUpdate?.(null, { checkOnly: true });
	}

	if (action === "ghost-info") {
		return context.showGhostInformation?.();
	}

	// 設定サブメニュー本物仕様アクション
	if (action === "settings-main" || action === "settings-dialog") {
		context.modalManager?.show?.("settings-modal-content");
		return;
	}
	if (action === "settings-ghost") {
		context.modalManager?.show?.("settings-modal-content");
		return;
	}
	if (action === "check-app-update") {
		context.checkAppUpdate?.(false);
		return;
	}
	if (action === "window-mode-all" || action === "window-mode-per-ghost") {
		if (context.app?.settings) {
			(context.app.settings as Record<string, unknown>).windowModePerGhost =
				action === "window-mode-per-ghost";
		}
		return;
	}
	if (action === "toggle-proxy") {
		if (context.app?.settings) {
			const s = context.app.settings as Record<string, unknown>;
			s.enableProxy = !s.enableProxy;
		}
		return;
	}
	if (action === "charset-settings") {
		context.modalManager?.show?.("settings-modal-content");
		return;
	}
	if (action === "talk-interval-ghost-choice") {
		if (context.app?.settings) {
			const s = context.app.settings as Record<string, unknown>;
			s.talkIntervalGhostChoice = !s.talkIntervalGhostChoice;
		}
		return;
	}
	if (action === "legacy-spec-support") {
		if (context.app?.settings) {
			const s = context.app.settings as Record<string, unknown>;
			s.legacySpecSupport = !s.legacySpecSupport;
		}
		return;
	}
	if (
		action === "theme-mode-auto" ||
		action === "theme-mode-light" ||
		action === "theme-mode-dark"
	) {
		const darkModeOpt =
			action === "theme-mode-light"
				? "light"
				: action === "theme-mode-dark"
					? "dark"
					: "auto";
		const { isDark } = resolveDarkModeState(darkModeOpt);
		if (context.app?.settings) {
			const s = context.app.settings as Record<string, unknown>;
			s.darkModeOpt = darkModeOpt;
			s.darkMode = isDark;
		} else {
			setProfileSetting("darkModeOpt", darkModeOpt);
			setProfileSetting("darkMode", isDark);
		}
		context.app?.applySettings?.();
		context.app?.saveSettings?.();
		return;
	}
	if (action === "script-log" || action === "show-script-log") {
		context.modalManager?.show?.("script-log-modal-content");
		return;
	}
	if (action === "command-palette" || action === "show-command-palette") {
		const targetApp = (context.app || context) as Record<string, unknown>;
		requestCommandPalette({
			handleMenuAction: context.handleMenuAction,
			ghostController: context.ghostController as
				| {
						currentGhost?: { name?: string } | null;
						ghosts?: Array<{ name?: string }> | null;
				  }
				| undefined,
			availableBalloons: context.availableBalloons,
			settings: targetApp?.settings as Record<string, unknown> | undefined,
		});
		return;
	}
	if (
		action === "dev-palette" ||
		action === "show-dev-palette" ||
		action === "open-dev"
	) {
		const ghostName = context.ghostController?.currentGhost?.name || "Emily";
		requestDevPalette({ ghostName, app: context.app || context });
		return;
	}

	// 本物仕様開発パレットアクション
	if (action === "toggle-collision-area" || action === "show-collision-area") {
		const targetApp = (context.app || context) as Record<string, unknown>;
		if (targetApp) {
			if (!targetApp.settings || typeof targetApp.settings !== "object") {
				targetApp.settings = {};
			}
			const s = targetApp.settings as Record<string, unknown>;
			const payloadObj =
				payload && typeof payload === "object"
					? (payload as { enabled?: unknown })
					: null;
			const nextState =
				typeof payloadObj?.enabled === "boolean"
					? payloadObj.enabled
					: !(s.showCollisionArea ?? targetApp.showCollisionArea);
			s.showCollisionArea = nextState;
			targetApp.showCollisionArea = nextState;

			const colInput =
				typeof document !== "undefined" &&
				typeof document.getElementById === "function"
					? (document.getElementById(
							"dev-check-collision",
						) as HTMLInputElement | null)
					: null;
			if (colInput) {
				colInput.checked = nextState;
			}

			const gc = targetApp.ghostController as
				| CollisionOverlayController
				| undefined;
			requestRenderAllCollisionOverlays(
				gc ?? {
					app: targetApp as unknown as CollisionOverlayController["app"],
				},
			);
			if (
				typeof (targetApp as { renderCollisionOverlay?: unknown })
					.renderCollisionOverlay === "function"
			) {
				(
					targetApp as { renderCollisionOverlay: () => void }
				).renderCollisionOverlay();
			}
		}
		return;
	}
	if (action === "open-script-input" || action === "script-input") {
		context.modalManager?.show?.("script-input-modal-content");
		return;
	}
	if (action === "open-surface-test" || action === "surface-test") {
		context.modalManager?.show?.("surface-test-modal-content");
		return;
	}
	if (action === "show-error-log" || action === "error-log") {
		context.modalManager?.show?.("script-log-modal-content");
		return;
	}
	if (action === "seriko-inspector") {
		context.modalManager?.show?.("plugins-modal-content");
		return;
	}
	if (action === "open-exec") {
		return handleMenuActionImpl(context, "open-folder", payload);
	}

	if (action === "headlines" || action === "headline") {
		gc?.sendShioriEvent?.("OnHeadline");
		return;
	}
	if (action === "headline-sense") {
		const item =
			payload && typeof payload === "object"
				? (payload as { name?: string; title?: string; url?: string })
				: null;
		const siteName =
			typeof payload === "string" ? payload : item?.title || item?.name || "";
		const siteUrl = item?.url || "";
		if (siteName) {
			void gc?.sendShioriNotify?.("OnHeadlinesenseBegin", [siteName, siteUrl]);
		}
		gc?.sendShioriEvent?.("OnHeadline", siteName ? [siteName, siteUrl] : []);
		return;
	}
	if (action === "toggle-auto-headline") {
		const next = !getProfileSetting("autoHeadlineEnabled");
		setProfileSetting("autoHeadlineEnabled", next);
		context.syncMenuState?.();
		return;
	}

	if (handleSystemMenuAction(context, action)) {
		return;
	}

	if (action === "open-folder") {
		return context.handleMenuAction?.("open-ghost-folder");
	}

	if (action === "reload-ghost") {
		const currentName =
			gc?.currentGhost?.name || AppConfig.paths.fallbackGhostName;
		return gc?.selectGhost?.(currentName);
	}
	if (action === "reset-shell-position" || action === "resetwindowpos") {
		const resetShellEl = (el: HTMLElement | null | undefined) => {
			if (!el) return;
			if (el.style) {
				el.style.left = "";
				el.style.top = "";
				el.style.right = "";
				el.style.bottom = "";
				el.style.transform = "";
				el.style.margin = "";
			}
			el.classList?.remove?.("is-docked-left", "is-docked-right");
		};
		context.interactionManager?.resetShellPositions?.();
		resetShellEl(context.elements?.ghostDisplay);
		if (typeof document !== "undefined") {
			const targets = document.querySelectorAll(
				".ghost-display, .character-slot, .ghost-character, .character-placeholder",
			);
			targets.forEach((el) => {
				resetShellEl(el as HTMLElement);
			});
		}
		if (isTauriAvailable()) {
			void invoke("set_character_scale", { scale: 1.0 }).catch(() => {});
			void invoke("reset_character_positions").catch(() => {});
		}
		return;
	}
	if (action === "reset-balloon-position" || action === "resetballoonpos") {
		if (context.interactionManager) {
			if (
				typeof context.interactionManager.resetBalloonPositions === "function"
			) {
				context.interactionManager.resetBalloonPositions();
			} else {
				context.interactionManager.balloonOffsetX = 0;
				context.interactionManager.balloonOffsetY = 0;
			}
		}
		removeProfileState("nanai_balloon_offset");
		if (typeof document !== "undefined") {
			const balloons = document.querySelectorAll(".balloon-display");
			balloons.forEach((el) => {
				const bEl = el as HTMLElement;
				if (bEl?.style) {
					bEl.style.left = "";
					bEl.style.top = "";
					bEl.style.right = "";
					bEl.style.bottom = "";
					bEl.style.transform = "";
				}
			});
		}
		if (isTauriAvailable()) {
			void invoke("reset_balloon_positions").catch(() => {});
			void invoke("set_balloon_offset", { scopeId: 0, x: 0, y: 0 }).catch(
				() => {},
			);
			void invoke("set_balloon_offset", { scopeId: 1, x: 0, y: 0 }).catch(
				() => {},
			);
		}
		return;
	}
	if (action === "close-balloon") {
		return context.hideBalloon?.();
	}
	if (action === "keep-temporary-ghost") {
		if (gc?.currentGhost?.isTemporary) {
			gc.currentGhost.isTemporary = false;
			gc.sendShioriEvent?.("OnBoot");
		}
		return;
	}

	if (action === "biff" || action === "mail" || action === "biff-all") {
		return context.checkEmail?.();
	}
	if (action === "toggle-auto-biff") {
		if (context.app?.settings) {
			const s = context.app.settings as Record<string, unknown>;
			s.autoBiffEnabled = !s.autoBiffEnabled;
			context.app.saveSettings?.();
			context.app.applySettings?.();
			context.showBalloon?.(
				s.autoBiffEnabled
					? "📬 自動メールチェックを有効にしました"
					: "📭 自動メールチェックを無効にしました",
			);
			setTimeout(() => context.hideBalloon?.(), 2000);
		}
		return;
	}
	if (action === "settings-mail") {
		context.modalManager?.show?.("settings-modal-content");
		return;
	}
	if (action === "set-ui-language") {
		const lang =
			payload === "ja" || payload === "en" || payload === "auto"
				? payload
				: "auto";
		if (context.app?.settings) {
			(context.app.settings as Record<string, unknown>).uiLanguage = lang;
			context.app.saveSettings?.();
			context.app.applySettings?.();
		}
		const label =
			lang === "ja" ? "日本語" : lang === "en" ? "English" : "OS自動 (Auto)";
		context.showBalloon?.(`🌐 表示言語: ${label}`);
		setTimeout(() => context.hideBalloon?.(), 2000);
		return;
	}

	if (SHIORI_ACTIONS[action]) {
		const [eventName, eventArgs] = SHIORI_ACTIONS[action];
		gc?.sendShioriEvent?.(eventName, eventArgs);
		return;
	}

	if (action === "scan") {
		return gc?.scanGhosts?.()?.then(() => {
			context.syncMenuGhosts?.();
		});
	}
	if (
		action === "uninstall-ghost" ||
		action === "uninstall" ||
		action === "uninstallghost" ||
		action === "delete-ghost"
	) {
		return context.uninstallCurrentGhost?.();
	}
	if (
		action === "install" ||
		action === "install-ghost" ||
		action === "installghost" ||
		action === "add-ghost"
	) {
		return context.installGhostFromMenu?.();
	}
	if (action === "balloon" || action === "balloon-cycle")
		return context.cycleBalloonTheme?.();
	if (action.startsWith("balloon-theme-")) {
		const theme = action.replace("balloon-theme-", "");
		return confirmBalloonSwitch(
			context.ghostController?.currentGhost?.name,
			theme,
		).then((ok) => {
			if (ok) context.setBalloonTheme?.(theme);
		});
	}
	if (action.startsWith("scale-"))
		return context.applyShellScaleAction?.(action);
	if (action.startsWith("balloon-scale-"))
		return context.applyBalloonScaleAction?.(action);
	if (action === "shell-scale-other" || action === "balloon-scale-other") {
		const typeLabel = action.startsWith("balloon-")
			? "バルーン倍率"
			: "シェル倍率";
		context.modalManager?.show("scale-other-modal-content");
		setTimeout(() => {
			const titleEl = document.getElementById("scale-other-title");
			if (titleEl) titleEl.textContent = typeLabel;
			const labelEl = document.getElementById("scale-other-label");
			if (labelEl) labelEl.textContent = `${typeLabel}:`;
			const okBtn = document.getElementById("scale-other-ok-btn");
			const cancelBtn = document.getElementById("scale-other-cancel-btn");
			const xInput = document.getElementById(
				"scale-x-input",
			) as HTMLInputElement;
			const yInput = document.getElementById(
				"scale-y-input",
			) as HTMLInputElement;
			const xyLock = document.getElementById(
				"scale-xy-lock",
			) as HTMLInputElement;

			okBtn?.addEventListener(
				"click",
				() => {
					const val = xInput?.value || "100";
					if (action.startsWith("balloon-")) {
						context.applyBalloonScaleAction?.(`balloon-scale-${val}`);
					} else {
						context.applyShellScaleAction?.(`scale-${val}`);
					}
					context.modalManager?.hide();
				},
				{ once: true },
			);

			cancelBtn?.addEventListener(
				"click",
				() => {
					context.modalManager?.hide();
				},
				{ once: true },
			);

			if (xInput && yInput && xyLock) {
				xInput.addEventListener("input", () => {
					if (xyLock.checked) {
						yInput.value = xInput.value;
					}
				});
				yInput.addEventListener("input", () => {
					if (xyLock.checked) {
						xInput.value = yInput.value;
					}
				});
			}
		}, 50);
		return;
	}
	if (action === "close" || action === "exit") {
		const rawReason =
			payload && typeof payload === "object"
				? (payload as { reason?: unknown }).reason
				: undefined;
		const reason =
			rawReason === "system" || rawReason === "menu" || rawReason === "user"
				? rawReason
				: "user";
		return context.closeApp?.(reason);
	}
	if (action === "close-all" || action === "exit-all") {
		const rawReason =
			payload && typeof payload === "object"
				? (payload as { reason?: unknown }).reason
				: undefined;
		const reason =
			rawReason === "system" || rawReason === "menu" || rawReason === "user"
				? rawReason
				: "user";
		return context.closeApp?.(reason, undefined, { closeAll: true });
	}
	if (action === "close-menu") return;
	if (action === "minimize") return context.minimizeApp?.();
	if ((action === "switch-to-ghost" || action === "switch-ghost") && payload) {
		const ghostName =
			typeof payload === "string"
				? payload
				: (payload as NamedPayload).name || (payload as NamedPayload).ghostName;
		if (ghostName) return gc?.selectGhost?.(ghostName);
	}
	if (action === "call-ghost" && payload) {
		const ghostName =
			typeof payload === "string"
				? payload
				: (payload as NamedPayload).name || (payload as NamedPayload).ghostName;
		if (ghostName) return context.callGhost?.(ghostName);
	}
	if (action === "recent-ghost" && payload) {
		const ghostName =
			typeof payload === "string"
				? payload
				: (payload as NamedPayload).name || (payload as NamedPayload).ghostName;
		if (ghostName) return gc?.selectGhost?.(ghostName);
	}
	if ((action === "switch-to-shell" || action === "switch-shell") && payload) {
		const shellName =
			typeof payload === "string"
				? payload
				: (payload as NamedPayload).name || (payload as NamedPayload).shellName;
		if (shellName) return gc?.selectShell?.(shellName);
	}
	if (action === "dressup-toggle" && payload) {
		return context.handleDressupToggle?.(payload);
	}

	const modalKey = action === "ghost-switch" ? "ghost" : action;
	context.modalManager?.show(`${modalKey}-modal-content`);
}
