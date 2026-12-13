/**
 * @file ghost-shiori.ts
 * @brief GhostController 向け SHIORI 初期化・イベント送受信・タイマー管理ロジック
 */

import {
	flushProfileToBackendNow,
	getProfileState,
	setProfileState,
} from "../core/app-settings.js";
import { recordScriptLog } from "../core/diagnostics/script-log.js";
import { requestHideLoadingBanner } from "../core/events/ui-bridge.js";
import { frontendLog, invoke, isTauriAvailable } from "../core/tauri-helper.js";
import { SakuraScriptPlayer } from "./sakura-script.js";
import { fromRustResponse } from "./shiori/shiori-protocol.js";

export interface GhostShioriContext {
	sendShioriEvent: (event: string, refs?: unknown[]) => Promise<unknown>;
	sendBootNotifyEvents?: () => Promise<unknown>;
	startSecondChangeTimer: () => void;
	stopSecondChangeTimer: () => void;
	_previousGhostName?: string;
	_previousGhostInfo?: {
		name: string;
		sakuraName: string;
		path: string;
	};
	_lastGhostChangingScript?: string;
	currentShell?: string;
	uptimeSeconds?: number;
	_secondTimerId?: ReturnType<typeof setInterval> | null;
	_secondSending?: boolean;
	currentGhost?: { name?: string; path?: string };
	app?: {
		playSakuraScript?: (script: string) => void;
		availablePlugins?: Array<{ name?: string }>;
		sakuraPlayer?: {
			isPlaying?: boolean;
			setShioriMarker?: (marker: string) => void;
		};
		[key: string]: unknown;
	};
	[key: string]: unknown;
}

