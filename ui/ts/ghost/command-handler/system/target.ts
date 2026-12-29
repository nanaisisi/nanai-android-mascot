/**
 * @file target.ts
 * @brief メールチェック・時刻同期・エクスプローラー/ファイルオープンハンドラ
 */

import {
	invoke,
	isTauriAvailable,
	openExternalUrl,
	openLocalPath,
} from "../../../core/tauri-helper.js";

const CONFIG_DIALOG_TAB_MAP: Record<string, string> = {
	setup: "general",
	general: "general",
	ghost: "ghost1",
	ghost1: "ghost1",
	ghost2: "ghost2",
	folder: "folder",
	disp: "display",
	display: "display",
	talk: "talk-balloon",
	balloon: "talk-balloon",
	"talk-balloon": "talk-balloon",
	save: "savedata",
	savedata: "savedata",
	speech: "speech",
	voice: "speech",
	network: "network1",
	conn1: "network1",
	network1: "network1",
	conn2: "network2",
	network2: "network2",
	mail: "mail",
	biff: "mail",
	app: "ext-app",
	"ext-app": "ext-app",
	im: "im",
	lang: "i18n",
	language: "i18n",
	i18n: "i18n",
	stream: "stream",
	dev: "dev",
	developer: "dev",
};

export function resolveConfigDialogTab(param?: string): string {
	const key = String(param || "general")
		.trim()
		.toLowerCase();
	return CONFIG_DIALOG_TAB_MAP[key] ?? "general";
}

export async function handleBiffCommand(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	_args: string[],
) {
	console.log("✉️ Biff mail check triggered");
	const net = handler.app as {
		checkEmail?: () => Promise<unknown>;
		networkActions?: { checkEmail?: () => Promise<unknown> };
	};
	if (typeof net.checkEmail === "function") {
		await net.checkEmail();
	} else if (typeof net.networkActions?.checkEmail === "function") {
		await net.networkActions.checkEmail();
	}
}

export async function handleExecuteSntpCommand(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	_args: string[],
) {
	console.log("⏱️ Execute SNTP time sync triggered");
	const gc = handler.app.ghostController;
	const nowIso = new Date().toISOString();
	try {
		await gc?.sendShioriEvent?.("OnSNTPBegin", [nowIso]);
		await gc?.sendShioriEvent?.("OnSNTPCompare", [nowIso]);
		await gc?.sendShioriEvent?.("OnSNTPCompareEx", [nowIso, "0"]);
		await gc?.sendShioriEvent?.("OnSNTPCorrect", [nowIso]);
		await gc?.sendShioriEvent?.("OnSNTPCorrectEx", [nowIso, "0"]);
	} catch (err) {
		console.warn("SNTP compare event trigger failed:", err);
		await gc?.sendShioriEvent?.("OnSNTPFailure", [String(err)]);
	}
}

export async function handleHourTimeSignal(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	hour?: number,
) {
	const currentHour = hour ?? new Date().getHours();
	if (handler.app.ghostController?.sendShioriEvent) {
		await handler.app.ghostController.sendShioriEvent("OnHourTimeSignal", [
			String(currentHour),
		]);
	}
}

export async function handleOpenSystemTarget(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	args: string[],
) {
	const target = (args[1] ?? "").toLowerCase();
	const pathOrParam = args[2] ?? "";

	switch (target) {
		case "explorer":
		case "shellexplorer":
		case "balloonexplorer":
		case "ghostexplorer":
		case "pluginexplorer":
		case "headlineexplorer":
		case "headlinesensorexplorer":
		case "dressupexplorer":
		case "calendarpluginexplorer":
		case "calendarskinexplorer": {
			console.log(`📂 Open explorer requested: target=${target}`);
			if (handler.app.modalManager) {
				const explorerOptions =
					target === "balloonexplorer"
						? { initialKind: "balloon" as const }
						: undefined;
				(
					handler.app.modalManager.show as (
						id: string,
						options?: Record<string, unknown>,
					) => void
				)("explorer-modal-content", explorerOptions);
			}
			handler.app.toggleMenu?.();
			break;
		}

		case "file": {
			console.log(`📄 Open file requested: path=${pathOrParam}`);
			if (isTauriAvailable() && pathOrParam) {
				await openLocalPath(pathOrParam);
			}
			break;
		}

		case "aigraph": {
			console.log("📊 Open AI graph panel requested");
			const h = handler as {
				app?: {
					ghostController?: Record<string, unknown>;
					modalManager?: { show: (id: string) => void };
					toggleMenu?: () => void;
				};
			};
			if (typeof h?.app?.ghostController?.openAigraph === "function") {
				await (h.app.ghostController.openAigraph as () => Promise<unknown>)();
			} else if (h?.app?.modalManager) {
				h.app.modalManager.show("aigraph-modal-content");
			} else {
				h?.app?.toggleMenu?.();
			}
			break;
		}

		case "browser": {
			if (pathOrParam && /^https?:\/\//i.test(pathOrParam)) {
				await openExternalUrl(pathOrParam);
			}
			break;
		}

		case "configurationdialog": {
			const tabId = resolveConfigDialogTab(pathOrParam);
			console.log(`⚙️ Open configuration dialog requested (tab=${tabId})`);
			if (handler.app.modalManager) {
				handler.app.modalManager.show("settings-modal-content");
				const tabBtn =
					typeof document !== "undefined" &&
					typeof document.querySelector === "function"
						? (document.querySelector(
								`.ssp-tab-btn[data-tab="${tabId}"]`,
							) as HTMLElement | null)
						: null;
				tabBtn?.click?.();
			} else {
				handler.app.toggleMenu?.();
			}
			break;
		}

		case "developer": {
			console.log("🛠️ Open developer panel requested");
			if (handler.app.ghostController) {
				handler.app.ghostController.shioriDebugMode = true;
			}
			if (isTauriAvailable()) {
				try {
					await invoke("toggle_devtools");
				} catch (err) {
					console.debug("Devtools toggle:", err);
				}
			}
			break;
		}

		case "help": {
			console.log(`❓ Open help requested: param=${pathOrParam}`);
			const helpUrl = pathOrParam
				? `https://ukatech.shillest.net/ukadoc-ssp/${encodeURIComponent(pathOrParam)}`
				: "https://ukatech.shillest.net/ukadoc-ssp/";
			await openExternalUrl(helpUrl);
			break;
		}

		case "readme":
		case "history":
		case "backlogviewer": {
			console.log(`📄 Open document/backlog requested: ${target}`);
			if (target === "backlogviewer") {
				// \![open,backlogviewer]: バックログ (発言履歴) モーダルウィンドウ表示
				if (handler.app.modalManager) {
					handler.app.modalManager.show("backlog-modal-content");
				}
			} else {
				const currentGhost = handler.app.ghostController?.currentGhost;
				const docPath = currentGhost?.path
					? `${currentGhost.path}/${target}.txt`
					: `${target}.txt`;
				if (isTauriAvailable()) {
					await openLocalPath(docPath);
				}
			}
			break;
		}

		default:
			console.debug(`未対応の open システムターゲット: ${target}`);
			break;
	}
}
