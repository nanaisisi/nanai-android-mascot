import {
	type BalloonAlignmentStateInstance,
	setScriptBalloonAlign,
	setScriptBalloonMoveLock,
} from "../../../core/actions/balloon-descript/layout/alignment.js";
import { emit } from "../../../core/tauri-helper.js";
import {
	handleCallCommand,
	handleChangeCommand,
	handleEmbedCommand,
	handleNotifyOtherCommand,
	handleRaiseCommand,
	handleRaiseOtherCommand,
	handleVanishByMyself,
} from "../ghost.js";
import { handleJumpCommand } from "../jump.js";
import {
	handleQuickSection,
	handleResetSyncObject,
	handleSetBalloonTimeout,
	handleSetBalloonWait,
	handleSetChoiceTimeout,
	handleSetSyncObject,
	handleWaitSyncObject,
} from "../playback.js";
import { registerCommandHandler } from "../registry.js";
import { handleAnimCommand, handleBindCommand } from "../surface.js";

export function registerGhostCommandHandlers() {
	registerCommandHandler("jump", async (handler, args) => {
		await handleJumpCommand(handler, args[1], args.slice(2));
	});

	registerCommandHandler("raise", async (handler, args) => {
		await handleRaiseCommand(handler, args);
	});

	registerCommandHandler("raiseother", async (handler, args) => {
		await handleRaiseOtherCommand(handler, args);
	});

	registerCommandHandler("notifyother", async (handler, args) => {
		await handleNotifyOtherCommand(handler, args);
	});

	registerCommandHandler("embed", async (handler, args) => {
		await handleEmbedCommand(handler, args);
	});

	registerCommandHandler("change", async (handler, args) => {
		await handleChangeCommand(handler, args);
	});

	registerCommandHandler("call", async (handler, args) => {
		await handleCallCommand(handler, args);
	});

	registerCommandHandler("vanishbymyself", async (handler, args) => {
		await handleVanishByMyself(handler, args);
	});

	registerCommandHandler("bind", async (handler, args) => {
		await handleBindCommand(handler, args, true);
	});

	registerCommandHandler("bind-noevent", async (handler, args) => {
		await handleBindCommand(handler, args, false);
	});

	registerCommandHandler("open:dressupexplorer", async (handler, _args) => {
		handler.app.toggleMenu?.();
	});

	registerCommandHandler("anim", async (handler, args) => {
		await handleAnimCommand(handler, args);
	});

	registerCommandHandler("setchoicetimeout", async (handler, args) => {
		handleSetChoiceTimeout(handler, args);
	});
	registerCommandHandler("set:choicetimeout", async (handler, args) => {
		handleSetChoiceTimeout(handler, args);
	});

	registerCommandHandler("setballoontimeout", async (handler, args) => {
		handleSetBalloonTimeout(handler, args);
	});
	registerCommandHandler("set:balloontimeout", async (handler, args) => {
		handleSetBalloonTimeout(handler, args);
	});

	registerCommandHandler("setballoonwait", async (handler, args) => {
		handleSetBalloonWait(handler, args);
	});
	registerCommandHandler("set:balloonwait", async (handler, args) => {
		handleSetBalloonWait(handler, args);
	});

	const applyBalloonMarkerTag = (
		handler: Parameters<Parameters<typeof registerCommandHandler>[1]>[0],
		text: string,
	) => {
		const sp = handler.app?.sakuraPlayer as
			| {
					currentScope?: number;
					setTagBalloonMarker?: (scope: number, marker: string) => void;
			  }
			| undefined;
		const scope = typeof sp?.currentScope === "number" ? sp.currentScope : 0;
		sp?.setTagBalloonMarker?.(scope, text);
	};
	registerCommandHandler("setballoonmarker", async (handler, args) => {
		applyBalloonMarkerTag(handler, args[0] ?? "");
	});
	registerCommandHandler("set:balloonmarker", async (handler, args) => {
		applyBalloonMarkerTag(handler, args[0] ?? "");
	});
	registerCommandHandler("setballoon", async (handler, args) => {
		if (args[0] === "balloonmarker") {
			applyBalloonMarkerTag(handler, args[1] ?? "");
		}
	});

	registerCommandHandler("setsyncobject", async (handler, args) => {
		handleSetSyncObject(handler, args);
	});
	registerCommandHandler("set:syncobject", async (handler, args) => {
		handleSetSyncObject(handler, args);
	});

	registerCommandHandler("resetsyncobject", async (handler, args) => {
		handleResetSyncObject(handler, args);
	});
	registerCommandHandler("reset:syncobject", async (handler, args) => {
		handleResetSyncObject(handler, args);
	});

	registerCommandHandler("waitsyncobject", async (handler, args) => {
		await handleWaitSyncObject(handler, args);
	});
	registerCommandHandler("wait:syncobject", async (handler, args) => {
		await handleWaitSyncObject(handler, args);
	});

	registerCommandHandler("quicksection", async (handler, args) => {
		handleQuickSection(handler, args);
	});

	// SSP 2.9.53: \![set,balloonalign,...] / \![lock,balloonmove] / \![unlock,balloonmove]
	const applyBalloonAlignTag = (
		handler: Parameters<Parameters<typeof registerCommandHandler>[1]>[0],
		alignArg: string | undefined,
	) => {
		const root =
			typeof document !== "undefined" ? document.documentElement : null;
		const appState = handler.app as unknown as BalloonAlignmentStateInstance;
		if (root) {
			setScriptBalloonAlign(root, appState, alignArg);
		} else {
			const cleaned = String(alignArg ?? "")
				.trim()
				.toLowerCase();
			appState.scriptBalloonAlignment =
				!cleaned || cleaned === "default" ? undefined : cleaned;
			appState.balloonAlignment =
				appState.scriptBalloonAlignment ?? appState.descriptBalloonAlignment;
		}
		void emit("balloon-state-override", {
			scopeId: handler.player?.currentScope ?? 0,
			scriptBalloonAlignment: appState.scriptBalloonAlignment ?? null,
		});
	};

	const applyBalloonMoveLockTag = (
		handler: Parameters<Parameters<typeof registerCommandHandler>[1]>[0],
		locked: boolean,
	) => {
		const root =
			typeof document !== "undefined" ? document.documentElement : null;
		const appState = handler.app as unknown as BalloonAlignmentStateInstance;
		if (root) {
			setScriptBalloonMoveLock(root, appState, locked);
		} else {
			appState.scriptBalloonMoveLocked = Boolean(locked);
			appState.balloonDontMove = Boolean(
				appState.descriptBalloonDontMove || appState.scriptBalloonMoveLocked,
			);
		}
		void emit("balloon-state-override", {
			scopeId: handler.player?.currentScope ?? 0,
			scriptBalloonMoveLocked: Boolean(locked),
		});
	};

	registerCommandHandler("set:balloonalign", async (handler, args) => {
		applyBalloonAlignTag(handler, args[2]);
	});
	registerCommandHandler("setballoonalign", async (handler, args) => {
		applyBalloonAlignTag(handler, args[1] ?? args[0]);
	});
	registerCommandHandler("lock:balloonmove", async (handler, _args) => {
		applyBalloonMoveLockTag(handler, true);
	});
	registerCommandHandler("lockballoonmove", async (handler, _args) => {
		applyBalloonMoveLockTag(handler, true);
	});
	registerCommandHandler("unlock:balloonmove", async (handler, _args) => {
		applyBalloonMoveLockTag(handler, false);
	});
	registerCommandHandler("unlockballoonmove", async (handler, _args) => {
		applyBalloonMoveLockTag(handler, false);
	});
}
