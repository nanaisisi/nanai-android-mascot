import { fetchBalloonPolicy } from "../core/actions/balloon-recommend-guard.js";
import {
	flushProfileToBackendNow,
	getProfileState,
	setProfileState,
} from "../core/app-settings.js";
import { AppConfig } from "../core/config.js";
import {
	type GhostAssets,
	requestHideLoadingBanner,
	requestShowLoadingBanner,
} from "../core/events/ui-bridge.js";
import {
	convertFileSrc,
	getAppCacheValue,
	invoke,
	isTauriAvailable,
	setAppCacheValue,
} from "../core/tauri-helper.js";
import { ghostSurfaceMethods } from "../surface/ghost-surface.js";
import {
	applyShellDefaultAlignments,
	registerSaoriOsuwariListener,
	resetAllAlignmentsOnShellChange,
} from "./command-handler/system/desktop.js";
import { ghostShioriMethods } from "./ghost-shiori.js";
import { resolveShellIdentity } from "./shiori-notify/ghost-lifecycle/boot.js";
import { sendAndPlaySwitchEvent } from "./shiori-notify/ghost-lifecycle/switch-helpers.js";
import { shioriNotifyMethods } from "./shiori-notify.js";

export type { GhostAssets };

export interface GhostShellMeta {
	name: string;
	display_name?: string;
	path?: string;
	menu_theme?: unknown;
}

export interface GhostInfo {
	name: string;
	path?: string;
	shells?: Array<string | GhostShellMeta>;
	assets?: GhostAssets;
	_shellsThemeLoaded?: boolean;
	[key: string]: unknown;
}

export class GhostController {
	// mixin (Object.assign) で後から注入されるメソッド・プロパティの型宣言
	declare sendShioriEvent: (
		event: string,
		args?: unknown[],
	) => Promise<unknown>;
	declare requestShioriResource?: (
		resource: string,
		defaultVal?: string,
	) => Promise<string>;
	declare sendBalloonTimeoutNotify?: (
		script: string,
		scope?: string | number,
	) => Promise<unknown>;
	declare sendBalloonCloseNotify?: (
		script: string,
		scopeId?: number | string,
	) => Promise<unknown>;
	declare sendBalloonBreakNotify?: (
		script?: string,
		scopeId?: number | string,
		charPosition?: number | string,
	) => Promise<unknown>;
	declare stopSecondChangeTimer?: () => void;
	declare applyGhostCursor?: () => void;
	declare callGhost?: (name: string) => Promise<unknown>;
	declare evaluateProperty?: (prop: string) => Promise<unknown>;
	declare sendGhostChanging?: (
		targetGhost: string,
		fromGhost: string,
		mode?: string,
	) => Promise<unknown>;
	declare sendGhostChanged?: (
		targetGhost: string,
		fromGhost: string,
	) => Promise<unknown>;
	declare sendShellChanging?: (
		targetShell: string,
		fromShell: string,
	) => Promise<unknown>;
	declare sendShellChanged?: (
		targetShell: string,
		fromShell: string,
	) => Promise<unknown>;
	declare sendRaiseOther?: (
		ghost: string,
		event: string,
		refs: string[],
	) => Promise<unknown>;
	declare sendNotifyOther?: (
		ghost: string,
		event: string,
		refs: string[],
	) => Promise<unknown>;
	declare sendShioriNotify?: (
		event: string,
		refs?: unknown[],
	) => Promise<unknown>;
	declare closeGhost?: () => Promise<unknown>;
	declare setScopeMoveOffset?: (scope: number, x: number, y: number) => void;
	declare sendTeachInput?: (input: string) => Promise<unknown>;
	declare clearTeachHistory?: () => void;
	declare initializeGhostSHIORI: (
		ghost: GhostInfo,
		preload?: unknown,
		isCurrent?: unknown,
	) => Promise<unknown>;
	declare loadSurfaceAsset: (
		cmd: string,
		ghostPath: string,
		shell: string,
		id: number | string,
	) => Promise<string>;
	declare clearSurfaceAssetCache?: () => void;
	declare updateSurface: (
		surfaceId: number | string,
		scopeId?: number,
		extraLayers?: unknown[] | null,
	) => Promise<unknown>;
	declare username?: string;
	declare lastGhostName?: string;
	declare lastObjectName?: string;

