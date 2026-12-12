/**
 * SakuraScriptPlayer facade (powered by Pure Rust / WASM core SakuraPlayerEngine)
 */
import type { NanaiAndroidMascotApp } from "../../main.js";
import { applyBalloonImageDimensions } from "../core/actions/balloon-theme/balloon-theme-apply.js";
import { recordScriptLog } from "../core/diagnostics/script-log.js";
import {
	emit,
	frontendLog,
	invoke,
	isNativeMultiWindow,
	isOverlayWindow,
	isSinglePageUi,
	isTauriAvailable,
} from "../core/tauri-helper.js";
import type { StepOutput } from "../core/wasm/pkg/nam_wasm.js";
import {
	createSakuraPlayerWasm,
	freeSakuraPlayerWasm,
	stepSakuraPlayerWasm,
} from "../core/wasm/wasm-sakura.js";
import {
	type BalloonChoiceApp,
	dispatchBalloonAnchor,
	dispatchBalloonChoice,
} from "./balloon-choice-dispatch.js";
import { updateBalloonMarkerTextElement } from "./balloon-window/balloon-marker-dom.js";

export interface SyncObjectManagerLike {
	set: (name: string) => void;
	reset: (name: string) => void;
	wait: (
		name: string,
		options?: { timeout?: number; resetOnWait?: boolean },
	) => Promise<void>;
}

export interface PlaybackControllerLike {
	setBalloonWait?: (param: string | undefined) => void;
	setQuickMode?: (enable: boolean) => void;
	syncObjects?: SyncObjectManagerLike;
}

export interface ModalDialogControllerLike {
	openSystemDialog?: (
		dialogType: string,
		dialogParams: string[],
		scope?: number,
	) => Promise<unknown> | unknown;
	openPasswordInput?: (params: string[], scope?: number) => unknown;
	openInputBox?: (
		params: string[],
		scope?: number,
		isPassword?: boolean,
	) => unknown;
	openTextAreaBox?: (params: string[], scope?: number) => unknown;
	openSliderInput?: (params: string[], scope?: number) => unknown;
	openIpInput?: (params: string[], scope?: number) => unknown;
	openDateInput?: (params: string[], scope?: number) => unknown;
	openTimeInput?: (params: string[], scope?: number) => unknown;
	closeInputBox?: (
		id?: string,
		scope?: number,
		notifyCancel?: boolean,
	) => unknown;
	closeTextAreaBox?: (id?: string, scope?: number) => unknown;
	closeDialog?: (id?: string, notifyCancel?: boolean) => unknown;
}

export interface CommandAppExtensions {
	modalDialogController?: ModalDialogControllerLike;
	balloonTheme?: string;
	alignmentToDesktop?: string;
	networkActions?: {
		checkEmail?: (account?: string) => Promise<unknown>;
		[key: string]: unknown;
	};
	syncObjectManager?: SyncObjectManagerLike;
	surfaceAnimationManager?: {
		setSerikoTalkEnabled?: (scope: number, enabled: boolean) => void;
		[key: string]: unknown;
	};
	sakuraCommandHandler?: {
		runCommand?: (args: string[]) => Promise<unknown> | unknown;
	};
	dispatchAction?: (
		action: string,
		payload?: unknown,
	) => Promise<unknown> | unknown;
}

export type CommandHandlerApp = NanaiAndroidMascotApp & CommandAppExtensions;

export interface StepOutputData {
	action: StepOutput["action"] | string;
	data?: {
		scope?: number;
		text?: string;
		surface_id?: number;
		balloon_id?: number;
		animation_id?: number;
		keep_settings?: boolean;
		path?: string;
		x?: number;
		y?: number;
		inline?: boolean;
		options?: string[];
		title?: string;
		id?: string;
		duration_ms?: number;
		command?: string;
		args?: string[];
	};
}

export class SakuraScriptPlayer {
	private playerInstance: unknown = null;
	private currentScript = "";
	public lastScript = "";
	public timeCritical = false;
	public currentScope = 0;
	private timerId: ReturnType<typeof setTimeout> | null = null;
	private balloonTimeoutTimerId: ReturnType<typeof setTimeout> | null = null;
	private isLoopRunning = false;
	private isWaitingForClick = false;
	private isWaitingForChoice = false;
	private clickWaitScope = 0;
	private scopeBalloonIds = new Map<number, number>();
	private pendingShioriMarker = "";
	private activeShioriMarker = "";
	private tagBalloonMarkers = new Map<number, string>();
	public app: CommandHandlerApp | null = null;
	public choiceTimeout?: number;
	public balloonTimeout?: number;
	public playbackController?: PlaybackControllerLike;
	[modeFlag: `is_${string}`]: unknown;

