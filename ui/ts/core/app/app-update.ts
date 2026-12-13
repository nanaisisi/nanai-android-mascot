import {
	buildUpdateArgs,
	buildUpdateOtherArgs,
	createUpdateProgressHandler,
	parseErrorReason,
} from "../actions/update-protocol.js";
import { invoke, isTauriAvailable, listen } from "../tauri-helper.js";

export type NetworkUpdateTargetType =
	"ghost" | "shell" | "balloon" | "plugin" | "headline";

export interface NetworkUpdateOptions {
	checkOnly?: boolean;
	targetType?: NetworkUpdateTargetType;
	targetPath?: string;
	updateMode?: "manual" | "auto" | "script";
}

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
		targetNameArg: string | null = null,
		options: NetworkUpdateOptions = {},
	) {
		const app =
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp & {
				playSakuraScript?: (script: string) => unknown;
				currentBalloonTheme?: string;
			};
		const gc = app.ghostController;
		const checkOnly = options?.checkOnly === true;
		const targetType: NetworkUpdateTargetType = options?.targetType ?? "ghost";
		const isOther = targetType !== "ghost";
		const updateMode = options?.updateMode ?? "manual";
		const ghostName = gc.currentGhost?.name?.trim() || "";
		const ghostPath = gc.currentGhost?.path || "";

		let targetName = targetNameArg?.trim() || "";
		if (!targetName) {
			if (targetType === "ghost") {
				targetName = ghostName;
			} else if (targetType === "shell") {
				targetName =
					(gc as { currentShell?: string } | undefined)?.currentShell?.trim() ||
					"master";
			} else if (targetType === "balloon") {
				targetName = app.currentBalloonTheme?.trim() || "default";
			}
		}

		if (!targetName) {
			app.showBalloon?.(`⚠️ 更新対象の ${targetType} が指定されていません`);
			return;
		}
		if (targetType === "shell" && !ghostName) {
			app.showBalloon?.("⚠️ 更新対象のゴーストが読み込まれていません");
			return;
		}
		let failedFile: string | null = null;

		console.log(
			`🌐 ネットワーク更新プロセス開始 (${targetType}): ${targetName}`,
		);

		if (!isOther) {
			const execRes = await gc.sendShioriEvent("OnUpdateProcessExec", [
				updateMode,
			]);
			const execScript = extractUpdateScript(execRes);
			if (execScript) {
				console.log(
					"OnUpdateProcessExec でスクリプトが返されたため標準処理を委譲",
				);
				await Promise.resolve(app.playSakuraScript?.(execScript));
				return;
			}
		}

		let beginSpoke = false;
		if (!checkOnly) {
			beginSpoke = isOther
				? await sendUpdateShioriAndPlay(
						app,
						gc,
						"OnUpdateOtherBegin",
						buildUpdateOtherArgs(targetName, targetType, "", updateMode),
					)
				: await sendUpdateShioriAndPlay(
						app,
						gc,
						"OnUpdateBegin",
						buildUpdateArgs(targetName, ghostPath, targetType, updateMode),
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
				isOther ? "OnUpdateOtherFailure" : "OnUpdateFailure",
				isOther
					? buildUpdateOtherArgs(targetName, targetType, "fileio", updateMode)
					: buildUpdateArgs("fileio", "", targetType, updateMode),
				"⚠️ ブラウザ環境のためネットワーク更新はシミュレーションのみです",
			);
			await app.sendUpdateResultSummary(
				targetName,
				false,
				"fileio",
				null,
				false,
				targetType,
			);
			return;
		}

		try {
			const checkResult = isOther
				? ((await invoke("check_other_update", {
						targetType,
						targetName,
						ghostName: ghostName || null,
						targetPath: options?.targetPath ?? null,
					})) as GhostUpdateCheckResult)
				: ((await invoke("check_ghost_update", {
						ghostName: targetName,
						ghostPath,
					})) as GhostUpdateCheckResult);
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
						targetType,
						updateMode,
					),
					checkResult.message,
				);
				await app.sendUpdateResultSummary(
					targetName,
					true,
					checkResult.has_update ? checkResult.total_count : 0,
					null,
					true,
					targetType,
				);
				return;
			}

			if (!checkResult.has_update || checkResult.update_files.length === 0) {
				console.log("✨ 更新ファイルなし (none)");
				await sendUpdateShioriAndPlay(
					app,
					gc,
					isOther ? "OnUpdateOtherComplete" : "OnUpdateComplete",
					isOther
						? buildUpdateOtherArgs(targetName, targetType, "none", updateMode)
						: buildUpdateArgs("none", "", targetType, updateMode),
					checkResult.message ||
						"✨ 最新の状態です。更新ファイルはありません。",
				);
				await app.sendUpdateResultSummary(
					targetName,
					true,
					0,
					null,
					false,
					targetType,
				);
				return;
			}

			const totalMinusOne = (checkResult.total_count - 1).toString();
			const fileListStr = fileNames.join(",");
			const readySpoke = isOther
				? await sendUpdateShioriAndPlay(
						app,
						gc,
						"OnUpdateOtherReady",
						buildUpdateOtherArgs(
							targetName,
							targetType,
							totalMinusOne,
							updateMode,
						),
					)
				: await sendUpdateShioriAndPlay(
						app,
						gc,
						"OnUpdateReady",
						buildUpdateArgs(totalMinusOne, fileListStr, targetType, updateMode),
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
				isOther,
				(script) => {
					void app.playSakuraScript?.(script);
				},
				targetType,
			);

			let unlisten: (() => void) | null = null;
			try {
				unlisten = await listen("update-progress", progressHandler);
			} catch (_) {
				// 進捗リスナーの登録失敗時は無効化して続行
			}

			try {
				let updateResult: GhostUpdateExecutionResult;
				if (targetType === "ghost") {
					updateResult = (await invoke("execute_ghost_update", {
						ghostName: targetName,
						ghostPath,
						checkResult,
					})) as GhostUpdateExecutionResult;
				} else if (targetType === "shell") {
					updateResult = (await invoke("update_shell", {
						shellName: targetName,
						ghostName,
						ghostPath,
						checkResult,
					})) as GhostUpdateExecutionResult;
				} else if (targetType === "balloon") {
					updateResult = (await invoke("update_balloon", {
						balloonName: targetName,
						balloonPath: options?.targetPath ?? null,
						checkResult,
					})) as GhostUpdateExecutionResult;
				} else if (targetType === "plugin") {
					updateResult = (await invoke("update_plugin", {
						pluginName: targetName,
						pluginPath: options?.targetPath ?? null,
						checkResult,
					})) as GhostUpdateExecutionResult;
				} else {
					updateResult = (await invoke("update_headline", {
						headlineName: targetName,
						headlinePath: options?.targetPath ?? null,
						checkResult,
					})) as GhostUpdateExecutionResult;
				}
				console.log("🚀 更新実行結果:", updateResult);

				if (updateResult.success) {
					if (targetType === "ghost") {
						console.log("🔄 更新成功。ゴーストとSHIORIを再読み込みします...");
						await gc.selectGhost?.(targetName);
					}

					const updatedFilesStr = (updateResult.updated_files || []).join(",");
					await sendUpdateShioriAndPlay(
						app,
						gc,
						isOther ? "OnUpdateOtherComplete" : "OnUpdateComplete",
						isOther
							? buildUpdateOtherArgs(
									targetName,
									targetType,
									updateResult.reason || "changed",
									updateMode,
								)
							: buildUpdateArgs(
									updateResult.reason || "changed",
									updatedFilesStr,
									targetType,
									updateMode,
								),
					);
					if (updateResult.updated_files?.length > 0) {
						await sendUpdateShioriAndPlay(app, gc, "OnUpdateResultExplorer", [
							"changed",
							updatedFilesStr,
							targetType,
							targetName,
						]);
					}
					await app.sendUpdateResultSummary(
						targetName,
						true,
						updateResult.updated_files.length,
						null,
						false,
						targetType,
					);
				} else {
					const failureReason = updateResult.reason || "unknown";
					await sendUpdateShioriAndPlay(
						app,
						gc,
						isOther ? "OnUpdateOtherFailure" : "OnUpdateFailure",
						isOther
							? buildUpdateOtherArgs(
									targetName,
									targetType,
									failureReason,
									updateMode,
								)
							: buildUpdateArgs(
									failureReason,
									updateResult.updated_files?.join(",") ?? "",
									targetType,
									updateMode,
								),
						`❌ ネットワーク更新失敗: ${failureReason}`,
					);
					await app.sendUpdateResultSummary(
						targetName,
						false,
						failureReason,
						failedFile,
						false,
						targetType,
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
					buildUpdateArgs(reason, "", targetType, updateMode),
					`❌ 更新チェック失敗: ${reason}`,
				);
				await app.sendUpdateResultSummary(
					targetName,
					false,
					reason,
					null,
					true,
					targetType,
				);
				return;
			}

			await sendUpdateShioriAndPlay(
				app,
				gc,
				isOther ? "OnUpdateOtherFailure" : "OnUpdateFailure",
				isOther
					? buildUpdateOtherArgs(targetName, targetType, reason, updateMode)
					: buildUpdateArgs(reason, "", targetType, updateMode),
				`❌ 更新処理中にエラーが発生しました: ${err}`,
			);
			await app.sendUpdateResultSummary(
				targetName,
				false,
				reason,
				failedFile,
				false,
				targetType,
			);
		}
	},

	wait(ms: number): Promise<void> {
		return new Promise((resolve) => setTimeout(resolve, ms));
	},

	async sendUpdateResultSummary(
		targetName: string,
		success: boolean,
		detail: number | string,
		failedFile: string | null,
		checkOnly: boolean = false,
		targetType: NetworkUpdateTargetType = "ghost",
	) {
		const app =
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp & {
				playSakuraScript?: (script: string) => unknown;
			};
		const gc = app.ghostController;
		const sep = String.fromCharCode(1); // \1 (バイト値1)
		const parts = [targetType, success ? "OK" : "NG", String(detail)];
		if (failedFile) parts.push(failedFile);
		const baseEvent = checkOnly ? "OnUpdateCheckResult" : "OnUpdateResult";

		const handled = await sendUpdateShioriAndPlay(app, gc, `${baseEvent}Ex`, [
			[targetName, ...parts].join(sep),
		]);
		if (!handled) {
			await sendUpdateShioriAndPlay(app, gc, baseEvent, [parts.join(sep)]);
		}
	},
};
