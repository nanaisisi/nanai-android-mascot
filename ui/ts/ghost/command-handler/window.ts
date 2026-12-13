/**
 * @file window.ts
 * @brief ウィンドウ状態およびデスクトップ整列コマンドハンドラ
 */

import { setOsuwariPaused } from "../../surface/interaction/drag/osuwari-loop.js";
import { applyAlignmentSpecForScope } from "./system/desktop.js";

export async function handleWindowState(
	state: string,
	handler?: import("../sakura-command-handler.js").SakuraCommandHandler | null,
) {
	try {
		const g = globalThis as unknown as {
			__TAURI__?: {
				window?: {
					getCurrentWindow: () => {
						setAlwaysOnTop: (flag: boolean) => Promise<void>;
						minimize: () => Promise<void>;
						unminimize?: () => Promise<void>;
						show?: () => Promise<void>;
						outerSize: () => Promise<{ width: number; height: number }>;
						outerPosition: () => Promise<{ x: number; y: number }>;
						setPosition: (pos: unknown) => Promise<void>;
					};
					currentMonitor: () => Promise<{
						position: { x: number; y: number };
						size: { width: number; height: number };
					} | null>;
					PhysicalPosition: new (x: number, y: number) => unknown;
				};
			};
		};
		const api = g.__TAURI__?.window;
		if (!api) return;
		const win = api.getCurrentWindow();
		const lower = state.toLowerCase();
		const gc = handler?.app?.ghostController;
		if (lower === "stayontop") {
			await win.setAlwaysOnTop(true);
			if (handler?.app) {
				(handler.app as { alwaysOnTop?: boolean }).alwaysOnTop = true;
			}
		} else if (lower === "!stayontop") {
			await win.setAlwaysOnTop(false);
			if (handler?.app) {
				(handler.app as { alwaysOnTop?: boolean }).alwaysOnTop = false;
			}
		} else if (lower === "minimize") {
			setOsuwariPaused(true);
			await win.minimize();
			if (gc?.sendShioriEvent) {
				await gc.sendShioriEvent("OnWindowStateMinimize", []);
			}
		} else if (lower === "restore") {
			setOsuwariPaused(false);
			if (win.unminimize) {
				await win.unminimize();
			} else if (win.show) {
				await win.show();
			}
			if (gc?.sendShioriEvent) {
				await gc.sendShioriEvent("OnWindowStateRestore", []);
			}
		}
	} catch (e) {
		console.warn("windowstate 失敗:", e);
	}
}

export async function setAlignmentToDesktop(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	mode: string,
) {
	await applyAlignmentSpecForScope(handler, mode);
}