	private isBalloonContentBlank(
		htmlOrText: string,
		el?: HTMLElement | null,
	): boolean {
		const stripped = String(htmlOrText ?? "")
			.replace(/<[^>]*>/g, "")
			.replace(/\u00a0/g, " ")
			.trim();
		if (stripped.length > 0) return false;
		if (el && typeof el.querySelector === "function") {
			const interactive = el.querySelector(
				"button, a, img, input, textarea, select",
			);
			if (interactive) return false;
		}
		return true;
	}

	public setShioriMarker(marker: string): void {
		this.pendingShioriMarker = typeof marker === "string" ? marker : "";
	}

	public setTagBalloonMarker(scope: number, marker: string): void {
		const normalized = typeof marker === "string" ? marker : "";
		if (normalized.length > 0) {
			this.tagBalloonMarkers.set(scope, normalized);
		} else {
			this.tagBalloonMarkers.delete(scope);
		}
		const app = this.getApp();
		const { textEl, dispEl } = this.getBalloonElements(app, scope);
		const htmlContent = textEl
			? textEl.innerHTML || textEl.textContent || ""
			: "";
		const isBlank = this.isBalloonContentBlank(htmlContent, textEl);
		const effectiveMarker = isBlank ? "" : this.getBalloonMarker(scope);
		this.syncSinglePageMarkerDom(dispEl, textEl, effectiveMarker);
		void emit(`update-balloon-content-${scope}`, {
			html: isBlank ? "" : htmlContent,
			theme: app?.currentBalloonTheme || "default",
			balloonId: this.scopeBalloonIds.get(scope) ?? null,
			marker: effectiveMarker,
		});
	}

	public getBalloonMarker(scope: number): string {
		if (this.activeShioriMarker.length > 0) {
			return this.activeShioriMarker;
		}
		return this.tagBalloonMarkers.get(scope) ?? "";
	}

	private syncSinglePageMarkerDom(
		dispEl: HTMLElement | null | undefined,
		textEl: HTMLElement | null | undefined,
		markerText: string,
	): void {
		const container =
			(dispEl && typeof dispEl.querySelector === "function"
				? (dispEl.querySelector(".balloon") as HTMLElement | null)
				: null) ||
			(textEl?.parentElement as HTMLElement | null | undefined) ||
			dispEl;
		updateBalloonMarkerTextElement(container, markerText);
	}

	private emitBalloonContentUpdate(
		scope: number,
		app: CommandHandlerApp | null,
		html: string,
		isBlank = false,
	): void {
		const theme = app?.currentBalloonTheme || "default";
		const balloonId = this.scopeBalloonIds.get(scope) ?? null;
		const marker = isBlank ? "" : this.getBalloonMarker(scope);
		void emit(`update-balloon-content-${scope}`, {
			html,
			theme,
			balloonId,
			marker,
		});
	}

	public get isPlaying(): boolean {
		return this.playerInstance !== null || this.isLoopRunning;
	}

	public get isChoiceWaiting(): boolean {
		return this.isWaitingForChoice;
	}

	public clearBalloonTimeoutTimer(): void {
		if (this.balloonTimeoutTimerId) {
			clearTimeout(this.balloonTimeoutTimerId);
			this.balloonTimeoutTimerId = null;
		}
	}

	private scheduleBalloonTimeoutIfConfigured(scope: number): void {
		this.clearBalloonTimeoutTimer();
		const timeoutMs = this.balloonTimeout;
		if (
			typeof timeoutMs !== "number" ||
			!Number.isFinite(timeoutMs) ||
			timeoutMs <= 0
		) {
			return;
		}
		this.balloonTimeoutTimerId = setTimeout(() => {
			this.balloonTimeoutTimerId = null;
			const app = this.getApp() as
				| (CommandHandlerApp & {
						hideBalloon?: (scopeId?: number, reason?: string) => void;
				  })
				| null;
			app?.hideBalloon?.(scope, "timeout");
		}, timeoutMs);
	}

	public getGhostEnvMetadata(): {
		username?: string;
		selfname?: string;
		lastghostname?: string;
		lastobjectname?: string;
	} {
		const gc = this.app?.ghostController;
		return {
			username: gc?.username,
			selfname: gc?.currentGhost?.name,
			lastghostname: gc?.lastGhostName,
			lastobjectname: gc?.lastObjectName,
		};
	}

	constructor(script = "", app?: unknown) {
		this.app = (app as CommandHandlerApp) ?? null;
		if (script) {
			this.loadScript(script);
		}
	}

	public loadScript(script: string): void {
		this.clearBalloonTimeoutTimer();
		this.stop();
		this.currentScript = script;
		this.lastScript = script;
		if (script.trim().length > 0) {
			recordScriptLog("sakura", "SakuraScript", script);
		}
		this.currentScope = 0;
		this.scopeBalloonIds.clear();
		this.clearAllBalloons();
		this.activeShioriMarker = this.pendingShioriMarker;
		this.pendingShioriMarker = "";
		this.playerInstance = createSakuraPlayerWasm(script);
	}

