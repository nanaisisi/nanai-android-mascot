/**
 * @file ghost.ts
 * @brief ゴースト操作・イベント送信コマンド (\![raise,...], \![change,ghost,...], \![call,ghost,...])
 */

import { resetAllAlignmentsOnShellChange } from "./system/desktop.js";

export async function handleRaiseCommand(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const eventName = args[1];
	if (eventName) {
		await handler.app.ghostController?.sendShioriEvent?.(
			eventName,
			args.slice(2),
		);
	}
}

export async function handleChangeCommand(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const target = (args[1] ?? "").toLowerCase();
	const name = args[2] ?? "";
	const options = args.slice(3);
	const gc = handler.app.ghostController;

	if (target === "ghost" && name) {
		const shouldRaiseEvent = options.some(
			(opt) => opt.toLowerCase() === "--option=raise-event",
		);
		const fromGhost = gc?.currentGhost?.name ?? "";
		if (shouldRaiseEvent && gc?.sendGhostChanging) {
			await gc.sendGhostChanging(name, fromGhost, "manual");
		} else if (shouldRaiseEvent && gc?.sendShioriEvent) {
			await gc.sendShioriEvent("OnGhostChanging", [name, "manual", fromGhost]);
		}
		const selectFn =
			gc?.selectGhost ||
			(gc as { switchGhost?: (name: string) => Promise<unknown> })?.switchGhost;
		if (selectFn) {
			await selectFn.call(gc, name);
		}
		if (shouldRaiseEvent && gc?.sendGhostChanged) {
			await gc.sendGhostChanged(name, fromGhost);
		} else if (shouldRaiseEvent && gc?.sendShioriEvent) {
			await gc.sendShioriEvent("OnGhostChanged", [name, fromGhost]);
		}
	} else if (target === "shell" && name) {
		const shouldRaiseEvent = options.some(
			(opt) => opt.toLowerCase() === "--option=raise-event",
		);
		const fromShell = gc?.currentShell ?? "";
		if (shouldRaiseEvent && gc?.sendShellChanging) {
			await gc.sendShellChanging(name, fromShell);
		} else if (shouldRaiseEvent && gc?.sendShioriEvent) {
			await gc.sendShioriEvent("OnShellChanging", [name, fromShell]);
		}
		if (gc?.selectShell) {
			await gc.selectShell(name);
		}
		if (shouldRaiseEvent && gc?.sendShellChanged) {
			await gc.sendShellChanged(name, fromShell);
		} else if (shouldRaiseEvent && gc?.sendShioriEvent) {
			await gc.sendShioriEvent("OnShellChanged", [name, fromShell]);
		}
	} else if (target === "balloon" && name) {
		if (handler.app.setBalloonTheme) {
			await (
				handler.app.setBalloonTheme as (
					theme: string,
					options?: { notifyShiori?: boolean },
				) => Promise<unknown>
			)(name, { notifyShiori: false });
		}
		if (gc?.sendShioriEvent) {
			await gc.sendShioriEvent("OnBalloonChange", [name, ""]);
		}
	}
}

export async function handleVanishByMyself(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	_args: string[],
) {
	console.log("👻 Vanish by myself requested");
	resetAllAlignmentsOnShellChange();
	const gc = handler.app.ghostController;
	if (gc?.sendShioriEvent) {
		try {
			await gc.sendShioriEvent("OnVanishSelected", []);
		} catch (e) {
			console.warn("OnVanishSelected event failed:", e);
		}
	}
	if (handler.app.closeApp) {
		await handler.app.closeApp();
	} else if (gc?.closeGhost) {
		await gc.closeGhost();
	}
}

export async function handleCallCommand(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const [target, name] = args.slice(1);
	if (target === "ghost" && name) {
		await handler.app.ghostController?.callGhost?.(name);
	}
}

export async function handleRaiseOtherCommand(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const ghostName = args[1];
	const eventName = args[2];
	const references = args.slice(3);
	if (!ghostName || !eventName) return;

	const playerApp = (
		handler.player as unknown as {
			app?: { ghostController?: import("../ghost.js").GhostController };
		}
	)?.app;
	const gc = handler.app?.ghostController ?? playerApp?.ghostController;
	if (gc?.sendRaiseOther) {
		await gc.sendRaiseOther(ghostName, eventName, references);
	} else if (gc?.sendShioriEvent) {
		await gc.sendShioriEvent("OnRaiseOther", [
			ghostName,
			eventName,
			...references,
		]);
	}
}

export async function handleNotifyOtherCommand(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const ghostName = args[1];
	const eventName = args[2];
	const references = args.slice(3);
	if (!ghostName || !eventName) return;

	const playerApp = (
		handler.player as unknown as {
			app?: { ghostController?: import("../ghost.js").GhostController };
		}
	)?.app;
	const gc = handler.app?.ghostController ?? playerApp?.ghostController;
	if (gc?.sendNotifyOther) {
		await gc.sendNotifyOther(ghostName, eventName, references);
	} else if (gc?.sendShioriNotify) {
		await gc.sendShioriNotify("OnNotifyOther", [
			ghostName,
			eventName,
			...references,
		]);
	} else if (gc?.sendShioriEvent) {
		await gc.sendShioriEvent("OnNotifyOther", [
			ghostName,
			eventName,
			...references,
		]);
	}
}

export async function handleEmbedCommand(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const eventName = args[1];
	if (!eventName) return;
	const references = args.slice(2);
	const gc = handler.app.ghostController;
	if (gc?.sendShioriEvent) {
		const res: unknown = await gc.sendShioriEvent(eventName, references);
		const embeddedScript = (res as { response?: { value?: string } })?.response
			?.value;
		const player = handler.player as
			| { playScript?: (script: string) => Promise<unknown> }
			| undefined;
		if (embeddedScript && player?.playScript) {
			await player.playScript(embeddedScript);
		}
	}
}
