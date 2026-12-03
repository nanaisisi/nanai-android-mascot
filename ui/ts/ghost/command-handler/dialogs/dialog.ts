/**
 * @file dialog.ts
 * @brief \![open,dialog,type,...] システムダイアログコマンドハンドラ
 */

import { dispatchBalloonDialogCommand } from "./bridge.js";

export async function handleOpenDialogCommand(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const dialogType = args[2] || "open";
	const dialogParams = args.slice(3);

	if (
		dispatchBalloonDialogCommand(handler, "openSystemDialog", [
			dialogType,
			dialogParams,
			handler.player?.currentScope,
		])
	) {
		return;
	}

	if (handler.app?.modalDialogController?.openSystemDialog) {
		return await handler.app.modalDialogController.openSystemDialog(
			dialogType,
			dialogParams,
			handler.player?.currentScope,
		);
	}
}