	public play(script?: string): void {
		if (script) {
			this.loadScript(script);
		} else if (!this.playerInstance && this.currentScript) {
			this.playerInstance = createSakuraPlayerWasm(this.currentScript);
		}

		if (this.playerInstance) {
			this.startLoop();
		}
	}

	private getApp(): CommandHandlerApp | null {
		if (this.app) return this.app;
		const g = globalThis as { mascotApp?: CommandHandlerApp };
		if (g.mascotApp) return g.mascotApp;
		if (typeof window !== "undefined") {
			const win = window as unknown as { app?: CommandHandlerApp };
			if (win.app) return win.app;
		}
		return null;
	}

	private startLoop(): void {
		if (this.isLoopRunning) return;
		this.isLoopRunning = true;
		this.scheduleNextStep(0);
	}

	private scheduleNextStep(delayMs: number): void {
		if (!this.isLoopRunning) return;
		if (this.timerId) {
			clearTimeout(this.timerId);
		}
		this.timerId = setTimeout(
			() => {
				this.timerId = null;
				this.processStep();
			},
			Math.max(delayMs, 10),
		);
	}

	public processStep(): void {
		if (!this.playerInstance) {
			this.stop();
			return;
		}

		const stepRes = stepSakuraPlayerWasm(
			this.playerInstance,
		) as StepOutputData | null;
		if (
			!stepRes?.action ||
			stepRes.action === "Halt" ||
			stepRes.action === "None"
		) {
			const finishedScope = this.currentScope;
			this.stop();
			this.scheduleBalloonTimeoutIfConfigured(finishedScope);
			return;
		}

		let nextDelayMs = 30;

		const scope = stepRes.data?.scope ?? this.currentScope;
		this.currentScope = scope;
		const app = this.getApp();

		switch (stepRes.action) {
			case "TextAppend": {
				const text = stepRes.data?.text || "";
				frontendLog(
					`💬 [SakuraScript Player] TextAppend: scope=${scope}, text=${text}`,
				);
				this.ensureDefaultScopeSurface(app, scope);
				this.appendTextToBalloon(app, scope, text);
				break;
			}
			case "Clear": {
				const keepSettings = stepRes.data?.keep_settings ?? false;
				this.clearBalloon(app, scope, keepSettings);
				break;
			}
			case "Voice": {
				const path = stepRes.data?.path || "";
				if (path && app?.sakuraCommandHandler?.runCommand) {
					void app.sakuraCommandHandler.runCommand(["voice", path]);
				}
				break;
			}
			case "SurfaceChange": {
				const surfaceId = stepRes.data?.surface_id ?? 0;
				if (app?.ghostController?.updateSurface) {
					void app.ghostController.updateSurface(surfaceId, scope);
				}
				break;
			}
			case "BalloonChange": {
				const balloonId = stepRes.data?.balloon_id ?? 0;
				this.applyBalloonSurfaceChange(app, scope, balloonId);
				break;
			}
			case "ScopeChange": {
				this.applyScopeChange(app, scope);
				break;
			}
			case "Choice": {
				const title = stepRes.data?.title || "";
				const id = stepRes.data?.id || "";
				this.addChoiceToBalloon(app, scope, title, id);
				break;
			}
			case "ChoiceWait": {
				// Pause auto-stepping until user choice input
				this.isLoopRunning = false;
				this.isWaitingForChoice = true;
				return;
			}
			case "ClickWait": {
				this.isLoopRunning = false;
				this.isWaitingForClick = true;
				this.clickWaitScope = scope;
				this.appendClickWaitMarker(app, scope);
				return;
			}
			case "Anchor": {
				const title = stepRes.data?.text || "";
				const id = stepRes.data?.id || "";
				this.addAnchorToBalloon(app, scope, title, id);
				break;
			}
			case "Marker": {
				this.appendMarkerToBalloon(app, scope);
				break;
			}
			case "BalloonImage": {
				this.appendBalloonImageToBalloon(app, scope, {
					path: stepRes.data?.path || "",
					x: stepRes.data?.x ?? 0,
					y: stepRes.data?.y ?? 0,
					inline: Boolean(stepRes.data?.inline),
					options: stepRes.data?.options || [],
				});
				break;
			}
			case "Wait": {
				nextDelayMs = stepRes.data?.duration_ms ?? 100;
				break;
			}
			case "Command": {
				const cmd = stepRes.data?.command;
				const args = stepRes.data?.args || [];
				if (cmd === "marker" || cmd === "*") {
					this.appendMarkerToBalloon(app, scope);
				} else if (cmd && app?.sakuraCommandHandler?.runCommand) {
					const commandArgs = args[0] === cmd ? args : [cmd, ...args];
					void app.sakuraCommandHandler.runCommand(commandArgs);
				}
				break;
			}
			default:
				break;
		}

		if (this.isLoopRunning && this.playerInstance) {
			this.scheduleNextStep(nextDelayMs);
		}
	}

