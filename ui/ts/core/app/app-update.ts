import {
	buildUpdateArgs,
	createUpdateProgressHandler,
	parseErrorReason,
} from "../actions/update-protocol.js";
import { invoke, isTauriAvailable, listen } from "../tauri-helper.js";

function extractUpdateScript(res: unknown): string {
	if (!res || typeof res !== "object") return "";
	const obj = res as { status?: number; value?: unknown; script?: unknown };
	if (obj.status !== undefined && obj.status !== 200) return "";
	const raw =
		typeof obj.value === "string"
			? obj.value
			: typeof obj.script === "string"
				? obj.script
				: "";
	return raw.trim();
}

async function sendUpdateShioriAndPlay(
	app: {
		playSakuraScript?: (script: string) => unknown;
		showBalloon?: (msg: string) => unknown;
	},
	gc: {
		sendShioriEvent?: (event: string, args?: unknown[]) => Promise<unknown>;
	},
	eventName: string,
	args?: unknown[],
	fallbackBalloon?: string,
): Promise<boolean> {
	const res = await gc.sendShioriEvent?.(eventName, args);
	const script = extractUpdateScript(res);
	if (script) {
		await Promise.resolve(app.playSakuraScript?.(script));
		return true;
	}
	if (fallbackBalloon) {
		app.showBalloon?.(fallbackBalloon);
	}
	return false;
}

interface GhostUpdateCheckResult {
	has_update: boolean;
	total_count: number;
	update_files: Array<{ path: string; [key: string]: unknown }>;
	message: string;
}

interface GhostUpdateExecutionResult {
	success: boolean;
	updated_files: string[];
	reason?: string;
}

/**
 * ネットワーク更新制御モジュール
 */
