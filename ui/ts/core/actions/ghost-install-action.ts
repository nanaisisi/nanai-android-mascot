import { invoke, isAndroidMobile, isTauriAvailable } from "../tauri-helper.js";
import {
	buildInstallBeginArgs,
	buildInstallCompleteArgs,
	buildInstallCompleteExArgs,
	buildInstallFailureArgs,
} from "./install-protocol.js";

export interface CalendarSkinScanItem {
	name: string;
	dir_name: string;
	path: string;
	descript?: Record<string, string>;
}

export interface CalendarPluginScanItem {
	name: string;
	dir_name: string;
	path: string;
}

export async function scanCalendarAssets(appContext: {
	calendarSkins?: string[];
	calendarSkinPaths?: string[];
	calendarSkinInfoMap?: Record<string, CalendarSkinScanItem>;
	calendarPlugins?: string[];
	calendarPluginPaths?: string[];
}): Promise<void> {
	if (!isTauriAvailable()) return;
	try {
		const [skins, plugins] = await Promise.all([
			invoke<CalendarSkinScanItem[]>("scan_calendar_skins").catch(() => []),
			invoke<CalendarPluginScanItem[]>("scan_calendar_plugins").catch(() => []),
		]);
		if (Array.isArray(skins)) {
			appContext.calendarSkins = skins.map((s) => s.name);
			appContext.calendarSkinPaths = skins.map((s) => s.path);
			const infoMap: Record<string, CalendarSkinScanItem> = {};
			for (const s of skins) {
				infoMap[s.name] = s;
				if (s.dir_name && !infoMap[s.dir_name]) {
					infoMap[s.dir_name] = s;
				}
			}
			appContext.calendarSkinInfoMap = infoMap;
		}
		if (Array.isArray(plugins)) {
			appContext.calendarPlugins = plugins.map((p) => p.name);
			appContext.calendarPluginPaths = plugins.map((p) => p.path);
		}
	} catch (e) {
		console.warn("カレンダースキン/センサスキャン失敗:", e);
	}
}

export interface GhostArchiveInstallResult {
	name?: string;
	path?: string;
	install_kind?: string;
	[key: string]: unknown;
}

export interface GhostItem {
	name: string;
	path?: string;
	[key: string]: unknown;
}

export interface BalloonItem {
	name?: string;
	dir_name?: string;
	[key: string]: unknown;
}

export interface GhostInstallContext {
	ghostController?: {
		ghosts?: GhostItem[];
		scanGhosts?: () => Promise<unknown>;
		selectGhost?: (name: string) => Promise<unknown>;
		sendShioriEvent?: (event: string, args?: unknown[]) => Promise<unknown>;
	};
	availableBalloons?: BalloonItem[];
	scanBalloons?: () => Promise<unknown>;
	setBalloonTheme?: (theme: string) => Promise<unknown> | unknown;
	calendarSkins?: string[];
	calendarSkinPaths?: string[];
	calendarSkinInfoMap?: Record<string, CalendarSkinScanItem>;
	calendarPlugins?: string[];
	calendarPluginPaths?: string[];
	showBalloon?: (message: string) => unknown;
	hideBalloon?: () => unknown;
	modalManager?: {
		show?: (contentId: string) => unknown;
		showNotification?: (
			title: string,
			message: string,
			isError?: boolean,
		) => unknown;
	};
}

function pickFileFromDom(accept: string): Promise<File | null> {
	return new Promise((resolve) => {
		if (
			typeof document === "undefined" ||
			typeof document.createElement !== "function"
		) {
			resolve(null);
			return;
		}
		const input = document.createElement("input");
		input.type = "file";
		input.accept = accept;
		input.style.display = "none";
		let settled = false;
		const cleanup = () => {
			if (typeof globalThis.removeEventListener === "function") {
				globalThis.removeEventListener("focus", onWindowFocus);
			}
			input.remove?.();
		};
		const finish = (file: File | null) => {
			if (settled) return;
			settled = true;
			cleanup();
			resolve(file);
		};
		const onWindowFocus = () => {
			setTimeout(() => {
				if (!settled && (!input.files || input.files.length === 0)) {
					finish(null);
				}
			}, 400);
		};
		input.addEventListener("change", () => {
			finish(input.files?.[0] ?? null);
		});
		input.addEventListener("cancel", () => {
			finish(null);
		});
		if (typeof globalThis.addEventListener === "function") {
			globalThis.addEventListener("focus", onWindowFocus, { once: true });
		}
		document.body?.appendChild?.(input);
		input.click();
	});
}