	private ensureDefaultScopeSurface(
		app: CommandHandlerApp | null,
		scope: number,
	): void {
		if (
			scope >= 2 &&
			app?.ghostController &&
			!app.ghostController.currentSurfaces?.has(scope) &&
			app.surfaceManager?.currentSurfaceIdFor?.(scope) !== -1
		) {
			const defaultSurf =
				app.surfaceManager?.resolveDefaultSurfaceId?.(
					scope,
					app.ghostController.currentGhost,
				) ?? -1;
			if (defaultSurf >= 0 && app.ghostController.updateSurface) {
				void app.ghostController.updateSurface(defaultSurf, scope);
			}
		}
	}

	private applyScopeChange(
		_app: CommandHandlerApp | null,
		scope: number,
	): void {
		this.currentScope = scope;
	}

	private getDocElement(id: string): HTMLElement | null {
		if (
			typeof document !== "undefined" &&
			typeof document.getElementById === "function"
		) {
			return document.getElementById(id);
		}
		return null;
	}

	private ensureDynamicScopeBalloonElements(
		app: CommandHandlerApp | null,
		scope: number,
	) {
		if (typeof document === "undefined") {
			return { textEl: null, dispEl: null, slotEl: null };
		}
		let slotEl = this.getDocElement(`char-slot-${scope}`);
		let dispEl = this.getDocElement(`char-balloon-display-${scope}`);
		let textEl = this.getDocElement(`char-balloon-text-${scope}`);
		if (!slotEl && typeof document.createElement === "function") {
			const mainDisplay =
				document.querySelector(".main-display") ||
				document.querySelector(".container");
			if (mainDisplay) {
				slotEl = document.createElement("div");
				slotEl.id = `char-slot-${scope}`;
				slotEl.className = `character-slot char-slot-${scope}`;
				slotEl.style.display = isOverlayWindow() ? "none" : "flex";

				dispEl = document.createElement("div");
				dispEl.id = `char-balloon-display-${scope}`;
				dispEl.className = `balloon-display char-balloon-${scope}`;
				dispEl.style.display = "none";
				dispEl.innerHTML = `<div class="balloon"><div class="balloon-text" id="char-balloon-text-${scope}"></div></div>`;
				slotEl.appendChild(dispEl);

				const containerEl = document.createElement("div");
				containerEl.id = `char-display-${scope}`;
				containerEl.className = `ghost-display char-display-${scope}`;
				const charDiv = document.createElement("div");
				charDiv.className = "ghost-character";
				charDiv.id = `char-character-${scope}`;
				const placeholderEl = document.createElement("span");
				placeholderEl.id = `char-placeholder-${scope}`;
				placeholderEl.className = "character-placeholder";
				charDiv.appendChild(placeholderEl);
				containerEl.appendChild(charDiv);
				slotEl.appendChild(containerEl);
				mainDisplay.appendChild(slotEl);

				textEl = this.getDocElement(`char-balloon-text-${scope}`);
				if (isSinglePageUi() && !isOverlayWindow()) {
					const targetApp = app || this.getApp();
					const btm = targetApp?.balloonThemeManager as
						| {
								loadSkinImages?: (
									theme: string,
									scopeId: number,
								) => Promise<string | null>;
						  }
						| undefined;
					const activeTheme = targetApp?.currentBalloonTheme || "default";
					if (typeof btm?.loadSkinImages === "function") {
						const targetDisp = dispEl;
						void Promise.resolve(btm.loadSkinImages(activeTheme, scope))
							.then((scopeDataUrl) => {
								if (!scopeDataUrl || !targetDisp) return;
								targetDisp.style.setProperty(
									"--balloon-bg-image",
									`url("${scopeDataUrl}")`,
								);
								const inner = targetDisp.querySelector(
									".balloon",
								) as HTMLElement | null;
								inner?.style?.setProperty?.(
									"--balloon-bg-image",
									`url("${scopeDataUrl}")`,
								);
								applyBalloonImageDimensions(scopeDataUrl, targetDisp, false);
							})
							.catch(() => {});
					}
				}
				try {
					(
						app as unknown as {
							setupGhostInteractions?: (el: HTMLElement, s: number) => void;
						}
					)?.setupGhostInteractions?.(containerEl, scope);
				} catch (_e) {}
			}
		}
		return { textEl, dispEl, slotEl };
	}