export const updateMethods = {
	async startNetworkUpdate(
		targetGhostName: string | null = null,
		options: { checkOnly?: boolean } = {},
	) {
		const app =
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp & {
				playSakuraScript?: (script: string) => unknown;
			};
		const gc = app.ghostController;
		const checkOnly = options?.checkOnly === true;
		const ghostName =
			targetGhostName?.trim() || gc.currentGhost?.name?.trim() || "";
		if (!ghostName) {
			app.showBalloon?.("⚠️ 更新対象のゴーストが読み込まれていません");
			return;
		}
		const ghostPath = gc.currentGhost?.path || "";
		let failedFile: string | null = null;

		console.log(`🌐 ネットワーク更新プロセス開始: ${ghostName}`);

		const execRes = await gc.sendShioriEvent("OnUpdateProcessExec", ["manual"]);
		const execScript = extractUpdateScript(execRes);
		if (execScript) {
			console.log(
				"OnUpdateProcessExec でスクリプトが返されたため標準処理を委譲",
			);
			await Promise.resolve(app.playSakuraScript?.(execScript));
			return;
		}

		let beginSpoke = false;
		if (!checkOnly) {
			beginSpoke = await sendUpdateShioriAndPlay(
				app,
				gc,
				"OnUpdateBegin",
				buildUpdateArgs(ghostName, ghostPath),
			);
		}

		if (!beginSpoke) {
			app.showBalloon?.("🌐 ネットワーク更新を確認中...");
		}

		if (!isTauriAvailable()) {
			app.wait(1500);
			await sendUpdateShioriAndPlay(
				app,
				gc,
				"OnUpdateFailure",
				buildUpdateArgs("fileio"),
				"⚠️ ブラウザ環境のためネットワーク更新はシミュレーションのみです",
			);
			await app.sendUpdateResultSummary(ghostName, false, "fileio", null);
			return;
		}

		try {
			const checkResult = (await invoke("check_ghost_update", {
				ghostName,
				ghostPath,
			})) as GhostUpdateCheckResult;
			console.log("🔍 更新チェック結果:", checkResult);

			const fileNames = (checkResult.update_files || []).map((f) => f.path);

			if (checkOnly) {
				await sendUpdateShioriAndPlay(
					app,
					gc,
					"OnUpdateCheckComplete",
					buildUpdateArgs(
						checkResult.has_update ? String(checkResult.total_count) : "none",
						fileNames.join(","),
					),
					checkResult.message,
				);
				await app.sendUpdateResultSummary(
					ghostName,
					true,
					checkResult.has_update ? checkResult.total_count : 0,
					null,
					true,
				);
				return;
			}

			if (!checkResult.has_update || checkResult.update_files.length === 0) {
				console.log("✨ 更新ファイルなし (none)");
				await sendUpdateShioriAndPlay(
					app,
					gc,
					"OnUpdateComplete",
					buildUpdateArgs("none"),
					checkResult.message ||
						"✨ 最新の状態です。更新ファイルはありません。",
				);
				await app.sendUpdateResultSummary(ghostName, true, 0, null);
				return;
			}

			const totalMinusOne = (checkResult.total_count - 1).toString();
			const fileListStr = fileNames.join(",");
			const readySpoke = await sendUpdateShioriAndPlay(
				app,
				gc,
				"OnUpdateReady",
				buildUpdateArgs(totalMinusOne, fileListStr),
			);
			if (!readySpoke) {
				app.showBalloon?.(
					`📥 更新ファイル ${checkResult.total_count} 件をダウンロード中...`,
				);
			}

			const progressHandler = createUpdateProgressHandler(
				gc,
				(fp) => {
					failedFile = fp;
				},
				false,
				(script) => {
					void app.playSakuraScript?.(script);
				},
			);

			let unlisten: (() => void) | null = null;
			try {
				unlisten = await listen("update-progress", progressHandler);
			} catch (_) {
				// 進捗リスナーの登録失敗時は無効化して続行
			}

			try {
				const updateResult = (await invoke("execute_ghost_update", {
					ghostName,
					ghostPath,
				})) as GhostUpdateExecutionResult;
				console.log("🚀 更新実行結果:", updateResult);

				if (updateResult.success) {
					console.log("🔄 更新成功。ゴーストとSHIORIを再読み込みします...");
					await gc.selectGhost?.(ghostName);

					const updatedFilesStr = (updateResult.updated_files || []).join(",");
					await sendUpdateShioriAndPlay(
						app,
						gc,
						"OnUpdateComplete",
						buildUpdateArgs(updateResult.reason || "changed", updatedFilesStr),
					);
					if (updateResult.updated_files?.length > 0) {
						await sendUpdateShioriAndPlay(app, gc, "OnUpdateResultExplorer", [
							"changed",
							updatedFilesStr,
							"ghost",
							ghostName,
						]);
					}
					await app.sendUpdateResultSummary(
						ghostName,
						true,
						updateResult.updated_files.length,
						null,
					);
				} else {
					const failureReason = updateResult.reason || "unknown";
					await sendUpdateShioriAndPlay(
						app,
						gc,
						"OnUpdateFailure",
						buildUpdateArgs(
							failureReason,
							updateResult.updated_files?.join(",") ?? "",
						),
						`❌ ネットワーク更新失敗: ${failureReason}`,
					);
					await app.sendUpdateResultSummary(
						ghostName,
						false,
						failureReason,
						failedFile,
					);
				}
			} finally {
				if (typeof unlisten === "function") {
					try {
						await unlisten();
					} catch (_) {
						// イベントリスナーの解除エラーは安全に無視
					}
				}
			}
		} catch (err) {
			console.error("ネットワーク更新エラー:", err);
			const reason = parseErrorReason(err);

			if (checkOnly) {
				await sendUpdateShioriAndPlay(
					app,
					gc,
					"OnUpdateCheckFailure",
					buildUpdateArgs(reason),
					`❌ 更新チェック失敗: ${reason}`,
				);
				await app.sendUpdateResultSummary(ghostName, false, reason, null, true);
				return;
			}

			await sendUpdateShioriAndPlay(
				app,
				gc,
				"OnUpdateFailure",
				buildUpdateArgs(reason),
				`❌ 更新処理中にエラーが発生しました: ${err}`,
			);
			await app.sendUpdateResultSummary(ghostName, false, reason, failedFile);
		}
	},

	wait(ms: number): Promise<void> {
		return new Promise((resolve) => setTimeout(resolve, ms));
	},

	async sendUpdateResultSummary(
		ghostName: string,
		success: boolean,
		detail: number | string,
		failedFile: string | null,
		checkOnly: boolean = false,
	) {
		const app =
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp & {
				playSakuraScript?: (script: string) => unknown;
			};
		const gc = app.ghostController;
		const sep = String.fromCharCode(1); // \1 (バイト値1)
		const parts = ["ghost", success ? "OK" : "NG", String(detail)];
		if (failedFile) parts.push(failedFile);
		const baseEvent = checkOnly ? "OnUpdateCheckResult" : "OnUpdateResult";

		const handled = await sendUpdateShioriAndPlay(app, gc, `${baseEvent}Ex`, [
			[ghostName, ...parts].join(sep),
		]);
		if (!handled) {
			await sendUpdateShioriAndPlay(app, gc, baseEvent, [parts.join(sep)]);
		}
	},
};
