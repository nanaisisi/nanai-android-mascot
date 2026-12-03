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
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
): boolean {
	if (!isTauriAvailable()) return false;
	if (!isNativeMultiWindow() && !isOverlayWindow()) return false;
	if (isSinglePageUi()) return false;
	// テスト等でインラインのバルーン要素が明示的に渡されている場合はローカルで処理する
	const scope = handler.player?.currentScope ?? 0;
	const inlineEl =
		scope === 1
			? handler.app?.elements?.keroBalloonText
			: handler.app?.elements?.balloonText;
	return !inlineEl;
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

	if (ensureVisible) {
		void invoke("show_balloon_window", {
			params: { scope_id: scope, is_sstp: false },
			scope_id: scope,
			scopeId: scope,
			is_sstp: false,
			isSstp: false,
		}).catch(() => {});
	}

	void emit(`balloon-dialog-command-${scope}`, {
		scopeId: scope,
		method,
		args,
	}).catch(() => {});
	return true;
}