	private getBalloonElements(app: CommandHandlerApp | null, scope: number) {
		if (scope === 0) {
			return {
				textEl:
					app?.elements?.balloonText || this.getDocElement("balloon-text"),
				dispEl:
					app?.elements?.balloonDisplay ||
					this.getDocElement("balloon-display"),
				slotEl: app?.elements?.sakuraSlot || this.getDocElement("sakura-slot"),
			};
		}
		if (scope === 1) {
			return {
				textEl:
					app?.elements?.keroBalloonText ||
					this.getDocElement("kero-balloon-text"),
				dispEl:
					app?.elements?.keroBalloonDisplay ||
					this.getDocElement("kero-balloon-display"),
				slotEl: app?.elements?.keroSlot || this.getDocElement("kero-slot"),
			};
		}
		const textEl = this.getDocElement(`char-balloon-text-${scope}`);
		const dispEl = this.getDocElement(`char-balloon-display-${scope}`);
		const slotEl = this.getDocElement(`char-slot-${scope}`);
		if (textEl && dispEl && slotEl) {
			return { textEl, dispEl, slotEl };
		}
		return this.ensureDynamicScopeBalloonElements(app, scope);
	}

	private appendTextToBalloon(
		app: CommandHandlerApp | null,
		scope: number,
		text: string,
	): void {
		const { textEl, dispEl, slotEl } = this.getBalloonElements(app, scope);

		if (
			slotEl?.style &&
			slotEl.style.display === "none" &&
			!(isOverlayWindow() && scope >= 1)
		) {
			slotEl.style.display = "flex";
		}

		if (textEl) {
			if (textEl.appendChild) {
				const textNode =
					typeof document !== "undefined" &&
					typeof document.createTextNode === "function"
						? document.createTextNode(text)
						: null;
				if (textNode) {
					textEl.appendChild(textNode);
				} else {
					textEl.textContent = (textEl.textContent || "") + text;
				}
			} else {
				textEl.textContent = (textEl.textContent || "") + text;
			}
		}

		const htmlContent = textEl
			? textEl.innerHTML || textEl.textContent || ""
			: text;
		const isBlank = this.isBalloonContentBlank(
			textEl ? htmlContent : text,
			textEl,
		);
		const theme = app?.currentBalloonTheme || "default";
		const targetScope = scope;

		if (isBlank) {
			if (dispEl?.style) {
				dispEl.style.display = "none";
			}
			this.syncSinglePageMarkerDom(dispEl, textEl, "");
			void invoke("hide_balloon_window", {
				params: { scope_id: targetScope },
				scope_id: targetScope,
				scopeId: targetScope,
			}).catch(() => {});
			this.emitBalloonContentUpdate(targetScope, app, "", true);
			return;
		}

		if (dispEl?.style && isSinglePageUi() && !isOverlayWindow()) {
			dispEl.style.display = "block";
		}
		this.syncSinglePageMarkerDom(
			dispEl,
			textEl,
			this.getBalloonMarker(targetScope),
		);

		frontendLog(
			`💬 [SakuraScript] スコープ別独立バルーン表示要求: scope=${targetScope}, textLength=${text.length}`,
		);
		void invoke("show_balloon_window", {
			params: {
				scopeId: targetScope,
				theme,
				html: htmlContent,
				balloonId: this.scopeBalloonIds.get(targetScope) ?? null,
			},
			scope_id: targetScope,
			scopeId: targetScope,
			theme,
			html: htmlContent,
			balloonId: this.scopeBalloonIds.get(targetScope) ?? null,
		}).catch((err) => {
			frontendLog(
				`❌ show_balloon_window failed for scope ${targetScope}: ${err}`,
				"error",
			);
		});
		this.emitBalloonContentUpdate(targetScope, app, htmlContent);
	}

