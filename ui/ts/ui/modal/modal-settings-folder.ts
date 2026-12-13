/**
 * @file modal-settings-folder.ts
 * @brief SSP 準拠フォルダ設定タブ・フォルダ設定ダイアログのハンドラ
 */

import { getProfileState, setProfileState } from "../../core/app-settings.js";
import { invoke, isTauriAvailable } from "../../core/tauri-helper.js";
import type { AppModalTarget } from "../templates/modal-types.js";

export type SspFolderKind = "ghost" | "balloon" | "headline" | "plugin";

export interface SspFolderEntry {
	path: string;
	displayName?: string | null;
	enabled: boolean;
	excludeRandom?: boolean;
	noAutoCheck?: boolean;
	noAutoSwitch?: boolean;
	noAutoUpdate?: boolean;
}

export interface SspFolderConfig {
	ghost: SspFolderEntry[];
	balloon: SspFolderEntry[];
	headline: SspFolderEntry[];
	plugin: SspFolderEntry[];
	selectGhostFolderOnBoot: boolean;
	selectBalloonFolderOnBoot: boolean;
	selectInstallFolder: boolean;
	tempDir: string;
	narDir: string;
}

const FOLDER_CONFIG_STORAGE_KEY = "nanai_ssp_folder_config";

const KIND_LABELS: Record<SspFolderKind, string> = {
	ghost: "ゴースト",
	balloon: "バルーン",
	headline: "ヘッドライン",
	plugin: "プラグイン",
};

function createDefaultConfig(): SspFolderConfig {
	return {
		ghost: [{ path: "assets/ghost", displayName: "標準", enabled: true }],
		balloon: [{ path: "assets/balloon", displayName: "標準", enabled: true }],
		headline: [{ path: "assets/headline", displayName: "標準", enabled: true }],
		plugin: [{ path: "assets/plugin", displayName: "標準", enabled: true }],
		selectGhostFolderOnBoot: false,
		selectBalloonFolderOnBoot: false,
		selectInstallFolder: false,
		tempDir: "temp",
		narDir: "nar",
	};
}

export async function loadSspFolderConfig(): Promise<SspFolderConfig> {
	if (isTauriAvailable()) {
		try {
			return await invoke<SspFolderConfig>("get_ssp_folder_config");
		} catch {
			// フォールバック
		}
	}
	const raw = getProfileState(FOLDER_CONFIG_STORAGE_KEY);
	if (raw) {
		try {
			return JSON.parse(raw) as SspFolderConfig;
		} catch {
			// ignore
		}
	}
	return createDefaultConfig();
}

export async function saveSspFolderConfig(
	config: SspFolderConfig,
): Promise<SspFolderConfig> {
	setProfileState(FOLDER_CONFIG_STORAGE_KEY, JSON.stringify(config));
	if (isTauriAvailable()) {
		return await invoke<SspFolderConfig>("save_ssp_folder_config", { config });
	}
	return config;
}