export async function resolveTargetInstallFolder(): Promise<
	string | undefined
> {
	try {
		const { loadSspFolderConfig } = await import(
			"../../ui/modal/modal-settings-folder.js"
		);
		const cfg = await loadSspFolderConfig();
		if (!cfg.selectInstallFolder) return undefined;
		const enabled = (cfg.ghost || []).filter((e) => e.enabled);
		if (enabled.length <= 1) return undefined;
		const listText = enabled
			.map((e, i) => `${i + 1}: ${e.displayName || e.path} (${e.path})`)
			.join("\n");
		const picked = globalThis.prompt?.(
			`格納先フォルダの番号を選択してください:\n${listText}`,
			"1",
		);
		if (picked === null || picked === undefined) return undefined;
		const idx = Number.parseInt(picked.trim(), 10) - 1;
		if (Number.isFinite(idx) && idx >= 0 && idx < enabled.length) {
			return enabled[idx].path;
		}
	} catch {
		// ignore
	}
	return undefined;
}

export async function installGhostArchiveFile(
	file: File,
	password?: string,
): Promise<GhostArchiveInstallResult> {
	const buffer = await file.arrayBuffer();
	const bytes = Array.from(new Uint8Array(buffer));
	const targetBaseDir = await resolveTargetInstallFolder();
	return await invoke<GhostArchiveInstallResult>(
		"install_ghost_archive_bytes",
		{
			fileName: file.name,
			bytes,
			...(password ? { password } : {}),
			...(targetBaseDir ? { targetBaseDir } : {}),
		},
	);
}

export async function pickAndInstallGhostArchive(
	password?: string,
): Promise<GhostArchiveInstallResult | null> {
	if (isAndroidMobile()) {
		const file = await pickFileFromDom("*/*");
		if (!file) return null;
		return await installGhostArchiveFile(file, password);
	}
	const targetBaseDir = await resolveTargetInstallFolder();
	return (
		(await invoke<GhostArchiveInstallResult | null>(
			"pick_and_install_ghost_archive",
			{
				...(password ? { password } : {}),
				...(targetBaseDir ? { targetBaseDir } : {}),
			},
		)) ?? null
	);
}