	private applyBalloonSurfaceChange(
		app: CommandHandlerApp | null,
		scope: number,
		balloonId: number,
	): void {
		if (balloonId === -1) {
			this.clearBalloon(app, scope);
			return;
		}
		this.scopeBalloonIds.set(scope, balloonId);
		const targetApp = app || this.getApp();
		const btm =
			targetApp?.balloonThemeManager ||
			(targetApp as unknown as { balloonTheme?: unknown })?.balloonTheme;
		const themeName = targetApp?.currentBalloonTheme || "default";
		const { dispEl } = this.getBalloonElements(targetApp, scope);

		if (
			btm &&
			typeof (btm as { loadSkinImages?: unknown }).loadSkinImages === "function"
		) {
			void Promise.resolve(
				(
					btm as {
						loadSkinImages: (
							theme: string,
							scope: number,
							side: string,
							balloonId: number,
						) => Promise<string | null>;
					}
				).loadSkinImages(themeName, scope, "auto", balloonId),
			)
				.then((bgImage) => {
					if (bgImage && isSinglePageUi() && !isOverlayWindow()) {
						const cssUrl = `url("${bgImage}")`;
						if (dispEl?.style) {
							dispEl.style.setProperty?.("--balloon-bg-image", cssUrl);
							const inner =
								typeof dispEl.querySelector === "function"
									? (dispEl.querySelector(".balloon") as HTMLElement | null)
									: null;
							inner?.style?.setProperty?.("--balloon-bg-image", cssUrl);
						}
						applyBalloonImageDimensions(bgImage, dispEl, false);
					}
				})
				.catch(() => {});
		}
		if (
			(!isSinglePageUi() || isOverlayWindow()) &&
			btm &&
			typeof (btm as { applyDescript?: unknown }).applyDescript === "function"
		) {
			void Promise.resolve(
				(
					btm as {
						applyDescript: (params: unknown) => Promise<unknown>;
					}
				).applyDescript({
					theme: themeName,
					scopeId: scope,
					balloonId,
				}),
			).catch(() => {});
		}

		void emit("balloon-state-changed", {
			scopeId: scope,
			balloonId,
			theme: themeName,
		});
	}

	public clearAllBalloons(app?: CommandHandlerApp | null): void {
		const targetApp = app || this.getApp();
		this.activeShioriMarker = "";
		for (let s = 0; s < 8; s++) {
			this.clearBalloon(targetApp, s);
		}
	}

	private clearBalloon(
		app: CommandHandlerApp | null,
		scope: number,
		_keepSettings = false,
	): void {
		const { textEl, dispEl } = this.getBalloonElements(app, scope);

		if (textEl) {
			textEl.innerHTML = "";
			textEl.textContent = "";
		}
		dispEl?.querySelectorAll?.(".balloon-pos-image")?.forEach?.((el) => {
			el.remove();
		});
		this.syncSinglePageMarkerDom(dispEl, textEl, "");
		if (dispEl?.style) {
			dispEl.style.display = "none";
		}
		const targetScope = scope;
		void invoke("hide_balloon_window", {
			params: { scope_id: targetScope },
			scope_id: targetScope,
			scopeId: targetScope,
		}).catch(() => {});
		this.emitBalloonContentUpdate(targetScope, app, "", true);
	}

	private addChoiceToBalloon(
		app: CommandHandlerApp | null,
		scope: number,
		title: string,
		id: string,
	): void {
		const { textEl, dispEl } = this.getBalloonElements(app, scope);

		if (
			textEl &&
			typeof document !== "undefined" &&
			typeof document.createElement === "function"
		) {
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "balloon-choice-btn";
			btn.dataset.id = id;
			btn.dataset.choiceId = id;
			btn.textContent = title;
			btn.addEventListener("click", (e) => {
				e.stopPropagation();
				void dispatchBalloonChoice(
					app as unknown as BalloonChoiceApp,
					id,
					title,
				);
			});
			const setSelected = (selected: boolean) => {
				btn.classList?.toggle?.("is-selected", selected);
				btn.setAttribute?.("aria-selected", selected ? "true" : "false");
			};
			btn.addEventListener("mouseenter", () => {
				setSelected(true);
				if (app?.ghostController?.sendShioriEvent) {
					void app.ghostController.sendShioriEvent("OnChoiceEnter", [
						id,
						title,
					]);
				}
			});
			btn.addEventListener("mouseleave", () => {
				setSelected(false);
				if (app?.ghostController?.sendShioriEvent) {
					void app.ghostController.sendShioriEvent("OnChoiceEnter", ["", ""]);
				}
			});
			btn.addEventListener("focus", () => {
				setSelected(true);
			});
			btn.addEventListener("blur", () => {
				setSelected(false);
			});
			textEl.appendChild(btn);
		}

		if (dispEl?.style && isSinglePageUi() && !isOverlayWindow()) {
			dispEl.style.display = "block";
		}
		this.syncSinglePageMarkerDom(dispEl, textEl, this.getBalloonMarker(scope));

		this.emitBalloonContentUpdate(scope, app, textEl ? textEl.innerHTML : "");
	}