	app: import("../../main.js").NanaiAndroidMascotApp;
	ghosts: GhostInfo[];
	currentGhost: GhostInfo | null;
	shells: string[];
	currentShell: string;
	currentSurfaces: Map<number, string>;
	_surfaceSeq: unknown[] | undefined;
	uptimeSeconds?: number;
	_secondTimerId?: unknown;
	_secondSending?: boolean;
	_previousGhostName?: string;
	_previousGhostInfo?: {
		name: string;
		sakuraName: string;
		path: string;
	};
	_lastGhostChangingScript?: string;
	_currentLoadToken?: unknown;
	_scanGhostsPromise?: Promise<GhostInfo[]>;
	[key: string]: unknown;

	constructor(app: import("../../main.js").NanaiAndroidMascotApp) {
		this.app = app;
		this.ghosts = [];
		this.currentGhost = null;
		this.shells = [AppConfig.paths.fallbackShellName];
		this.currentShell = AppConfig.paths.fallbackShellName;
		this.currentSurfaces = new Map();
		this._surfaceSeq = undefined;
	}

	async autoLoadGhost() {
		console.log("🔄 自動ゴースト読み込み開始...");
		try {
			await this.scanGhosts();

			let activeGhostName: string | null = null;
			if (isTauriAvailable()) {
				const active = await invoke<{ name?: string } | null>(
					"get_current_ghost",
				).catch(() => null);
				activeGhostName = active?.name || null;
			}

			const lastGhostRaw = getProfileState(AppConfig.storageKeys.lastGhost);
			let savedLastGhostName: string | null = null;
			if (lastGhostRaw) {
				try {
					const parsedName = JSON.parse(lastGhostRaw)?.name;
					savedLastGhostName =
						typeof parsedName === "string" && parsedName ? parsedName : null;
				} catch (_e) {}
			}
			const profileLastGhostRaw = getProfileState("last_ghost");
			const profileLastGhostName =
				typeof profileLastGhostRaw === "string" && profileLastGhostRaw
					? profileLastGhostRaw
					: null;
			const configLastGhost =
				typeof AppConfig.state?.last_ghost === "string" &&
				AppConfig.state.last_ghost
					? AppConfig.state.last_ghost
					: null;
			const targetGhostName: string | null =
				this.app.initialGhostName ||
				activeGhostName ||
				savedLastGhostName ||
				profileLastGhostName ||
				configLastGhost ||
				null;

			if (targetGhostName) {
				const found = this.ghosts.find((g) => g.name === targetGhostName);
				if (found) {
					console.log(`🎯 前回選択されたゴーストをロード: ${targetGhostName}`);
					await this.selectGhost(targetGhostName);
					return;
				}
			}

			await this.scanAndLoadFirstGhost();
		} catch (error) {
			console.error("❌ 自動ゴースト読み込みエラー:", error);
			await this.selectGhost(AppConfig.paths.fallbackGhostName);
		}
	}

	async verifyGhostExists(ghostInfo: GhostInfo): Promise<boolean> {
		if (!isTauriAvailable()) return false;
		try {
			const result = await invoke<{ ghosts?: GhostInfo[] }>("scan_ghosts", {
				ghostPath: ghostInfo.path || AppConfig.paths.defaultGhostDir,
			});
			return (
				result?.ghosts?.some((g: GhostInfo) => g.name === ghostInfo.name) ||
				false
			);
		} catch (error) {
			console.error("ゴースト存在確認エラー:", error);
			return false;
		}
	}

	async scanGhosts() {
		if (!isTauriAvailable()) {
			return this.ghosts;
		}
		if (this._scanGhostsPromise) {
			return this._scanGhostsPromise;
		}
		this._scanGhostsPromise = (async () => {
			try {
				const result = await invoke<{ ghosts?: GhostInfo[] }>("scan_ghosts", {
					ghostPath: AppConfig.paths.defaultGhostDir,
				});
				if (result && Array.isArray(result.ghosts)) {
					this.ghosts = result.ghosts;
				}
			} catch (e) {
				console.error("ゴーストスキャン失敗:", e);
			} finally {
				this._scanGhostsPromise = undefined;
			}
			return this.ghosts;
		})();
		return this._scanGhostsPromise;
	}

