/**
 * @file bridge.ts
 * @brief マルチウィンドウ / Android オーバーレイ環境向けバルーンダイアログコマンド転送ヘルパー
 */

import {
	emit,
	invoke,
	isNativeMultiWindow,
	isOverlayWindow,
	isSinglePageUi,
	isTauriAvailable,
} from "../../../core/tauri-helper.js";

export type BalloonDialogMethod =
	| "openInputBox"
	| "openPasswordInput"
	| "openTextAreaBox"
	| "openSliderInput"
	| "openDateInput"
	| "openTimeInput"
	| "openIpInput"
	| "openTeachBox"
	| "openCommunicateBox"
	| "openSystemDialog"
	| "closeInputBox"
	| "closeTextAreaBox"
	| "closeTeachBox"
	| "closeCommunicateBox"
	| "closeDialog"
	| "closeAll";

export function shouldDelegateDialogToBalloonWindow(
	_handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
): boolean {
	if (!isTauriAvailable()) return false;
	if (!isNativeMultiWindow() && !isOverlayWindow()) return false;
	if (isSinglePageUi()) return false;
	return true;
}

const INPUTBOX_WINDOW_METHODS = new Set<BalloonDialogMethod>([
	"openInputBox",
	"openPasswordInput",
	"openTextAreaBox",
	"openSliderInput",
	"openDateInput",
	"openTimeInput",
	"openIpInput",
	"openTeachBox",
	"openCommunicateBox",
	"closeInputBox",
	"closeTextAreaBox",
	"closeTeachBox",
	"closeCommunicateBox",
	"closeAll",
]);

function shouldUseDedicatedInputBoxWindow(
	method: BalloonDialogMethod,
): boolean {
	return (
		isNativeMultiWindow() &&
		!isOverlayWindow() &&
		INPUTBOX_WINDOW_METHODS.has(method)
	);
}

const scopeDispatchChains = new Map<number, Promise<void>>();

export function waitForBalloonDialogDispatch(scope = 0): Promise<void> {
	return scopeDispatchChains.get(scope) ?? Promise.resolve();
}

export function dispatchBalloonDialogCommand(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	method: BalloonDialogMethod,
	args: unknown[],
	options: { ensureVisible?: boolean } = {},
): boolean {
	if (!shouldDelegateDialogToBalloonWindow(handler)) {
		return false;
	}
	const scope = handler.player?.currentScope ?? 0;
	const { ensureVisible = true } = options;
	const theme =
		(handler.app as { currentBalloonTheme?: string } | null | undefined)
			?.currentBalloonTheme || "default";

	const prev = scopeDispatchChains.get(scope) ?? Promise.resolve();
	const next = prev.then(async () => {
		if (shouldUseDedicatedInputBoxWindow(method)) {
			const payload = {
				scopeId: scope,
				method,
				args,
				theme,
			};
			if (ensureVisible) {
				await invoke("show_inputbox_window", {
					payload,
					scope_id: scope,
					scopeId: scope,
				}).catch(() => {});
			} else {
				await emit("inputbox-command", payload).catch(() => {});
				if (method === "closeAll") {
					await invoke("hide_inputbox_window").catch(() => {});
				}
			}
			return;
		}

		if (ensureVisible) {
			await invoke("show_balloon_window", {
				params: { scope_id: scope, is_sstp: false },
				scope_id: scope,
				scopeId: scope,
				is_sstp: false,
				isSstp: false,
			}).catch(() => {});
		}
		await emit(`balloon-dialog-command-${scope}`, {
			scopeId: scope,
			method,
			args,
		}).catch(() => {});
	});
	scopeDispatchChains.set(scope, next);
	return true;
}
