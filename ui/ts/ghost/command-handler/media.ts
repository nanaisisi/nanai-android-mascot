/**
 * @file media.ts
 * @brief 壁紙設定・アーカイブ生成・ネットワーク処理・ファイル実行等のメディア/システム操作コマンド
 */

import { invoke, isTauriAvailable, listen } from "../../core/tauri-helper.js";

export async function handleSetWallpaper(
	_handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const [filename, option] = args.slice(1);
	console.log(`🖼️ Wallpaper set: ${filename} (option: ${option})`);
}

export async function handleSaveWallpaper(
	_handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	_args: string[],
) {
	console.log("🖼️ Wallpaper savewallpaper executed");
}

export async function handleRestoreWallpaper(
	_handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	_args: string[],
) {
	console.log("🖼️ Wallpaper restorewallpaper executed");
}

export async function handleCancelNetworkService(
	_handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const [service, target] = args.slice(1);
	console.log(`🛑 Network service cancel: ${service} (${target})`);
}

export async function handleCloseNetworkService(
	_handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const [service, target] = args.slice(1);
	console.log(`🛑 Network service close: ${service} (${target})`);
}

export async function handleFileWatchCommand(
	_handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
	isCancel: boolean = false,
) {
	const path = args.slice(1).join(",") || args[0] || "";
	console.log(`👁️ File watch ${isCancel ? "cancel" : "execute"}: path=${path}`);
	if (isTauriAvailable()) {
		try {
			await invoke(isCancel ? "cancel_file_watch" : "execute_file_watch", {
				path,
			});
		} catch (err) {
			console.warn("File watch operation failed:", err);
		}
	}
}

export async function handleEmptyRecycleBin(
	_handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	_args: string[],
) {
	console.log("🗑️ Empty recycle bin requested");
	if (isTauriAvailable()) {
		try {
			await invoke("empty_recycle_bin");
		} catch (err) {
			console.warn("empty_recycle_bin failed:", err);
		}
	}
}

export async function handlePingCommand(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const host = args[1] ?? args[0] ?? "";
	console.log(`📡 Ping requested: host=${host}`);
	if (isTauriAvailable()) {
		try {
			const res = await invoke("execute_ping", { host });
			if (handler?.app?.ghostController?.sendShioriEvent) {
				await handler.app.ghostController.sendShioriEvent("OnPingComplete", [
					host,
					String(res ?? ""),
				]);
			}
		} catch (err) {
			console.warn("Ping failed:", err);
			if (handler?.app?.ghostController?.sendShioriEvent) {
				await handler.app.ghostController.sendShioriEvent("OnPingFailure", [
					host,
					String(err),
				]);
			}
		}
	}
}

export async function handleNslookupCommand(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const host = args[1] ?? args[0] ?? "";
	console.log(`🔍 Nslookup requested: host=${host}`);
	if (isTauriAvailable()) {
		try {
			const res = await invoke("execute_nslookup", { host });
			if (handler?.app?.ghostController?.sendShioriEvent) {
				await handler.app.ghostController.sendShioriEvent(
					"OnNslookupComplete",
					[host, String(res ?? "")],
				);
			}
		} catch (err) {
			console.warn("Nslookup failed:", err);
			if (handler?.app?.ghostController?.sendShioriEvent) {
				await handler.app.ghostController.sendShioriEvent("OnNslookupFailure", [
					host,
					String(err),
				]);
			}
		}
	}
}

export async function handleScheduleAddCommand(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const rawArgs = args[0]?.toLowerCase().includes("schedule")
		? args.slice(1)
		: args;
	const date = rawArgs[0] ?? "";
	const time = rawArgs[1] ?? "";
	const title = rawArgs[2] ?? "スケジュール";
	const memo = rawArgs[3] ?? "";
	console.log(
		`📅 Schedule add: date=${date}, time=${time}, title=${title}, memo=${memo}`,
	);
	if (isTauriAvailable()) {
		try {
			await invoke("add_schedule", { date, time, title, memo });
		} catch (err) {
			console.warn("add_schedule failed:", err);
		}
	}
	if (handler?.app?.ghostController?.sendShioriEvent) {
		await handler.app.ghostController.sendShioriEvent("OnScheduleAdd", [
			date,
			time,
			title,
			memo,
		]);
	}
}

