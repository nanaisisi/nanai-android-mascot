/**
 * @file drag-drop-archive.ts
 * @brief ドラッグ＆ドロップによるアーカイブ解凍（NAR/ZIP/CAB展開）およびフォルダ凍結（NAR作成）・ファイルドロップ通知
 */

import {
	extractShioriScriptText,
	frontendLog,
	invoke,
	isTauriAvailable,
} from "../tauri-helper.js";
import {
	finalizeGhostArchiveInstall,
	type GhostInstallContext,
	installGhostArchiveByPath,
	installGhostArchiveFile,
} from "./ghost-install-action.js";
import {
	buildInstallBeginArgs,
	buildInstallFailureArgs,
} from "./install-protocol.js";

export interface DroppedPathInfo {
	path: string;
	name: string;
	is_dir: boolean;
	is_archive: boolean;
	has_install_txt: boolean;
	install_type?: string | null;
	install_name?: string | null;
	default_nar_output_path?: string | null;
}

export interface DragDropArchiveContext extends GhostInstallContext {
	settings?: Record<string, unknown>;
	sakuraPlayer?: {
		play?: (script: string) => void;
	};
}

export interface DragDropHandleResult {
	installedArchives: string[];
	createdNars: string[];
	notifiedDirectories: string[];
	notifiedFiles: string[];
}

export function isArchiveFileName(fileName: string): boolean {
	const lower = fileName.trim().toLowerCase();
	return (
		lower.endsWith(".nar") || lower.endsWith(".zip") || lower.endsWith(".cab")
	);
}

function getBaseName(filePath: string): string {
	const normalized = filePath.replace(/[\\/]+$/, "");
	const parts = normalized.split(/[\\/]/);
	return parts[parts.length - 1] || "archive";
}

function joinDirPath(dir: string, fileName: string): string {
	const sep = dir.includes("\\") ? "\\" : "/";
	const trimmed = dir.replace(/[\\/]+$/, "");
	return `${trimmed}${sep}${fileName}`;
}

export function resolveNarOutputPath(
	info: DroppedPathInfo,
	settings?: Record<string, unknown>,
): string {
	const baseName = getBaseName(info.path);
	const narFileName = `${baseName}.nar`;
	const locationOpt = String(settings?.narLocationOpt || "same").toLowerCase();
	const customDir = String(settings?.narCustomDirPath || "").trim();

	if (locationOpt === "custom" && customDir) {
		return joinDirPath(customDir, narFileName);
	}
	if (info.default_nar_output_path) {
		return info.default_nar_output_path;
	}
	return `${info.path.replace(/[\\/]+$/, "")}.nar`;
}

async function pickNarSavePathIfConfigured(
	defaultPath: string,
	settings?: Record<string, unknown>,
): Promise<string | null> {
	const locationOpt = String(settings?.narLocationOpt || "same").toLowerCase();
	if (locationOpt !== "ask" || !isTauriAvailable()) {
		return defaultPath;
	}
	try {
		const { save } = await import("@tauri-apps/plugin-dialog");
		const picked = await save({
			defaultPath,
			filters: [{ name: "Nanika Archive", extensions: ["nar", "zip"] }],
		});
		return picked ?? null;
	} catch {
		return defaultPath;
	}
}

async function classifyPaths(paths: string[]): Promise<DroppedPathInfo[]> {
	if (isTauriAvailable()) {
		try {
			const res = await invoke<DroppedPathInfo[]>("classify_dropped_paths", {
				paths,
			});
			if (Array.isArray(res)) return res;
		} catch (err) {
			frontendLog(`classify_dropped_paths fallback: ${err}`, "warn");
		}
	}
	return paths.map((p) => {
		const name = getBaseName(p);
		const isArchive = isArchiveFileName(name);
		return {
			path: p,
			name,
			is_dir: false,
			is_archive: isArchive,
			has_install_txt: false,
			install_type: null,
			install_name: null,
			default_nar_output_path: null,
		};
	});
}

function playIfScript(res: unknown, context: DragDropArchiveContext): boolean {
	const script = extractShioriScriptText(res);
	if (script) {
		context.sakuraPlayer?.play?.(script);
		return true;
	}
	return false;
}

/**
 * ドラッグ＆ドロップされたパス群を処理する:
 * - アーカイブ (.nar / .zip / .cab): 解凍・インストール
 * - フォルダ (dropMakeNar ON または install.txt 保有): NAR 圧縮作成（凍結）
 * - その他フォルダ: OnDirectoryDrop 通知
 * - その他ファイル: OnFileDrop2 / OnFileDrop 通知
 */