	async scanAndLoadFirstGhost() {
		if (this.ghosts.length > 0) {
			await this.selectGhost(this.ghosts[0].name);
		} else {
			console.info(
				"ℹ️ ゴーストが見つからないため、自動読み込みをスキップしました (.nar の導入やゴーストフォルダ設定を行ってください)",
			);
		}
	}

	private async waitForGhostChangingEvent(nextGhost: GhostInfo): Promise<void> {
		const nextSakuraName =
			typeof nextGhost.sakura_name === "string" && nextGhost.sakura_name
				? nextGhost.sakura_name
				: nextGhost.name;
		const refs = [
			nextSakuraName,
			"manual",
			nextGhost.name,
			nextGhost.path || "",
		];

		let playedScript = await sendAndPlaySwitchEvent(
			this,
			"OnGhostChanging",
			refs,
			{ waitPlayback: true },
		);

		if (!playedScript) {
			playedScript = await sendAndPlaySwitchEvent(this, "OnClose", ["manual"], {
				waitPlayback: true,
			});
		}

		this._lastGhostChangingScript = playedScript;
	}

	async selectGhost(ghostName: string) {
		resetAllAlignmentsOnShellChange();
		registerSaoriOsuwariListener(this.app);
		console.log("👻 [selectGhost called for]:", ghostName);
		const prevGhost = this.currentGhost;
		const prevGhostName = prevGhost?.name || "";
		const ghost = this.ghosts.find((g) => g.name === ghostName) || {
			name: ghostName,
			path: `${AppConfig.paths.defaultGhostDir}/${ghostName}`,
		};
		console.log("👻 [selectGhost resolved ghost path]:", ghost.path);

		const loadId = {};
		this._currentLoadToken = loadId;
		const isCurrentLoad = () => this._currentLoadToken === loadId;

		if (prevGhostName && prevGhostName !== ghost.name) {
			this.lastGhostName = prevGhostName;
			this._previousGhostInfo = {
				name: prevGhostName,
				sakuraName:
					typeof prevGhost?.sakura_name === "string" && prevGhost.sakura_name
						? prevGhost.sakura_name
						: prevGhostName,
				path: prevGhost?.path || "",
			};
			await this.waitForGhostChangingEvent(ghost);
			(
				this as { stopSecondChangeTimer?: () => void }
			).stopSecondChangeTimer?.();
			try {
				await (
					this as { sendDestroy?: () => Promise<unknown> }
				).sendDestroy?.();
			} catch (_e) {}
			await flushProfileToBackendNow(this.app);
		}

		// 前のゴーストのバルーン・選択肢・入力欄・再生中スクリプトを閉じる
		const hideBalloon = (
			this.app as {
				hideBalloon?: (scopeId?: number, reason?: string) => unknown;
			}
		)?.hideBalloon;
		if (typeof hideBalloon === "function") {
			const scopesToHide = new Set<number>([0, 1]);
			if (this.currentSurfaces instanceof Map) {
				for (const scopeId of this.currentSurfaces.keys()) {
					if (Number.isFinite(scopeId) && scopeId >= 0) {
						scopesToHide.add(scopeId);
					}
				}
			}
			for (const scopeId of scopesToHide) {
				try {
					hideBalloon.call(this.app, scopeId, "close");
				} catch (_e) {}
			}
		}
		if (isTauriAvailable()) {
			void invoke("hide_inputbox_window").catch(() => {});
		}

		const startTime = Date.now();

		// 【フェーズ 1: プリロードバナー表示 (完全待機)】
		try {
			console.log("👻 [selectGhost] invoking showLoadingBanner");
			await requestShowLoadingBanner(ghost.name);
		} catch (e) {
			console.warn("⚠️ show_loading_banner_window warning:", e);
		}
		if (!isCurrentLoad()) return;

		// バックグラウンドアセット先行プリロード
		const preloadSurfacesPromise = this.app.surfaceManager?.loadSurfacesTxt?.(
			ghost.path ?? "",
		);

		try {
			setProfileState(
				AppConfig.storageKeys.lastGhost,
				JSON.stringify({ name: ghost.name }),
			);
			setProfileState("last_ghost", ghost.name);
			if (AppConfig.state && typeof AppConfig.state === "object") {
				(AppConfig.state as Record<string, unknown>).last_ghost = ghost.name;
			}
			if (isTauriAvailable()) {
				void flushProfileToBackendNow(this.app);
				void invoke("record_ghost_loaded", { ghostName: ghost.name }).catch(
					() => {},
				);
			}
		} catch (_e) {}

		this.currentGhost = ghost;
		this.applyGhostCursor?.();

		if (Array.isArray(ghost.shells) && ghost.shells.length > 0) {
			this.shells = ghost.shells.map((s) =>
				typeof s === "object" && s !== null && "name" in s ? s.name : String(s),
			);
		}

		if (isTauriAvailable()) {
			try {
				const info = await invoke<{
					path?: string;
					shells?: Array<string | GhostShellMeta>;
					recommended_balloon?: string;
				}>("get_ghost_info", {
					ghostName: ghost.name,
				});
				if (info) {
					if (typeof info.path === "string" && info.path.length > 0) {
						ghost.path = info.path;
					}
					if (Array.isArray(info.shells) && info.shells.length > 0) {
						ghost.shells = info.shells;
						ghost._shellsThemeLoaded = true;
						this.shells = info.shells.map((s) =>
							typeof s === "object" && s !== null && "name" in s
								? s.name
								: String(s),
						);
					}
					// SSP 2.9.54: ゴースト専用バルーンを先頭に含む対象ゴースト向けバルーン一覧を同期
					const scannedBalloons = await invoke<
						Array<{
							dir_name?: string;
							name?: string;
							path?: string;
							is_private?: boolean;
						}>
					>("scan_balloons", { ghostName: ghost.name }).catch(() => null);
					if (Array.isArray(scannedBalloons) && scannedBalloons.length > 0) {
						this.balloons = scannedBalloons
							.map((b) => b.name || b.dir_name || "")
							.filter(Boolean);
						this.balloonPaths = scannedBalloons
							.map(
								(b) =>
									b.path || (b.dir_name ? `assets/balloon/${b.dir_name}` : ""),
							)
							.filter(Boolean);
						this.app.availableBalloons = scannedBalloons;
						if (this.app.balloonThemeManager) {
							this.app.balloonThemeManager.availableBalloons = scannedBalloons;
						}
					}
					// 一旦、読み込んだゴーストのバルーンを使用する形にする
					const initialShell =
						this.shells[0] || AppConfig.paths.fallbackShellName;
					const policy = await fetchBalloonPolicy(ghost.name, initialShell);
					const balloonName = policy?.effective ?? info.recommended_balloon;
					if (balloonName) {
						await this.app.setBalloonTheme?.(balloonName);
					}
				}
			} catch (_e) {
				if (!Array.isArray(ghost.shells) || ghost.shells.length === 0) {
					this.shells = [AppConfig.paths.fallbackShellName];
				}
			}
		}
		if (!isCurrentLoad()) return;

		const savedShell = getProfileState(`ghost_shell_${ghost.name}`);
		this.currentShell =
			savedShell && this.shells.includes(savedShell)
				? savedShell
				: this.shells[0] || AppConfig.paths.fallbackShellName;
		console.log("👻 [selectGhost] currentShell selected:", this.currentShell);

		// 【フェーズ 2: シェル表示 & SHIORI 初期化のパラレル実行 (Atomic Reveal)】
		await this.clearExtraCharacterScopes();
		if (!isCurrentLoad()) return;

		console.log(
			"👻 [selectGhost] starting Promise.all for selectShell and initializeGhostSHIORI",
		);
		await Promise.all([
			Promise.resolve(preloadSurfacesPromise)
				.catch(() => {})
				.then(() => this.selectShell(this.currentShell)),
			this.initializeGhostSHIORI(ghost, preloadSurfacesPromise, isCurrentLoad),
		]);
		if (!isCurrentLoad()) return;
		console.log("👻 [selectGhost] Promise.all completed successfully");

		// レンダリングフレーム完了の待機 (トリプル rAF による GPU 描画・コンポジット完全確定。テスト環境フォールバック付)
		if (typeof globalThis.requestAnimationFrame === "function") {
			await new Promise((resolve) =>
				requestAnimationFrame(() =>
					requestAnimationFrame(() => requestAnimationFrame(resolve)),
				),
			);
		} else {
			await new Promise((resolve) => setTimeout(resolve, 50));
		}

		// 最小バナー表示維持時間 (チラつき防止を強化)
		const elapsed = Date.now() - startTime;
		if (elapsed < 800) {
			await new Promise((resolve) => setTimeout(resolve, 800 - elapsed));
		}
		if (!isCurrentLoad()) return;

		// アトミック反映完了後にバナー非表示化 (完全待機)
		(
			this.app as { syncMenuGhosts?: (scope?: number) => unknown }
		)?.syncMenuGhosts?.(0);
		try {
			await requestHideLoadingBanner();
		} catch (_e) {}
	}