export function setupSspFolderHandlers(app: AppModalTarget | null): void {
	const mainStatusEl = document.getElementById("ssp-folder-main-status");
	const selectGhostBootEl = document.getElementById(
		"ssp-select-ghost-folder-boot",
	) as HTMLInputElement | null;
	const selectBalloonBootEl = document.getElementById(
		"ssp-select-balloon-folder-boot",
	) as HTMLInputElement | null;
	const selectInstallEl = document.getElementById(
		"ssp-select-install-folder",
	) as HTMLInputElement | null;
	const tempInputEl = document.getElementById(
		"ssp-temp-dir-input",
	) as HTMLInputElement | null;
	const narInputEl = document.getElementById(
		"ssp-nar-dir-input",
	) as HTMLInputElement | null;

	const editorDialog = document.getElementById("ssp-folder-editor-dialog");
	const editorTitle = document.getElementById("ssp-folder-editor-title");
	const editorList = document.getElementById("ssp-folder-editor-list");
	const perItemOpts = document.getElementById("ssp-folder-per-item-options");
	const optExcludeRandom = document.getElementById(
		"ssp-folder-opt-exclude-random",
	) as HTMLInputElement | null;
	const optNoAutoCheck = document.getElementById(
		"ssp-folder-opt-no-auto-check",
	) as HTMLInputElement | null;
	const optNoAutoSwitch = document.getElementById(
		"ssp-folder-opt-no-auto-switch",
	) as HTMLInputElement | null;
	const optNoAutoUpdate = document.getElementById(
		"ssp-folder-opt-no-auto-update",
	) as HTMLInputElement | null;

	if (!mainStatusEl && !editorDialog) return;

	let currentConfig: SspFolderConfig = createDefaultConfig();
	let activeKind: SspFolderKind = "ghost";
	let draftEntries: SspFolderEntry[] = [];
	let selectedIndex = 0;

	const setStatus = (msg: string) => {
		if (mainStatusEl) mainStatusEl.textContent = msg;
	};

	const renderSummary = () => {
		for (const kind of [
			"ghost",
			"balloon",
			"headline",
			"plugin",
		] as SspFolderKind[]) {
			const el = document.getElementById(`ssp-folder-summary-${kind}`);
			if (!el) continue;
			const list = currentConfig[kind] || [];
			const enabledCount = list.filter((e) => e.enabled).length;
			el.textContent = `有効 ${enabledCount} / ${list.length} 件`;
		}
		if (selectGhostBootEl) {
			selectGhostBootEl.checked = Boolean(
				currentConfig.selectGhostFolderOnBoot,
			);
		}
		if (selectBalloonBootEl) {
			selectBalloonBootEl.checked = Boolean(
				currentConfig.selectBalloonFolderOnBoot,
			);
		}
		if (selectInstallEl) {
			selectInstallEl.checked = Boolean(currentConfig.selectInstallFolder);
		}
		if (tempInputEl) tempInputEl.value = currentConfig.tempDir || "";
		if (narInputEl) narInputEl.value = currentConfig.narDir || "";
	};

	const syncPerItemCheckboxes = () => {
		const entry = draftEntries[selectedIndex];
		const showRandom = activeKind === "ghost" || activeKind === "balloon";
		const showGhostOnly = activeKind === "ghost";
		if (perItemOpts) {
			perItemOpts.style.display = showRandom ? "flex" : "none";
		}
		document
			.querySelectorAll<HTMLElement>(".ssp-folder-ghost-only-opt")
			.forEach((el) => {
				el.style.display = showGhostOnly ? "block" : "none";
			});
		if (optExcludeRandom) {
			optExcludeRandom.checked = Boolean(entry?.excludeRandom);
			optExcludeRandom.disabled = !entry;
		}
		if (optNoAutoCheck) {
			optNoAutoCheck.checked = Boolean(entry?.noAutoCheck);
			optNoAutoCheck.disabled = !entry;
		}
		if (optNoAutoSwitch) {
			optNoAutoSwitch.checked = Boolean(entry?.noAutoSwitch);
			optNoAutoSwitch.disabled = !entry;
		}
		if (optNoAutoUpdate) {
			optNoAutoUpdate.checked = Boolean(entry?.noAutoUpdate);
			optNoAutoUpdate.disabled = !entry;
		}
	};

	const renderEditorList = () => {
		if (!editorList) return;
		editorList.innerHTML = "";
		if (selectedIndex >= draftEntries.length) {
			selectedIndex = Math.max(0, draftEntries.length - 1);
		}
		draftEntries.forEach((entry, idx) => {
			const row = document.createElement("div");
			row.style.display = "flex";
			row.style.alignItems = "center";
			row.style.gap = "6px";
			row.style.padding = "2px 4px";
			row.style.cursor = "pointer";
			row.style.background = idx === selectedIndex ? "#dbeafe" : "transparent";

			const cb = document.createElement("input");
			cb.type = "checkbox";
			cb.checked = entry.enabled;
			cb.addEventListener("click", (e) => e.stopPropagation());
			cb.addEventListener("change", () => {
				const enabledCount = draftEntries.filter((x) => x.enabled).length;
				if (!cb.checked && enabledCount <= 1 && entry.enabled) {
					cb.checked = true;
					setStatus("有効なフォルダが1つだけのときは外せません。");
					return;
				}
				entry.enabled = cb.checked;
			});

			const nameSpan = document.createElement("span");
			nameSpan.style.fontWeight = "bold";
			nameSpan.style.minWidth = "72px";
			nameSpan.textContent = entry.displayName || "(無題)";

			const pathSpan = document.createElement("span");
			pathSpan.style.flex = "1";
			pathSpan.style.color = "#475569";
			pathSpan.style.wordBreak = "break-all";
			pathSpan.textContent = entry.path;

			row.addEventListener("click", () => {
				selectedIndex = idx;
				renderEditorList();
			});

			row.appendChild(cb);
			row.appendChild(nameSpan);
			row.appendChild(pathSpan);
			editorList.appendChild(row);
		});
		syncPerItemCheckboxes();
	};

	const openEditor = (kind: SspFolderKind) => {
		activeKind = kind;
		draftEntries = (currentConfig[kind] || []).map((e) => ({ ...e }));
		selectedIndex = 0;
		if (editorTitle) {
			editorTitle.textContent = `フォルダ設定 - ${KIND_LABELS[kind]}`;
		}
		if (editorDialog) {
			editorDialog.style.display = "block";
		}
		renderEditorList();
	};

	const pickDirectory = async (): Promise<string | null> => {
		if (isTauriAvailable()) {
			const { open } = await import("@tauri-apps/plugin-dialog");
			const picked = await open({ directory: true, multiple: false });
			return typeof picked === "string" ? picked : null;
		}
		const manual = globalThis.prompt?.("フォルダパスを入力してください:");
		return manual?.trim() || null;
	};

	const persistCurrent = async (message?: string) => {
		try {
			currentConfig = await saveSspFolderConfig(currentConfig);
			renderSummary();
			if (message) setStatus(message);
		} catch (e) {
			setStatus(`保存失敗: ${String(e)}`);
		}
	};

	void loadSspFolderConfig()
		.then((cfg) => {
			if (!cfg) return;
			currentConfig = cfg;
			renderSummary();
		})
		.catch(() => {});

	document
		.querySelectorAll<HTMLElement>(".ssp-folder-edit-btn")
		.forEach((btn) => {
			btn.addEventListener("click", () => {
				const kind = btn.dataset.kind as SspFolderKind | undefined;
				if (kind) openEditor(kind);
			});
		});

	document
		.querySelectorAll<HTMLElement>(".ssp-folder-reload-btn")
		.forEach((btn) => {
			btn.addEventListener("click", async () => {
				const kind = btn.dataset.kind as SspFolderKind | undefined;
				if (!kind) return;
				if (kind === "ghost") {
					await app?.ghostController?.scanGhosts?.();
				}
				setStatus(`${KIND_LABELS[kind]}フォルダを再読み込みしました。`);
			});
		});

	document
		.getElementById("ssp-folder-add-btn")
		?.addEventListener("click", async () => {
			const dir = await pickDirectory();
			if (!dir) return;
			draftEntries.push({ path: dir, enabled: true });
			selectedIndex = draftEntries.length - 1;
			renderEditorList();
		});

	document
		.getElementById("ssp-folder-change-btn")
		?.addEventListener("click", async () => {
			const entry = draftEntries[selectedIndex];
			if (!entry) return;
			const dir = await pickDirectory();
			if (!dir) return;
			entry.path = dir;
			renderEditorList();
		});

	document
		.getElementById("ssp-folder-edit-path-btn")
		?.addEventListener("click", () => {
			const entry = draftEntries[selectedIndex];
			if (!entry) return;
			const next = globalThis.prompt?.(
				"フォルダパスを入力してください:",
				entry.path,
			);
			if (next?.trim()) {
				entry.path = next.trim();
				renderEditorList();
			}
		});

	document
		.getElementById("ssp-folder-rename-btn")
		?.addEventListener("click", () => {
			const entry = draftEntries[selectedIndex];
			if (!entry) return;
			const next = globalThis.prompt?.(
				"グループ表示名を入力してください（空で解除）:",
				entry.displayName || "",
			);
			if (next !== null && next !== undefined) {
				entry.displayName = next.trim() || null;
				renderEditorList();
			}
		});

	document
		.getElementById("ssp-folder-delete-btn")
		?.addEventListener("click", () => {
			if (draftEntries.length <= 1) {
				setStatus("最後の1件は削除できません。");
				return;
			}
			draftEntries.splice(selectedIndex, 1);
			if (!draftEntries.some((e) => e.enabled) && draftEntries[0]) {
				draftEntries[0].enabled = true;
			}
			selectedIndex = Math.max(0, selectedIndex - 1);
			renderEditorList();
		});

	document
		.getElementById("ssp-folder-up-btn")
		?.addEventListener("click", () => {
			if (selectedIndex <= 0) return;
			const [item] = draftEntries.splice(selectedIndex, 1);
			draftEntries.splice(selectedIndex - 1, 0, item);
			selectedIndex -= 1;
			renderEditorList();
		});

	document
		.getElementById("ssp-folder-down-btn")
		?.addEventListener("click", () => {
			if (selectedIndex >= draftEntries.length - 1) return;
			const [item] = draftEntries.splice(selectedIndex, 1);
			draftEntries.splice(selectedIndex + 1, 0, item);
			selectedIndex += 1;
			renderEditorList();
		});

	optExcludeRandom?.addEventListener("change", () => {
		const entry = draftEntries[selectedIndex];
		if (entry) entry.excludeRandom = optExcludeRandom.checked;
	});
	optNoAutoCheck?.addEventListener("change", () => {
		const entry = draftEntries[selectedIndex];
		if (entry) entry.noAutoCheck = optNoAutoCheck.checked;
	});
	optNoAutoSwitch?.addEventListener("change", () => {
		const entry = draftEntries[selectedIndex];
		if (entry) entry.noAutoSwitch = optNoAutoSwitch.checked;
	});
	optNoAutoUpdate?.addEventListener("change", () => {
		const entry = draftEntries[selectedIndex];
		if (entry) entry.noAutoUpdate = optNoAutoUpdate.checked;
	});

	document
		.getElementById("ssp-folder-editor-ok-btn")
		?.addEventListener("click", async () => {
			currentConfig[activeKind] = draftEntries;
			if (editorDialog) editorDialog.style.display = "none";
			await persistCurrent(
				`${KIND_LABELS[activeKind]}のフォルダ設定を保存しました。`,
			);
		});

	document
		.getElementById("ssp-folder-editor-cancel-btn")
		?.addEventListener("click", () => {
			if (editorDialog) editorDialog.style.display = "none";
		});

	selectGhostBootEl?.addEventListener("change", () => {
		currentConfig.selectGhostFolderOnBoot = selectGhostBootEl.checked;
		void persistCurrent();
	});
	selectBalloonBootEl?.addEventListener("change", () => {
		currentConfig.selectBalloonFolderOnBoot = selectBalloonBootEl.checked;
		void persistCurrent();
	});
	selectInstallEl?.addEventListener("change", () => {
		currentConfig.selectInstallFolder = selectInstallEl.checked;
		void persistCurrent();
	});
	tempInputEl?.addEventListener("change", () => {
		currentConfig.tempDir = tempInputEl.value.trim();
		void persistCurrent("一時ファイル保存場所を更新しました。");
	});
	narInputEl?.addEventListener("change", () => {
		currentConfig.narDir = narInputEl.value.trim();
		void persistCurrent("NARダウンロード場所を更新しました。");
	});

	document
		.getElementById("ssp-temp-dir-default-btn")
		?.addEventListener("click", () => {
			currentConfig.tempDir = "";
			void persistCurrent("一時ファイル保存場所を標準に戻しました。");
		});
	document
		.getElementById("ssp-nar-dir-default-btn")
		?.addEventListener("click", () => {
			currentConfig.narDir = "";
			void persistCurrent("NARダウンロード場所を標準に戻しました。");
		});
	document
		.getElementById("ssp-temp-dir-browse-btn")
		?.addEventListener("click", async () => {
			const dir = await pickDirectory();
			if (dir) {
				currentConfig.tempDir = dir;
				void persistCurrent("一時ファイル保存場所を更新しました。");
			}
		});
	document
		.getElementById("ssp-nar-dir-browse-btn")
		?.addEventListener("click", async () => {
			const dir = await pickDirectory();
			if (dir) {
				currentConfig.narDir = dir;
				void persistCurrent("NARダウンロード場所を更新しました。");
			}
		});
}