export async function handleDroppedPaths(
	paths: string[],
	context: DragDropArchiveContext,
): Promise<DragDropHandleResult> {
	const result: DragDropHandleResult = {
		installedArchives: [],
		createdNars: [],
		notifiedDirectories: [],
		notifiedFiles: [],
	};
	const cleanPaths = paths.map((p) => String(p || "").trim()).filter(Boolean);
	if (cleanPaths.length === 0) return result;

	const classified = await classifyPaths(cleanPaths);
	const gc = context.ghostController;
	const dropMakeNar = Boolean(context.settings?.dropMakeNar);
	const regularFiles: string[] = [];

	for (const item of classified) {
		if (item.is_archive) {
			frontendLog(`📦 [D&D] アーカイブ解凍開始: ${item.path}`);
			const installed = await installGhostArchiveByPath(item.path, context);
			if (installed) {
				result.installedArchives.push(item.path);
			}
			continue;
		}

		if (item.is_dir) {
			const shouldCreateNar = dropMakeNar || item.has_install_txt;
			if (shouldCreateNar) {
				const defaultOut = resolveNarOutputPath(item, context.settings);
				const outputNarPath = await pickNarSavePathIfConfigured(
					defaultOut,
					context.settings,
				);
				if (!outputNarPath) {
					continue;
				}
				const narName = item.install_name || item.name;
				const narType = item.install_type || "ghost";
				frontendLog(
					`📦 [D&D] フォルダ凍結(NAR作成)開始: ${item.path} -> ${outputNarPath}`,
				);
				const creatingRes = await gc?.sendShioriEvent?.("OnNarCreating", [
					outputNarPath,
					narName,
					narType,
				]);
				playIfScript(creatingRes, context);

				try {
					await invoke<number>("create_nar_archive", {
						folderPath: item.path,
						outputNarPath,
					});
					result.createdNars.push(outputNarPath);
					const createdRes = await gc?.sendShioriEvent?.("OnNarCreated", [
						outputNarPath,
						narName,
						narType,
					]);
					if (!playIfScript(createdRes, context)) {
						context.showBalloon?.(
							`NARを作成しました: ${getBaseName(outputNarPath)}`,
						);
						setTimeout(() => context.hideBalloon?.(), 2500);
					}
				} catch (err) {
					console.error("D&D による NAR 作成に失敗しました:", err);
					context.modalManager?.showNotification?.(
						"NAR作成失敗",
						String(err),
						true,
					);
				}
			} else {
				const dirRes = await gc?.sendShioriEvent?.("OnDirectoryDrop", [
					item.path,
				]);
				playIfScript(dirRes, context);
				result.notifiedDirectories.push(item.path);
			}
			continue;
		}

		regularFiles.push(item.path);
	}

	if (regularFiles.length > 0) {
		const joined = regularFiles.join(",");
		const res2 = await gc?.sendShioriEvent?.("OnFileDrop2", [joined]);
		if (!playIfScript(res2, context) && regularFiles.length === 1) {
			const res1 = await gc?.sendShioriEvent?.("OnFileDrop", [regularFiles[0]]);
			playIfScript(res1, context);
		}
		result.notifiedFiles.push(...regularFiles);
	}

	return result;
}

/**
 * DOM DragEvent フォールバック（非 Tauri / WebView DOM ドロップ向け）
 */
export async function handleDomDropEvent(
	event: DragEvent,
	context: DragDropArchiveContext,
): Promise<void> {
	event.preventDefault();
	const files = Array.from(event.dataTransfer?.files ?? []);
	if (files.length === 0) return;

	const gc = context.ghostController;
	for (const file of files) {
		if (!isArchiveFileName(file.name)) continue;
		try {
			await gc?.sendShioriEvent?.(
				"OnInstallBegin",
				buildInstallBeginArgs("install"),
			);
			const installed = await installGhostArchiveFile(file);
			await finalizeGhostArchiveInstall(installed, context);
		} catch (err) {
			await gc?.sendShioriEvent?.(
				"OnInstallFailure",
				buildInstallFailureArgs(err),
			);
			context.modalManager?.showNotification?.(
				"アーカイブ展開失敗",
				String(err),
				true,
			);
		}
	}
}
