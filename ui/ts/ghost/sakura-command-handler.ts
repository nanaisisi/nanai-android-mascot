/**
 * @file sakura-command-handler.ts
 * @brief さくらスクリプトの \! 拡張コマンドおよび入力ボックス (\![open,inputbox]) ハンドラ
 */

import { initDefaultCommandHandlers } from "./command-handler/defaults.js";
import {
	closeCommunicateBox,
	openCommunicateBox,
} from "./command-handler/dialogs/communicatebox.js";
import { openInputBox } from "./command-handler/dialogs/inputbox.js";
import {
	closeTeachBox,
	openTeachBox,
} from "./command-handler/dialogs/teachbox.js";
import {
	expandSakuraScriptEnv,
	resetScriptScopeState,
	scriptLifetimeState,
} from "./command-handler/env.js";
import { handleJumpCommand } from "./command-handler/jump.js";
import {
	CommandHandlerMap,
	getCommandHandler,
	registerCommandHandler,
} from "./command-handler/registry.js";
import { clearAllScriptTimers } from "./command-handler/system.js";
import {
	handleWindowState,
	setAlignmentToDesktop,
} from "./command-handler/window.js";
import type {
	CommandAppExtensions,
	CommandHandlerApp,
	ModalDialogControllerLike,
	PlaybackControllerLike,
	SakuraScriptPlayer,
	SyncObjectManagerLike,
} from "./sakura-script.js";

export type {
	CommandAppExtensions,
	CommandHandlerApp,
	ModalDialogControllerLike,
	PlaybackControllerLike,
	SyncObjectManagerLike,
};

initDefaultCommandHandlers();

export class SakuraCommandHandler {
	player: SakuraScriptPlayer;
	app: CommandHandlerApp;
	teachForm: HTMLElement | null;
	communicateForm: HTMLElement | null;
	[key: string]: unknown;

	constructor(player: SakuraScriptPlayer) {
		this.player = player;
		this.app = player.app as CommandHandlerApp;
		this.teachForm = null;
		this.communicateForm = null;
		initDefaultCommandHandlers();
	}

	async runCommand(args: string[]) {
		const rawCmd = (args[0] ?? "").toLowerCase();
		const rawSub = (args[1] ?? "").toLowerCase();

		const handler = getCommandHandler(rawCmd, rawSub);
		if (handler) {
			await handler(this, args);
		} else {
			console.debug("未対応の \\! コマンド:", args);
		}
	}

	openInputBox(params: string[]) {
		openInputBox(this, params);
	}

	openTeachBox(params: string[] = [], options: unknown = {}) {
		openTeachBox(this, params, options as { notifyStart?: boolean });
	}

	closeTeachBox() {
		closeTeachBox(this);
	}

	openCommunicateBox(params: string[] = []) {
		openCommunicateBox(this, params);
	}

	closeCommunicateBox(notifyCancel: boolean = false) {
		closeCommunicateBox(this, notifyCancel);
	}

	async setAlignmentToDesktop(mode: string) {
		await setAlignmentToDesktop(this, mode);
	}

	async handleWindowState(state: string) {
		await handleWindowState(state);
	}

	async handleJump(target: string, args: string[] = []) {
		await handleJumpCommand(this, target, args);
	}

	expandEnv(script: string, options: unknown = {}) {
		return expandSakuraScriptEnv(script, {
			username: this.player?.app?.ghostController?.username,
			selfname: this.player?.app?.ghostController?.currentGhost?.name,
			lastghostname: this.player?.app?.ghostController?.lastGhostName,
			lastobjectname: this.player?.app?.ghostController?.lastObjectName,
			...(options as Record<string, unknown>),
		});
	}

	resetLifetimeState() {
		resetScriptScopeState();
		clearAllScriptTimers();
	}
}

export {
	CommandHandlerMap,
	clearAllScriptTimers,
	expandSakuraScriptEnv,
	getCommandHandler,
	initDefaultCommandHandlers,
	registerCommandHandler,
	resetScriptScopeState,
	scriptLifetimeState,
};