export async function handleExecuteCommand(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const subCmd = (args[1] ?? "").toLowerCase();
	const restArgs = args.slice(1);

	switch (subCmd) {
		case "emptyrecyclebin":
			await handleEmptyRecycleBin(handler, restArgs);
			break;
		case "filewatch":
			await handleFileWatchCommand(handler, restArgs, false);
			break;
		case "ping":
			await handlePingCommand(handler, restArgs);
			break;
		case "nslookup":
			await handleNslookupCommand(handler, restArgs);
			break;
		case "schedule-add":
		case "schedule_add":
			await handleScheduleAddCommand(handler, restArgs);
			break;
		case "createnar":
		case "createupdatedata":
		case "compressarchive":
		case "extractarchive":
			await handleArchiveExec(handler, [args[0], subCmd, ...args.slice(2)]);
			break;
		case "download":
		case "http-get":
			await handleDownloadExec(handler, restArgs);
			break;
		case "upload":
		case "http-post":
			await handleUploadExec(handler, restArgs);
			break;
		case "http-put":
		case "http-head":
		case "http-delete":
		case "http-patch":
		case "http-options":
			await handleHttpExec(handler, restArgs);
			break;
		case "websocket":
			await handleWebSocketExec(handler, restArgs);
			break;
		case "mailcheck":
			await handleMailCheckExec(handler, restArgs);
			break;
		case "mailsend":
		case "mailsettings":
			await handleMailExec(handler, restArgs);
			break;
		case "deletefile":
		case "renamefile":
		case "copyfile":
		case "movefile":
			await handleFileExec(handler, restArgs);
			break;
		case "sntp": {
			const { handleExecuteSntpCommand } = await import("./system/target.js");
			await handleExecuteSntpCommand(handler, restArgs);
			break;
		}
		case "resetwindowpos": {
			const { handleExecuteResetWindowPos } = await import(
				"./system/desktop.js"
			);
			await handleExecuteResetWindowPos(handler, restArgs);
			break;
		}
		case "resetballoonpos": {
			const { handleExecuteResetBalloonPos } = await import(
				"./system/desktop.js"
			);
			await handleExecuteResetBalloonPos(handler, restArgs);
			break;
		}
		default:
			console.debug(`未対応の \\![execute,...] サブコマンド: ${subCmd}`);
			break;
	}
}

export async function handleArchiveExec(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const [action, filename, dest] = args.slice(1);
	console.log(`📦 Archive action ${action}: file=${filename}, dest=${dest}`);
	if (action === "createnar" && isTauriAvailable()) {
		try {
			const ghostPath = handler.app.ghostController?.currentGhost?.path || "";
			const outputPath = filename || `${ghostPath}.nar`;
			await invoke("create_nar_archive", {
				folderPath: ghostPath,
				outputNarPath: outputPath,
			});
			console.log(`📦 Created NAR archive: ${outputPath}`);
		} catch (err) {
			console.warn("Failed to create NAR archive:", err);
		}
	}
}

interface HttpShioriEvent {
	eventName: string;
	references: string[];
}

interface HttpRealtimeEventPayload {
	requestId: string;
	eventName: string;
	references: string[];
}

let httpExecSeq = 0;

function isSyncHttpOption(options: string[]): boolean {
	return options.some((opt) => {
		const trimmed = opt.trim();
		return trimmed === "--sync" || trimmed.startsWith("--sync=");
	});
}