export async function finalizeGhostArchiveInstall(
	result: GhostArchiveInstallResult,
	context: GhostInstallContext,
): Promise<void> {
	const gc = context.ghostController;
	await gc?.scanGhosts?.();
	await context.scanBalloons?.();

	const resultName = result.name || "";
	const resultPath = result.path || "";
	const installKind = result.install_kind || "";

	if (installKind === "calendar.skin") {
		await scanCalendarAssets(context);
		await gc?.sendShioriEvent?.(
			"OnInstallCompleteEx",
			buildInstallCompleteExArgs("calendar skin", resultName, resultPath),
		);
		await gc?.sendShioriEvent?.(
			"OnInstallComplete",
			buildInstallCompleteArgs("calendar skin", resultName, resultPath),
		);
		context.showBalloon?.(`カレンダースキン「${resultName}」を導入しました`);
		setTimeout(() => context.hideBalloon?.(), 2000);
		return;
	}
	if (installKind === "calendar.plugin") {
		await scanCalendarAssets(context);
		await gc?.sendShioriEvent?.(
			"OnInstallCompleteEx",
			buildInstallCompleteExArgs("calendar plugin", resultName, resultPath),
		);
		await gc?.sendShioriEvent?.(
			"OnInstallComplete",
			buildInstallCompleteArgs("calendar plugin", resultName, resultPath),
		);
		context.showBalloon?.(`スケジュールセンサ「${resultName}」を導入しました`);
		setTimeout(() => context.hideBalloon?.(), 2000);
		return;
	}

	const importedGhost =
		installKind === "ghost" || !installKind
			? gc?.ghosts?.find((ghost) => ghost.name === resultName)
			: undefined;
	if (importedGhost) {
		await gc?.sendShioriEvent?.(
			"OnInstallCompleteEx",
			buildInstallCompleteExArgs("ghost", resultName, resultPath),
		);
		await gc?.sendShioriEvent?.(
			"OnInstallComplete",
			buildInstallCompleteArgs("ghost", resultName, resultPath),
		);
		context.showBalloon?.(`ゴースト「${importedGhost.name}」を導入しました`);
		setTimeout(() => context.hideBalloon?.(), 2000);
		await gc?.selectGhost?.(importedGhost.name);
		return;
	}
	const importedBalloon =
		installKind === "balloon" || !installKind
			? context.availableBalloons?.find(
					(balloon) =>
						balloon.name === resultName || balloon.dir_name === resultName,
				)
			: undefined;
	if (importedBalloon) {
		const balloonName = importedBalloon.name || resultName;
		const balloonDir = importedBalloon.dir_name || resultName;
		await gc?.sendShioriEvent?.(
			"OnInstallCompleteEx",
			buildInstallCompleteExArgs("balloon", balloonName, balloonDir),
		);
		await gc?.sendShioriEvent?.(
			"OnInstallComplete",
			buildInstallCompleteArgs("balloon", balloonName),
		);
		await context.setBalloonTheme?.(balloonDir);
		context.showBalloon?.(`バルーン「${balloonName}」を導入しました`);
		setTimeout(() => context.hideBalloon?.(), 2000);
		return;
	}

	const completeType = installKind || "package";
	await gc?.sendShioriEvent?.(
		"OnInstallCompleteEx",
		buildInstallCompleteExArgs(completeType, resultName, resultPath),
	);
	await gc?.sendShioriEvent?.(
		"OnInstallComplete",
		buildInstallCompleteArgs(completeType, resultName, resultPath),
	);
	context.showBalloon?.(`アーカイブ「${resultName}」を導入しました`);
	setTimeout(() => context.hideBalloon?.(), 2000);
}

export async function installGhostArchiveByPath(
	archivePath: string,
	context: GhostInstallContext,
	password?: string,
): Promise<GhostArchiveInstallResult | null> {
	const gc = context.ghostController;
	try {
		await gc?.sendShioriEvent?.(
			"OnInstallBegin",
			buildInstallBeginArgs("install"),
		);
		const targetBaseDir = await resolveTargetInstallFolder();
		const result = await invoke<GhostArchiveInstallResult>(
			"install_ghost_archive",
			{
				archivePath,
				...(password ? { password } : {}),
				...(targetBaseDir ? { targetBaseDir } : {}),
			},
		);
		await finalizeGhostArchiveInstall(result, context);
		return result;
	} catch (error) {
		console.error(
			"ドラッグ＆ドロップによるアーカイブ展開に失敗しました:",
			error,
		);
		await gc?.sendShioriEvent?.(
			"OnInstallFailure",
			buildInstallFailureArgs(error),
		);
		context.modalManager?.showNotification?.(
			"アーカイブ展開失敗",
			String(error),
			true,
		);
		return null;
	}
}

export async function installGhostFromMenuImpl(context: GhostInstallContext) {
	if (!isTauriAvailable()) {
		return context.modalManager?.show?.("install-modal-content");
	}
	const gc = context.ghostController;
	try {
		await gc?.sendShioriEvent?.(
			"OnInstallBegin",
			buildInstallBeginArgs("install"),
		);

		const result = await pickAndInstallGhostArchive();
		if (!result) {
			await gc?.sendShioriEvent?.(
				"OnInstallFailure",
				buildInstallFailureArgs("artificial"),
			);
			return;
		}

		await finalizeGhostArchiveInstall(result, context);
	} catch (error) {
		console.error("メニューからのゴースト取り込みに失敗しました:", error);
		await gc?.sendShioriEvent?.(
			"OnInstallFailure",
			buildInstallFailureArgs(error),
		);
		context.modalManager?.showNotification?.(
			"ゴースト取り込み失敗",
			String(error),
			true,
		);
	}
}