	private appendBalloonImageToBalloon(
		app: CommandHandlerApp | null,
		scope: number,
		data: {
			path: string;
			x: number;
			y: number;
			inline: boolean;
			options: string[];
		},
	): void {
		if (!data.path || typeof document === "undefined") return;
		const { textEl, dispEl, slotEl } = this.getBalloonElements(app, scope);
		if (
			slotEl?.style &&
			slotEl.style.display === "none" &&
			!(isOverlayWindow() && scope >= 1)
		) {
			slotEl.style.display = "flex";
		}
		if (dispEl?.style && isSinglePageUi() && !isOverlayWindow()) {
			dispEl.style.display = "block";
		}

		const img = document.createElement("img");
		img.alt = "";
		img.draggable = false;
		if (data.inline) {
			img.className = "balloon-inline-image";
			if (!textEl) return;
			textEl.appendChild(img);
		} else {
			img.className = "balloon-pos-image";
			img.style.left = `${data.x}px`;
			img.style.top = `${data.y}px`;
			const balloonContainer =
				(dispEl?.querySelector?.(".balloon") as HTMLElement | null) ?? dispEl;
			if (!balloonContainer) return;
			balloonContainer.appendChild(img);
		}

		if (data.inline && textEl) {
			const htmlContent = textEl.innerHTML;
			const theme = app?.currentBalloonTheme || "default";
			const balloonId = this.scopeBalloonIds.get(scope) ?? null;
			if (isNativeMultiWindow()) {
				void invoke("show_balloon_window", {
					params: {
						scopeId: scope,
						theme,
						html: htmlContent,
						balloonId,
					},
					scope_id: scope,
					scopeId: scope,
					theme,
					html: htmlContent,
					balloonId,
				}).catch(() => {});
			}
			this.syncSinglePageMarkerDom(
				dispEl,
				textEl,
				this.getBalloonMarker(scope),
			);
			this.emitBalloonContentUpdate(scope, app, htmlContent);
		}

		if (!isTauriAvailable()) return;
		const targetApp = app || this.getApp();
		const ghostPath =
			(targetApp?.ghostController?.currentGhost as { path?: string } | null)
				?.path || null;
		const shellName =
			(
				targetApp?.ghostController as
					| { currentShellName?: string }
					| null
					| undefined
			)?.currentShellName || null;
		const balloonName = targetApp?.currentBalloonTheme || "default";

		void invoke<string | null>("load_ghost_image", {
			ghostPath,
			shellName,
			balloonName,
			file: data.path,
		})
			.then((dataUrl) => {
				if (!dataUrl) {
					img.remove();
					return;
				}
				img.src = dataUrl;
				if (data.inline && textEl) {
					textEl.scrollTop = textEl.scrollHeight;
					this.emitBalloonContentUpdate(scope, app, textEl.innerHTML);
				}
			})
			.catch(() => {
				img.remove();
			});
	}

	private appendClickWaitMarker(
		app: CommandHandlerApp | null,
		scope: number,
	): void {
		const { textEl, dispEl } = this.getBalloonElements(app, scope);

		if (
			textEl &&
			typeof document !== "undefined" &&
			typeof document.createElement === "function"
		) {
			for (const el of textEl.querySelectorAll(".clickwait-marker")) {
				el.remove();
			}
			const markerSpan = document.createElement("span");
			markerSpan.className = "clickwait-marker";
			textEl.appendChild(markerSpan);
		}

		if (dispEl?.style && isSinglePageUi() && !isOverlayWindow()) {
			dispEl.style.display = "block";
		}
		this.syncSinglePageMarkerDom(dispEl, textEl, this.getBalloonMarker(scope));

		this.emitBalloonContentUpdate(scope, app, textEl ? textEl.innerHTML : "");
	}

	private clearClickWaitMarker(
		app: CommandHandlerApp | null,
		scope: number,
	): void {
		const { textEl } = this.getBalloonElements(app, scope);
		if (!textEl) return;

		const markers = textEl.querySelectorAll(".clickwait-marker");
		if (markers.length === 0) return;

		for (const el of markers) {
			el.remove();
		}
		this.emitBalloonContentUpdate(scope, app, textEl.innerHTML);
	}

	private addAnchorToBalloon(
		app: CommandHandlerApp | null,
		scope: number,
		title: string,
		id: string,
	): void {
		const { textEl, dispEl } = this.getBalloonElements(app, scope);

		if (
			textEl &&
			typeof document !== "undefined" &&
			typeof document.createElement === "function"
		) {
			const a = document.createElement("a");
			a.className = "balloon-anchor";
			a.dataset.id = id;
			a.dataset.anchorId = id;
			a.textContent = title;
			a.addEventListener("click", (e) => {
				e.preventDefault();
				e.stopPropagation();
				void dispatchBalloonAnchor(
					app as unknown as BalloonChoiceApp,
					id,
					title,
				);
			});
			a.addEventListener("mouseenter", () => {
				if (app?.ghostController?.sendShioriEvent) {
					void app.ghostController.sendShioriEvent("OnAnchorEnter", [
						id,
						title,
					]);
				}
			});
			a.addEventListener("mouseleave", () => {
				if (app?.ghostController?.sendShioriEvent) {
					void app.ghostController.sendShioriEvent("OnAnchorEnter", ["", ""]);
				}
			});
			textEl.appendChild(a);
		}

		if (dispEl?.style && isSinglePageUi() && !isOverlayWindow()) {
			dispEl.style.display = "block";
		}
		this.syncSinglePageMarkerDom(dispEl, textEl, this.getBalloonMarker(scope));

		this.emitBalloonContentUpdate(scope, app, textEl ? textEl.innerHTML : "");
	}