export async function handleHttpExec(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
	fallbackSubcommand?: string,
) {
	const subcommand = (args[0] || fallbackSubcommand || "http-get").trim();
	const url = (args[1] ?? "").trim();
	const options = args.slice(2);
	if (!url) return;

	if (!isTauriAvailable()) {
		console.log(`🌐 HTTP execute (non-Tauri): ${subcommand} ${url}`);
		return;
	}

	const requestId = `http-${Date.now()}-${++httpExecSeq}`;
	const ghostPath = handler.app?.ghostController?.currentGhost?.path ?? null;
	const notify = async (eventName: string, refs: string[]) => {
		await handler.app?.ghostController
			?.sendShioriEvent?.(eventName, refs)
			?.catch(() => {});
	};

	const run = async () => {
		let unlisten: (() => void) | null = null;
		try {
			unlisten = await listen("execute-http-event", (ev) => {
				const data = (ev as { payload?: HttpRealtimeEventPayload })?.payload;
				if (!data || data.requestId !== requestId) return;
				void notify(data.eventName, data.references);
			});
			const events = await invoke<HttpShioriEvent[]>("execute_http", {
				payload: {
					requestId,
					subcommand,
					url,
					options,
					ghostPath,
				},
			});
			for (const ev of events ?? []) {
				await notify(ev.eventName, ev.references);
			}
		} catch (err) {
			console.warn("execute_http failed:", err);
		} finally {
			if (unlisten) unlisten();
		}
	};

	if (isSyncHttpOption(options)) {
		await run();
	} else {
		void run();
	}
}

export async function handleDownloadExec(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	await handleHttpExec(handler, args, "http-get");
}

export async function handleUploadExec(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	await handleHttpExec(handler, args, "http-post");
}

const activeWebSockets = new Map<string, { disconnect: () => Promise<void> }>();

function resolveWebSocketEventNames(asyncId: string) {
	if (asyncId.startsWith("On")) {
		return {
			open: `${asyncId}Open`,
			receive: asyncId,
			close: `${asyncId}Close`,
			failure: `${asyncId}Failure`,
		};
	}
	return {
		open: "OnExecuteWebSocketOpen",
		receive: "OnExecuteWebSocketReceive",
		close: "OnExecuteWebSocketClose",
		failure: "OnExecuteWebSocketFailure",
	};
}