	/** シェルごとの最後のバルーン (ユーザーがそのシェルで切り替えた履歴の代わり) */
	private shellBalloonHistory = new Map<string, string>();
	private shellBalloonHistoryLoaded = false;

	/**
	 * [標準と推奨の使い分け] シェル切り替え時のバルーン決定:
	 * シェルで切り替えた履歴 ＞ ゴーストの推奨 ＞ シェルの標準 ＞ ゴーストの標準
	 */
	private async applyBalloonForShellChange(
		prevShell: string,
		shellName: string,
	) {
		const ghostName = this.currentGhost?.name;
		if (!ghostName || !this.app?.setBalloonTheme) return;
		try {
			if (!this.shellBalloonHistoryLoaded) {
				this.shellBalloonHistoryLoaded = true;
				const saved = await getAppCacheValue<Record<string, string>>(
					"shell_balloon_history",
				);
				if (saved && typeof saved === "object") {
					for (const [k, v] of Object.entries(saved)) {
						if (typeof v === "string" && !this.shellBalloonHistory.has(k)) {
							this.shellBalloonHistory.set(k, v);
						}
					}
				}
			}
			const current = getProfileState("nanai_balloon_theme");
			if (current) {
				this.shellBalloonHistory.set(`${ghostName}/${prevShell}`, current);
				void setAppCacheValue(
					"shell_balloon_history",
					Object.fromEntries(this.shellBalloonHistory),
				);
			}
			const history = this.shellBalloonHistory.get(`${ghostName}/${shellName}`);
			const policy = history
				? null
				: await fetchBalloonPolicy(ghostName, shellName);
			const target = history ?? policy?.effective;
			if (target && target !== current) await this.app.setBalloonTheme(target);
		} catch (_e) {}
	}

