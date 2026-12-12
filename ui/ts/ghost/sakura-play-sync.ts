/**
 * @file sakura-play-sync.ts
 * @brief さくらスクリプト再生時の独立バルーンウィンドウ同期ヘルパー
 */

import type { NanaiAndroidMascotApp } from "../../main.js";
import {
	emit,
	invoke,
	isNativeMultiWindow,
	isTauriAvailable,
} from "../core/tauri-helper.js";
import type { SakuraScriptPlayer } from "./sakura-script.js";

export interface SakuraPlaybackTarget {
	currentScope: number;
}

type PlayTarget = SakuraScriptPlayer | SakuraPlaybackTarget;

export function createBalloonSyncManager(
	player: PlayTarget,
	app: NanaiAndroidMascotApp,
	sakuraText: HTMLElement | null | undefined,
	keroText: HTMLElement | null | undefined,
) {
	const syncPendingScopes = new Set<number>();
	let syncQueued = false;

	const flushDesktopBalloon = () => {
		syncQueued = false;
		if (syncPendingScopes.size > 0 && isTauriAvailable()) {
			for (const sc of syncPendingScopes) {
				const htmlContent = (sc === 1 ? keroText : sakuraText)?.innerHTML || "";
				const balloonId =
					(
						player as unknown as {
							scopeBalloonIds?: Map<number, number>;
						}
					)?.scopeBalloonIds?.get(sc) ?? null;
				if (isNativeMultiWindow() && htmlContent.trim().length > 0) {
					const activeTheme = app.currentBalloonTheme || "default";
					void invoke("show_balloon_window", {
						params: {
							scopeId: sc,
							theme: activeTheme,
							html: htmlContent,
							balloonId,
						},
						scope_id: sc,
						scopeId: sc,
						theme: activeTheme,
						html: htmlContent,
						balloonId,
					}).catch(() => {});
				}
				const marker =
					(
						player as unknown as {
							getBalloonMarker?: (scope: number) => string;
						}
					)?.getBalloonMarker?.(sc) ?? "";
				void emit(`update-balloon-content-${sc}`, {
					html: htmlContent,
					theme: app.currentBalloonTheme || "default",
					balloonId,
					marker,
				});
			}
			syncPendingScopes.clear();
		}
	};

	const scheduleDesktopBalloonSync = (
		immediate: boolean = false,
		targetScope?: number | null,
	) => {
		if (!isTauriAvailable()) return;
		const sc = targetScope ?? player.currentScope;
		syncPendingScopes.add(sc);
		if (immediate) {
			flushDesktopBalloon();
			return;
		}
		if (!syncQueued) {
			syncQueued = true;
			queueMicrotask(flushDesktopBalloon);
		}
	};

	return {
		flushDesktopBalloon,
		scheduleDesktopBalloonSync,
	};
}