export async function handleWebSocketExec(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const url = (args[1] ?? "").trim();
	if (!url) return;

	let asyncId = "";
	const headers: Record<string, string> = {};
	const protocols: string[] = [];

	for (const opt of args.slice(2)) {
		if (!opt) continue;
		if (opt.startsWith("--async=")) {
			asyncId = opt.slice("--async=".length).trim();
		} else if (opt.startsWith("--authorization=")) {
			headers.Authorization = opt.slice("--authorization=".length);
		} else if (opt.startsWith("--m_websocketProtocol=")) {
			const proto = opt.slice("--m_websocketProtocol=".length).trim();
			if (proto) {
				protocols.push(proto);
				headers["Sec-WebSocket-Protocol"] = proto;
			}
		} else if (opt.startsWith("--header=")) {
			const rawHeader = opt.slice("--header=".length);
			const colonIdx = rawHeader.indexOf(":");
			if (colonIdx > 0) {
				const k = rawHeader.slice(0, colonIdx).trim();
				const v = rawHeader.slice(colonIdx + 1).trim();
				if (k) headers[k] = v;
			}
		}
	}

	const sessionKey = asyncId || url;
	const existing = activeWebSockets.get(sessionKey);
	if (existing) {
		await existing.disconnect().catch(() => {});
		activeWebSockets.delete(sessionKey);
	}

	const events = resolveWebSocketEventNames(asyncId);
	const notify = (eventName: string, refs: string[]) => {
		void handler.app?.ghostController
			?.sendShioriEvent?.(eventName, refs)
			?.catch(() => {});
	};

	if (isTauriAvailable()) {
		try {
			const { default: TauriWebSocket } = await import(
				"@tauri-apps/plugin-websocket"
			);
			const ws = await TauriWebSocket.connect(
				url,
				Object.keys(headers).length > 0 ? { headers } : undefined,
			);
			activeWebSockets.set(sessionKey, {
				disconnect: () => ws.disconnect(),
			});
			notify(events.open, [url, asyncId]);
			ws.addListener((msg) => {
				if (msg.type === "Text" || msg.type === "Binary") {
					const payload =
						typeof msg.data === "string" ? msg.data : String(msg.data ?? "");
					notify(events.receive, [url, asyncId, payload]);
				} else if (msg.type === "Close") {
					activeWebSockets.delete(sessionKey);
					notify(events.close, [url, asyncId]);
				}
			});
			return;
		} catch (err) {
			notify(events.failure, [url, asyncId, String(err)]);
			return;
		}
	}

	if (typeof globalThis.WebSocket === "function") {
		try {
			const ws =
				protocols.length > 0
					? new globalThis.WebSocket(url, protocols)
					: new globalThis.WebSocket(url);
			activeWebSockets.set(sessionKey, {
				disconnect: async () => ws.close(),
			});
			ws.addEventListener("open", () => {
				notify(events.open, [url, asyncId]);
			});
			ws.addEventListener("message", (ev) => {
				notify(events.receive, [url, asyncId, String(ev.data ?? "")]);
			});
			ws.addEventListener("close", () => {
				activeWebSockets.delete(sessionKey);
				notify(events.close, [url, asyncId]);
			});
			ws.addEventListener("error", () => {
				notify(events.failure, [url, asyncId, "WebSocket connection error"]);
			});
		} catch (err) {
			notify(events.failure, [url, asyncId, String(err)]);
		}
	}
}

export async function handleMailCheckExec(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const [account] = args.slice(1);
	console.log(`✉️ Mail check requested for account: ${account}`);
	await handler.app.networkActions?.checkEmail?.(account);
}

export async function handleMailExec(
	_handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const [action, target] = args.slice(1);
	console.log(`✉️ Mail action ${action}: target=${target}`);
}

export async function handleFileExec(
	_handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const [action, path, dest] = args.slice(1);
	console.log(`📁 File action ${action}: path=${path}, dest=${dest}`);
}

export async function handleSetHttpTimeout(
	_handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const [timeout] = args.slice(1);
	console.log(`⏱️ HTTP timeout set: ${timeout}s`);
}

export async function handleSetProxy(
	_handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const [server, port] = args.slice(1);
	console.log(`🌐 Proxy set: ${server}:${port}`);
}

export async function handleUpdate(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[] = [],
) {
	const rawTarget = (args[1] ?? "").trim().toLowerCase();
	const rawName = (args[2] ?? "").trim() || null;
	const checkOnly = rawTarget === "checkonly" || args.includes("checkonly");
	const targetType = (
		["ghost", "shell", "balloon", "plugin", "headline"] as const
	).find((t) => t === rawTarget);
	await handler.app.startNetworkUpdate?.(rawName, {
		checkOnly,
		targetType: targetType ?? "ghost",
		updateMode: "script",
	});
}

export async function handleUpdateByMyself(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	args: string[] = [],
) {
	await handleUpdate(handler, args);
}

export async function handleSoundEventNotify(
	handler: import("../sakura-command-handler.js").SakuraCommandHandler,
	action: string,
	params: string[] = [],
) {
	const gc = handler?.app?.ghostController;
	if (!gc?.sendShioriEvent) return;

	switch (action) {
		case "stop":
			await gc.sendShioriEvent("OnSoundStop", params);
			break;
		case "loop":
			await gc.sendShioriEvent("OnSoundLoop", params);
			break;
		case "error":
			await gc.sendShioriEvent("OnSoundError", params);
			break;
		case "playex":
			await gc.sendShioriEvent("OnMusicPlayEx", params);
			break;
		default:
			break;
	}
}