	async clearExtraCharacterScopes() {
		const extraScopes = new Set<number>();
		if (this.currentSurfaces instanceof Map) {
			for (const scopeId of this.currentSurfaces.keys()) {
				if (scopeId >= 2) {
					extraScopes.add(scopeId);
				}
			}
		}
		if (
			typeof document !== "undefined" &&
			typeof document.querySelectorAll === "function"
		) {
			const slotEls = document.querySelectorAll<HTMLElement>(
				'.character-slot[id^="char-slot-"]',
			);
			for (const slotEl of slotEls) {
				const parsed = Number.parseInt(slotEl.id.replace("char-slot-", ""), 10);
				if (Number.isFinite(parsed) && parsed >= 2) {
					extraScopes.add(parsed);
					slotEl.remove();
				}
			}
		}
		for (const scopeId of extraScopes) {
			if (this.currentSurfaces instanceof Map) {
				this.currentSurfaces.delete(scopeId);
			}
			this.app?.surfaceManager?.setSurfaceId?.(-1, scopeId);
			try {
				(
					this.app as { hideBalloon?: (scope?: number) => unknown }
				)?.hideBalloon?.(scopeId);
			} catch (_e) {}
		}
		if (isTauriAvailable()) {
			await invoke("hide_extra_character_windows").catch(() => {});
		}
	}

