/**
 * SakuraScriptPlayer facade (powered by Pure Rust / WASM core SakuraPlayerEngine)
 */
import type { NanaiAndroidMascotApp } from "../../main.js";
import { applyBalloonImageDimensions } from "../core/actions/balloon-theme/balloon-theme-apply.js";
import { AppConfig } from "../core/config.js";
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
		property?: string;
	};
}

interface FontStyleState {
	bold: boolean;
	italic: boolean;
	strike: boolean;
	outline: boolean;
	underline: boolean;
	sub: boolean;
	sup: boolean;
	color?: string;
	height?: string;
	name?: string;
}

function createDefaultFontStyle(): FontStyleState {
	return {
		bold: false,
		italic: false,
		strike: false,
		outline: false,
		underline: false,
		sub: false,
		sup: false,
	};
}

function hasActiveFontStyle(style: FontStyleState | undefined): boolean {
	if (!style) return false;
	return (
		style.bold ||
		style.italic ||
		style.strike ||
		style.outline ||
		style.underline ||
		style.sub ||
		style.sup ||
		Boolean(style.color) ||
		Boolean(style.height) ||
		Boolean(style.name)
	);
}

function applyBooleanFontToggle(
	current: boolean,
	rawArg: string | undefined,
): boolean {
	const v = String(rawArg ?? "true")
		.trim()
		.toLowerCase();
	if (v === "toggle") return !current;
	if (v === "0" || v === "false" || v === "default" || v === "disable") {
		return false;
	}
	return true;
}

function applyFontStyleCss(span: HTMLSpanElement, style: FontStyleState): void {
	if (style.bold) span.style.fontWeight = "bold";
	if (style.italic) span.style.fontStyle = "italic";
	const decorations: string[] = [];
	if (style.underline) decorations.push("underline");
	if (style.strike) decorations.push("line-through");
	if (decorations.length > 0) {
		span.style.textDecoration = decorations.join(" ");
	}
	if (style.outline) {
		span.style.textShadow =
			"-1px 0 currentColor, 1px 0 currentColor, 0 -1px currentColor, 0 1px currentColor";
		span.dataset.fontOutline = "1";
	}
	if (style.color) span.style.color = style.color;
	if (style.height) span.style.fontSize = style.height;
	if (style.name) span.style.fontFamily = style.name;
	if (style.sub) {
		span.style.verticalAlign = "sub";
		if (!style.height) span.style.fontSize = "smaller";
	} else if (style.sup) {
		span.style.verticalAlign = "super";
		if (!style.height) span.style.fontSize = "smaller";
	}
}

const MAX_SYNC_STEPS_PER_TICK = 256;

const activeModifierKeys = new Set<string>();
let modifierListenersAttached = false;