	private appendMarkerToBalloon(
		app: CommandHandlerApp | null,
		scope: number,
	): void {
		const { textEl, dispEl } = this.getBalloonElements(app, scope);

		if (
			textEl &&
			typeof document !== "undefined" &&
			typeof document.createElement === "function"
		) {
			const markerSpan = document.createElement("span");
			markerSpan.className = "balloon-marker";
			textEl.appendChild(markerSpan);
		}

		if (dispEl?.style && isSinglePageUi() && !isOverlayWindow()) {
			dispEl.style.display = "block";
		}
		this.syncSinglePageMarkerDom(dispEl, textEl, this.getBalloonMarker(scope));

		this.emitBalloonContentUpdate(scope, app, textEl ? textEl.innerHTML : "");
	}

	public step(): unknown | null {
		if (!this.playerInstance) return null;
		return stepSakuraPlayerWasm(this.playerInstance);
	}

	public skip(): void {
		if (this.isWaitingForClick) {
			this.clearClickWaitMarker(this.getApp(), this.clickWaitScope);
			this.isWaitingForClick = false;
			this.resume();
			return;
		}
		while (this.isLoopRunning && this.playerInstance) {
			const stepRes = stepSakuraPlayerWasm(
				this.playerInstance,
			) as StepOutputData | null;
			if (
				!stepRes?.action ||
				stepRes.action === "Halt" ||
				stepRes.action === "None"
			) {
				break;
			}
			const scope = stepRes.data?.scope ?? this.currentScope;
			this.currentScope = scope;
			const app = this.getApp();

			if (stepRes.action === "TextAppend") {
				this.ensureDefaultScopeSurface(app, scope);
				this.appendTextToBalloon(app, scope, stepRes.data?.text || "");
			} else if (stepRes.action === "Clear") {
				this.clearBalloon(app, scope);
			} else if (stepRes.action === "SurfaceChange") {
				if (app?.ghostController?.updateSurface) {
					void app.ghostController.updateSurface(
						stepRes.data?.surface_id ?? 0,
						scope,
					);
				}
			} else if (stepRes.action === "ScopeChange") {
				this.applyScopeChange(app, scope);
			} else if (stepRes.action === "BalloonChange") {
				this.applyBalloonSurfaceChange(
					app,
					scope,
					stepRes.data?.balloon_id ?? 0,
				);
			} else if (stepRes.action === "Choice") {
				this.addChoiceToBalloon(
					app,
					scope,
					stepRes.data?.title || "",
					stepRes.data?.id || "",
				);
			} else if (stepRes.action === "Anchor") {
				this.addAnchorToBalloon(
					app,
					scope,
					stepRes.data?.text || "",
					stepRes.data?.id || "",
				);
			} else if (stepRes.action === "BalloonImage") {
				this.appendBalloonImageToBalloon(app, scope, {
					path: stepRes.data?.path || "",
					x: stepRes.data?.x ?? 0,
					y: stepRes.data?.y ?? 0,
					inline: Boolean(stepRes.data?.inline),
					options: stepRes.data?.options || [],
				});
			} else if (stepRes.action === "ClickWait") {
				this.isLoopRunning = false;
				this.isWaitingForClick = true;
				this.clickWaitScope = scope;
				this.appendClickWaitMarker(app, scope);
				return;
			}
		}
		const finishedScope = this.currentScope;
		this.stop();
		this.scheduleBalloonTimeoutIfConfigured(finishedScope);
	}

	public stop(): void {
		this.isLoopRunning = false;
		this.isWaitingForChoice = false;
		if (this.isWaitingForClick) {
			this.clearClickWaitMarker(this.getApp(), this.clickWaitScope);
			this.isWaitingForClick = false;
		}
		if (this.timerId) {
			clearTimeout(this.timerId);
			this.timerId = null;
		}
		if (this.playerInstance) {
			freeSakuraPlayerWasm(this.playerInstance);
			this.playerInstance = null;
		}
	}

	public pause(): void {
		this.isLoopRunning = false;
		if (this.timerId) {
			clearTimeout(this.timerId);
			this.timerId = null;
		}
	}

	public resume(): void {
		if (this.isWaitingForClick) {
			this.clearClickWaitMarker(this.getApp(), this.clickWaitScope);
			this.isWaitingForClick = false;
		}
		if (this.playerInstance && !this.isLoopRunning) {
			this.startLoop();
		}
	}

	public reset(): void {
		this.stop();
		if (this.currentScript) {
			this.play();
		}
	}
}