	async selectShell(shellName: string) {
		const prevShell = this.currentShell || "";
		const isShellChanging = Boolean(
			this.currentGhost && prevShell && prevShell !== shellName,
		);
		const shellManagerApp = this.app as {
			surfaceManager?: {
				shellManifest?: { name?: string; directory?: string } | null;
			};
		};
		const toIdentityBefore = isShellChanging
			? resolveShellIdentity(this.currentGhost ?? undefined, shellName)
			: null;
		const fromIdentity = isShellChanging
			? resolveShellIdentity(this.currentGhost ?? undefined, prevShell)
			: null;

		if (isShellChanging && toIdentityBefore && fromIdentity) {
			await sendAndPlaySwitchEvent(
				this,
				"OnShellChanging",
				[toIdentityBefore.name, fromIdentity.name, toIdentityBefore.path],
				{ waitPlayback: true },
			);
		}

		this.currentShell = shellName;
		this.clearSurfaceAssetCache?.();
		if (this.currentGhost?.name) {
			try {
				setProfileState(`ghost_shell_${this.currentGhost.name}`, shellName);
			} catch (_e) {}
		}
		if (this.currentGhost) {
			try {
				await (
					this.app?.surfaceManager as
						| {
								loadSurfacesTxt?: (
									ghostPath: string,
									shellName?: string,
								) => Promise<unknown>;
						  }
						| undefined
				)?.loadSurfacesTxt?.(
					this.currentGhost.path || AppConfig.paths.defaultGhostDir,
					shellName,
				);
			} catch (_e) {}
			try {
				await this.loadSurfaceAsset(
					"load_surface_image",
					this.currentGhost.path || AppConfig.paths.defaultGhostDir,
					shellName,
					0,
				);
			} catch (_e) {}
			await this.updateSurface(0, 0);
			await this.updateSurface(10, 1);
			await applyShellDefaultAlignments(this.app);
			if (isShellChanging) {
				await this.applyBalloonForShellChange(prevShell, shellName);
				try {
					await (
						this as unknown as { sendSelfInfoNotify?: () => Promise<unknown> }
					).sendSelfInfoNotify?.();
				} catch (_e) {}
				const toIdentityAfter = resolveShellIdentity(
					this.currentGhost,
					shellName,
					shellManagerApp,
				);
				await sendAndPlaySwitchEvent(this, "OnShellChanged", [
					toIdentityAfter.name,
					this.currentGhost.name || "",
					toIdentityAfter.path,
				]);
			}
			(
				this.app as { syncMenuGhosts?: (scope?: number) => unknown }
			)?.syncMenuGhosts?.(0);
		}
	}

	getAi0ImagePath(): string | null {
		const assets = this.currentGhost?.assets;
		if (!assets) return null;
		const isDark =
			typeof window !== "undefined" &&
			typeof window.matchMedia === "function" &&
			window.matchMedia("(prefers-color-scheme: dark)").matches;
		if (isDark) {
			return assets.ai0_dark || assets.ai0 || null;
		}
		return assets.ai0 || assets.ai0_dark || null;
	}

	async openAigraph() {
		const ai0Path = this.getAi0ImagePath();
		if (ai0Path && typeof document !== "undefined") {
			const logoEl = document.querySelector<HTMLImageElement>(
				"#aigraph-logo, #aigraph-modal-content img",
			);
			if (logoEl) {
				logoEl.src = convertFileSrc(ai0Path);
			}
		}
		const modalManager = (
			this.app as { modalManager?: { show?: (id: string) => void } } | undefined
		)?.modalManager;
		modalManager?.show?.("aigraph-modal-content");
	}
}

Object.assign(GhostController.prototype, shioriNotifyMethods);
Object.assign(GhostController.prototype, ghostShioriMethods);
Object.assign(GhostController.prototype, ghostSurfaceMethods);