function ensureFastForwardKeyListeners(): void {
	if (
		modifierListenersAttached ||
		typeof globalThis.addEventListener !== "function"
	) {
		return;
	}
	modifierListenersAttached = true;
	globalThis.addEventListener("keydown", (e) => {
		const ke = e as KeyboardEvent;
		if (ke.key) activeModifierKeys.add(ke.key);
		if (ke.ctrlKey) activeModifierKeys.add("Control");
		if (ke.shiftKey) activeModifierKeys.add("Shift");
		if (ke.altKey) activeModifierKeys.add("Alt");
	});
	globalThis.addEventListener("keyup", (e) => {
		const ke = e as KeyboardEvent;
		if (ke.key) activeModifierKeys.delete(ke.key);
		if (!ke.ctrlKey) activeModifierKeys.delete("Control");
		if (!ke.shiftKey) activeModifierKeys.delete("Shift");
		if (!ke.altKey) activeModifierKeys.delete("Alt");
	});
	globalThis.addEventListener("blur", () => {
		activeModifierKeys.clear();
	});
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
	private scopeFontStyles = new Map<number, FontStyleState>();
	private pendingShioriMarker = "";
	private activeShioriMarker = "";
	private tagBalloonMarkers = new Map<number, string>();
	private isQuickMode = false;
	private balloonWaitMultiplier = 1.0;
	private pendingTextChars: string[] = [];
	private pendingTextScope = 0;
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
		ensureFastForwardKeyListeners();
		this.playbackController = {
			setBalloonWait: (param: string | undefined) => {
				this.setBalloonWait(param);
			},
			setQuickMode: (enable: boolean) => {
				this.setQuickMode(enable);
			},
		};
		if (script) {
			this.loadScript(script);
		}
	}

	public setBalloonWait(param: string | undefined): void {
		const raw = String(param ?? "")
			.trim()
			.toLowerCase();
		if (!raw || raw === "default") {
			this.balloonWaitMultiplier = 1.0;
			return;
		}
		const parsed = Number.parseFloat(raw);
		if (Number.isFinite(parsed) && parsed >= 0) {
			this.balloonWaitMultiplier = Math.min(parsed, 10);
		}
	}

	public getBalloonWaitMultiplier(): number {
		return this.balloonWaitMultiplier;
	}

	public setQuickMode(enable: boolean): void {
		this.isQuickMode = Boolean(enable);
	}

	public getQuickMode(): boolean {
		return this.isQuickMode;
	}

	public getBaseCharIntervalMs(): number {
		const app = this.getApp();
		const settings = app?.settings as Record<string, unknown> | undefined;
		const configured = settings?.balloonTypeSpeed;
		if (
			typeof configured === "number" &&
			Number.isFinite(configured) &&
			configured >= 0
		) {
			return Math.min(configured, 500);
		}
		if (typeof configured === "string" && configured.trim() !== "") {
			const parsed = Number.parseFloat(configured);
			if (Number.isFinite(parsed) && parsed >= 0) {
				return Math.min(parsed, 500);
			}
		}
		const configDefault = AppConfig.timing.balloonTypeSpeed;
		return typeof configDefault === "number" &&
			Number.isFinite(configDefault) &&
			configDefault >= 0
			? configDefault
			: 40;
	}

	public isFastForwardActive(): boolean {
		const app = this.getApp();
		const settings = app?.settings as Record<string, unknown> | undefined;
		const enabled = settings?.fastForwardEnabled ?? true;
		if (!enabled) return false;
		const key = String(settings?.fastForwardKey || "Control");
		return activeModifierKeys.has(key);
	}

	public getEffectiveCharIntervalMs(): number {
		if (this.isQuickMode || this.isFastForwardActive()) {
			return 0;
		}
		const base = this.getBaseCharIntervalMs();
		if (base <= 0 || this.balloonWaitMultiplier <= 0) {
			return 0;
		}
		return Math.max(0, Math.round(base * this.balloonWaitMultiplier));
	}

	public applyFontTag(scope: number, property: string, args: string[]): void {
		const prop = String(property || "")
			.trim()
			.toLowerCase();
		if (!prop || prop === "default") {
			this.scopeFontStyles.set(scope, createDefaultFontStyle());
			return;
		}
		const style = this.scopeFontStyles.get(scope) ?? createDefaultFontStyle();
		const firstArg = args[0];
		switch (prop) {
			case "bold":
				style.bold = applyBooleanFontToggle(style.bold, firstArg);
				break;
			case "italic":
				style.italic = applyBooleanFontToggle(style.italic, firstArg);
				break;
			case "strike":
				style.strike = applyBooleanFontToggle(style.strike, firstArg);
				break;
			case "outline":
				style.outline = applyBooleanFontToggle(style.outline, firstArg);
				break;
			case "underline":
				style.underline = applyBooleanFontToggle(style.underline, firstArg);
				break;
			case "sub":
				style.sub = applyBooleanFontToggle(style.sub, firstArg);
				if (style.sub) style.sup = false;
				break;
			case "sup":
				style.sup = applyBooleanFontToggle(style.sup, firstArg);
				if (style.sup) style.sub = false;
				break;
			case "color": {
				const raw = args.join(",").trim();
				if (!raw || raw.toLowerCase() === "default") {
					style.color = undefined;
				} else if (/^\d+\s*,\s*\d+\s*,\s*\d+$/.test(raw)) {
					style.color = `rgb(${raw})`;
				} else {
					style.color = raw;
				}
				break;
			}
			case "height": {
				const raw = String(firstArg ?? "").trim();
				if (!raw || raw.toLowerCase() === "default") {
					style.height = undefined;
				} else if (/^\d+$/.test(raw)) {
					style.height = `${raw}px`;
				} else {
					style.height = raw;
				}
				break;
			}
			case "name": {
				const raw = args.join(",").trim();
				style.name = !raw || raw.toLowerCase() === "default" ? undefined : raw;
				break;
			}
			default:
				break;
		}
		this.scopeFontStyles.set(scope, style);
	}

	public getScopeFontStyle(scope: number): Readonly<FontStyleState> {
		return this.scopeFontStyles.get(scope) ?? createDefaultFontStyle();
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
		this.isQuickMode = false;
		this.balloonWaitMultiplier = 1.0;
		this.pendingTextChars = [];
		this.pendingTextScope = 0;
		this.scopeBalloonIds.clear();
		this.scopeFontStyles.clear();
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
			Math.max(0, Math.round(delayMs)),
		);
	}

	private flushPendingText(app: CommandHandlerApp | null): void {
		if (this.pendingTextChars.length === 0) return;
		const rest = this.pendingTextChars.join("");
		this.pendingTextChars = [];
		this.ensureDefaultScopeSurface(app, this.pendingTextScope);
		this.appendTextToBalloon(app, this.pendingTextScope, rest);
	}

	private consumeNextPendingTextChunk(
		app: CommandHandlerApp | null,
		charIntervalMs: number,
	): number {
		if (this.pendingTextChars.length === 0) return 0;
		if (charIntervalMs <= 0) {
			this.flushPendingText(app);
			return 0;
		}
		// 連続する改行文字はウェイトを消費せず次の1文字とまとめて出力する (SSP準拠)
		let batch = "";
		while (this.pendingTextChars.length > 0) {
			const nextCh = this.pendingTextChars.shift() ?? "";
			batch += nextCh;
			if (nextCh !== "\n" && nextCh !== "\r") {
				break;
			}
		}
		if (batch.length > 0) {
			this.ensureDefaultScopeSurface(app, this.pendingTextScope);
			this.appendTextToBalloon(app, this.pendingTextScope, batch);
		}
		return this.pendingTextChars.length > 0 ? charIntervalMs : 0;
	}

	public processStep(): void {
		if (!this.playerInstance) {
			this.stop();
			return;
		}

		const app = this.getApp();
		let syncSteps = 0;

		while (this.isLoopRunning && this.playerInstance) {
			const charIntervalMs = this.getEffectiveCharIntervalMs();

			if (this.pendingTextChars.length > 0) {
				const waitAfterChar = this.consumeNextPendingTextChunk(
					app,
					charIntervalMs,
				);
				if (waitAfterChar > 0) {
					this.scheduleNextStep(waitAfterChar);
					return;
				}
				syncSteps += 1;
				if (syncSteps >= MAX_SYNC_STEPS_PER_TICK) {
					this.scheduleNextStep(0);
					return;
				}
				continue;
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

			let nextDelayMs = 0;
			const scope = stepRes.data?.scope ?? this.currentScope;
			this.currentScope = scope;

			switch (stepRes.action) {
				case "TextAppend": {
					const text = stepRes.data?.text || "";
					frontendLog(
						`💬 [SakuraScript Player] TextAppend: scope=${scope}, text=${text}`,
					);
					if (charIntervalMs <= 0 || text.length === 0 || text === "\n") {
						this.ensureDefaultScopeSurface(app, scope);
						this.appendTextToBalloon(app, scope, text);
					} else {
						const chars = Array.from(text);
						if (chars.length <= 1) {
							this.ensureDefaultScopeSurface(app, scope);
							this.appendTextToBalloon(app, scope, text);
							nextDelayMs = charIntervalMs;
						} else {
							this.pendingTextScope = scope;
							this.pendingTextChars = chars;
							nextDelayMs = this.consumeNextPendingTextChunk(
								app,
								charIntervalMs,
							);
						}
					}
					break;
				}
				case "QuickToggle": {
					this.isQuickMode = !this.isQuickMode;
					break;
				}
				case "Font": {
					this.applyFontTag(
						scope,
						stepRes.data?.property || "",
						stepRes.data?.args || [],
					);
					break;
				}
				case "Clear": {
					const keepSettings = stepRes.data?.keep_settings ?? false;
					if (!keepSettings) {
						this.scopeFontStyles.delete(scope);
					}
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
					const rawWait = stepRes.data?.duration_ms ?? 100;
					nextDelayMs =
						this.isQuickMode || this.isFastForwardActive() ? 0 : rawWait;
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

			if (nextDelayMs > 0) {
				if (this.isLoopRunning && this.playerInstance) {
					this.scheduleNextStep(nextDelayMs);
				}
				return;
			}

			syncSteps += 1;
			if (syncSteps >= MAX_SYNC_STEPS_PER_TICK) {
				if (this.isLoopRunning && this.playerInstance) {
					this.scheduleNextStep(0);
				}
				return;
			}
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
			const activeStyle = this.scopeFontStyles.get(scope);
			if (
				hasActiveFontStyle(activeStyle) &&
				activeStyle &&
				textEl.appendChild &&
				typeof document !== "undefined" &&
				typeof document.createElement === "function"
			) {
				const span = document.createElement("span");
				span.className = "balloon-styled-text";
				applyFontStyleCss(span, activeStyle);
				span.textContent = text;
				textEl.appendChild(span);
			} else if (textEl.appendChild) {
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
		const appForSkip = this.getApp();
		if (this.pendingTextChars.length > 0) {
			this.flushPendingText(appForSkip);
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
			} else if (stepRes.action === "QuickToggle") {
				this.isQuickMode = !this.isQuickMode;
			} else if (stepRes.action === "Font") {
				this.applyFontTag(
					scope,
					stepRes.data?.property || "",
					stepRes.data?.args || [],
				);
			} else if (stepRes.action === "Clear") {
				const keepSettings = stepRes.data?.keep_settings ?? false;
				if (!keepSettings) {
					this.scopeFontStyles.delete(scope);
				}
				this.clearBalloon(app, scope, keepSettings);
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
		this.pendingTextChars = [];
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