export const ghostShioriMethods = {
	async initializeGhostSHIORI(
		this: GhostShioriContext,
		ghost: { name?: string; path?: string },
		readinessGatePromise: Promise<unknown> | null = null,
		isCurrentLoad: () => boolean = () => true,
	) {
		if (!isTauriAvailable()) return;
		try {
			frontendLog(`👻 [Init step 1] invoking load_ghost for: ${ghost?.name}`);
			await invoke("load_ghost", {
				ghostName: ghost?.name,
				ghostPath: ghost?.path,
			});
			if (!isCurrentLoad()) return;
			frontendLog(
				`👻 [Init step 2] load_ghost completed, hiding loading banner`,
			);

			if (typeof this.sendBootNotifyEvents === "function") {
				try {
					await this.sendBootNotifyEvents();
				} catch (e) {
					frontendLog(`⚠️ sendBootNotifyEvents error: ${e}`, "warn");
				}
				if (!isCurrentLoad()) return;
			}

			try {
				await requestHideLoadingBanner();
			} catch (e) {
				frontendLog(`⚠️ hide_loading_banner_window error: ${e}`, "warn");
			}
			if (!isCurrentLoad()) return;

			frontendLog(`👻 [Init step 3] waiting for readinessGatePromise...`);
			if (readinessGatePromise) {
				await readinessGatePromise;
			}
			if (!isCurrentLoad()) return;
			frontendLog(
				`👻 [Init step 4] readinessGatePromise passed, sending OnBoot/OnGhostChanged`,
			);

			try {
				type ShioriResponse = {
					status?: number;
					value?: string;
					headers?: { value?: string };
				} | null;
				const prevGhostInfo = this._previousGhostInfo;
				const prevGhost = prevGhostInfo?.name || this._previousGhostName || "";
				let bootRes: ShioriResponse = null;
				const ghostKey = `ghost_first_boot_${ghost?.name || "default"}`;
				let isFirstBoot = false;
				try {
					isFirstBoot = !getProfileState(ghostKey);
				} catch (_) {}

				if (prevGhost && prevGhost !== ghost?.name) {
					frontendLog(`👻 [Init step 4a] sending OnGhostChanged`);
					const prevSakuraName = prevGhostInfo?.sakuraName || prevGhost;
					const prevChangingScript = this._lastGhostChangingScript || "";
					const prevPath = prevGhostInfo?.path || "";
					const nextShellName = this.currentShell || "master";
					const res = await this.sendShioriEvent("OnGhostChanged", [
						prevSakuraName,
						prevChangingScript,
						prevGhost,
						prevPath,
						"",
						"",
						"",
						nextShellName,
					]);
					this._lastGhostChangingScript = "";
					bootRes = res as ShioriResponse;
				} else if (isFirstBoot) {
					frontendLog(`👻 [Init step 4a] sending OnFirstBoot (UKADOC Spec)`);
					const vanishCount = String(
						(ghost as unknown as { vanishCount?: string })?.vanishCount ?? "0",
					);
					const res = await this.sendShioriEvent("OnFirstBoot", [vanishCount]);
					bootRes = res as ShioriResponse;
					try {
						setProfileState(ghostKey, "done");
						void flushProfileToBackendNow(
							this.app as Parameters<typeof flushProfileToBackendNow>[0],
						);
					} catch (_) {}
				}

				// UKADOC OnFirstBoot.md 規格: スクリプトが返されなかった (204) 場合、続けて OnBoot を発生させる
				if (!bootRes || bootRes.status === 204 || !bootRes.value) {
					frontendLog(`👻 [Init step 4b] sending OnBoot (Fallback on 204)`);
					const res = await this.sendShioriEvent("OnBoot");
					bootRes = res as ShioriResponse;
				}
				this._previousGhostName = ghost?.name;
				const statusCode = Number(
					(bootRes as unknown as Record<string, unknown>)?.status ?? 0,
				);
				const scriptText =
					bootRes?.value ||
					bootRes?.headers?.value ||
					(typeof bootRes === "string" ? bootRes : "");
				frontendLog(
					`👻 [Init step 5 DEBUG] bootRes: ${JSON.stringify(bootRes)}, status: ${statusCode}, textLength: ${scriptText?.length}`,
				);
				if (
					(statusCode === 200 || statusCode === 204 || scriptText.length > 0) &&
					scriptText
				) {
					frontendLog(
						`👻 [Init step 5.5] attempting to play SakuraScript, length: ${scriptText.length}`,
					);
					const appInst =
						this.app ||
						(
							globalThis as {
								mascotApp?: GhostShioriContext;
							}
						).mascotApp ||
						(
							window as {
								app?: GhostShioriContext;
							}
						).app ||
						this;
					if (typeof appInst?.playSakuraScript === "function") {
						appInst.playSakuraScript(scriptText);
					} else {
						try {
							const bootMarker =
								typeof (bootRes as { marker?: unknown })?.marker === "string"
									? ((bootRes as { marker?: string }).marker ?? "")
									: typeof (bootRes as { headers?: { marker?: unknown } })
												?.headers?.marker === "string"
										? ((bootRes as { headers?: { marker?: string } }).headers
												?.marker ?? "")
										: "";
							const player = new SakuraScriptPlayer("", appInst);
							player.setShioriMarker(bootMarker);
							player.play(scriptText);
							appInst.sakuraPlayer = player;
							frontendLog(
								"✨ [GhostShiori] SakuraScriptPlayer fallback successfully played script",
							);
						} catch (e) {
							frontendLog(
								`❌ [GhostShiori] Failed to play SakuraScript via fallback: ${e}`,
								"error",
							);
						}
					}
				}
				if (this.app?.availablePlugins && isTauriAvailable()) {
					for (const plugin of this.app.availablePlugins) {
						invoke("execute_plugin_event", {
							request: {
								pluginName: plugin.name,
								eventId: "OnGhostBoot",
								references: [ghost?.name],
							},
						}).catch(() => {});
					}
				}
			} catch (error) {
				frontendLog(
					`❌ [Init step 4/5 error] SHIORI event/script error: ${error}`,
					"error",
				);
			}

			this.startSecondChangeTimer();
			frontendLog(
				`✅ [Init step 6] initializeGhostSHIORI finished successfully`,
			);
		} catch (error) {
			frontendLog(
				`❌ [Init outer error] SHIORI初期化エラー: ${error}`,
				"error",
			);
			if (isCurrentLoad()) {
				requestHideLoadingBanner().catch(() => {});
			}
		}
	},

	startSecondChangeTimer(this: GhostShioriContext) {
		this.stopSecondChangeTimer();
		this.uptimeSeconds = 0;

		this._secondTimerId = setInterval(async () => {
			if (this._secondSending) return;
			this._secondSending = true;
			this.uptimeSeconds = (this.uptimeSeconds || 0) + 1;
			const isSpeaking = this.app?.sakuraPlayer?.isPlaying ? 1 : 0;
			const isMinimized = 0;
			const cantTalk = isSpeaking;

			try {
				if ((this.uptimeSeconds || 0) % 60 === 0) {
					void this.sendShioriEvent("OnMinuteChange", [
						Math.floor((this.uptimeSeconds || 0) / 60),
						0,
						0,
						isMinimized,
						cantTalk,
					]);
				}
				void this.sendShioriEvent("OnSecondChange", [
					this.uptimeSeconds,
					0,
					0,
					isMinimized,
					cantTalk,
				]);
			} catch (_e) {
			} finally {
				this._secondSending = false;
			}
		}, 1000);
	},

	stopSecondChangeTimer(this: GhostShioriContext) {
		if (this._secondTimerId) {
			clearInterval(this._secondTimerId);
			this._secondTimerId = null;
		}
		this._secondSending = false;
	},

	async sendShioriEvent(
		this: GhostShioriContext,
		eventId: string,
		references: unknown[] = [],
	) {
		if (!isTauriAvailable()) {
			return undefined;
		}
		try {
			const ghostName = this.currentGhost?.name || "";
			let rawRes: unknown = null;
			try {
				rawRes = await invoke("send_shiori_event_typed", {
					event: eventId,
					references: references.map(String),
					ghost_name: ghostName,
				});
			} catch (e1) {
				console.warn(
					"⚠️ send_shiori_event_typed failed, trying send_shiori_event:",
					e1,
				);
				try {
					rawRes = await invoke("send_shiori_event", {
						params: {
							event: eventId,
							references: references.map(String),
							ghost_id: ghostName || undefined,
						},
					});
				} catch (e2) {
					console.error("❌ send_shiori_event also failed:", e2);
				}
			}
			const parsed = fromRustResponse(rawRes as Record<string, unknown>);
			const statusNum = parsed?.status ?? 0;
			const statusText = parsed?.status ?? "unknown";
			const valueText = typeof parsed?.value === "string" ? parsed.value : "";
			if (statusNum === 200 || valueText.trim().length > 0) {
				const markerText =
					typeof parsed?.marker === "string"
						? parsed.marker
						: typeof parsed?.headers?.marker === "string"
							? parsed.headers.marker
							: "";
				this.app?.sakuraPlayer?.setShioriMarker?.(markerText);
			}
			if (statusNum >= 400) {
				recordScriptLog(
					"error",
					`${eventId} [${statusText}]`,
					valueText ||
						(references.length > 0
							? `refs=${references.map(String).join(", ")}`
							: ""),
					ghostName,
				);
			} else if (valueText.trim().length > 0) {
				recordScriptLog(
					"shiori",
					`${eventId} [${statusText}]`,
					valueText,
					ghostName,
				);
			}
			return parsed;
		} catch (err) {
			console.warn(`⚠️ SHIORIイベント送信失敗 (${eventId}):`, err);
			recordScriptLog("error", `SHIORI失敗: ${eventId}`, String(err));
			return undefined;
		}
	},

	async requestShioriResource(
		this: GhostShioriContext,
		resource: string,
		defaultVal = "",
	): Promise<string> {
		if (!isTauriAvailable() || !resource) {
			return defaultVal;
		}
		try {
			const ghostName = this.currentGhost?.name || undefined;
			const request = [
				"GET SHIORI/3.0",
				"Sender: NAM",
				"Charset: UTF-8",
				`ID: ${resource}`,
				"",
				"",
			].join("\r\n");
			const rawRes = await invoke<Record<string, unknown> | string>(
				"send_shiori_request",
				{
					request,
					ghostId: ghostName,
				},
			);
			const parsed =
				typeof rawRes === "object" && rawRes !== null
					? fromRustResponse(rawRes)
					: null;
			const val = typeof parsed?.value === "string" ? parsed.value.trim() : "";
			return val || defaultVal;
		} catch (_err) {
			return defaultVal;
		}
	},

	async sendTeachInput(this: GhostShioriContext, input: string) {
		const resObj = await this.sendShioriEvent("OnTeach", [input]);
		const res = resObj as {
			status?: number;
			value?: string;
			headers?: { value?: string };
		} | null;
		if (res?.status === 200 && res?.value) {
			this.app?.playSakuraScript?.(res.value);
		} else if (res?.status === 311 || res?.status === 312) {
			const adviceResObj = await this.sendShioriEvent("OnAdvice", [
				input,
				res?.value || "",
			]);
			const adviceRes = adviceResObj as {
				status?: number;
				value?: string;
			} | null;
			if (adviceRes?.status === 200 && adviceRes?.value) {
				this.app?.playSakuraScript?.(adviceRes.value);
			}
		}
		return resObj;
	},

	triggerRandomTalk(this: GhostShioriContext) {
		this.sendShioriEvent("OnRandomTalk")
			.then((resObj: unknown) => {
				const res = resObj as {
					status?: number;
					value?: string;
				} | null;
				if (res?.status === 200 && res?.value) {
					this.app?.playSakuraScript?.(res.value);
				}
			})
			.catch(() => {});
	},
};
