/**
 * @file modal-explorer.js
 * @brief ゴーストエクスプローラモーダルのリスナーおよびテーブル描画・操作ロジック
 */

import { confirmBalloonSwitch } from "../../core/actions/balloon-recommend-guard.js";
import { getProfileState, setProfileState } from "../../core/app-settings.js";
import { AppConfig } from "../../core/config.js";
import { invoke, isTauriAvailable } from "../../core/tauri-helper.js";
import type {
	AppModalTarget,
	ModalManagerHost,
} from "../templates/modal-types.js";
import {
	loadSspFolderConfig,
	type SspFolderEntry,
} from "./modal-settings-folder.js";

export const EXPLORER_FAVORITES_KEY = "explorer_favorites";
export const EXPLORER_FAVORITES_ONLY_KEY = "explorer_favorites_only";

export type ExplorerKind = "ghost" | "balloon";

/** SSP 2.9.54: ゴースト専用バルーン用の「人影の入った吹き出し」アイコン */
export const PRIVATE_BALLOON_ICON_SVG = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7.2L4.2 14v-2.5H4.5a2 2 0 0 1-2-2v-6z"/><circle cx="8" cy="5.2" r="1.4" fill="currentColor" stroke="none"/><path d="M5.6 9.3c.4-1.3 1.3-2 2.4-2s2 .7 2.4 2" fill="currentColor" stroke="none"/></svg>`;

/** 共有バルーン用の標準アイコン */
export const SHARED_BALLOON_ICON_SVG = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7.2L4.2 14v-2.5H4.5a2 2 0 0 1-2-2v-6z"/></svg>`;

export interface ExplorerGhostInfo {
	name: string;
	craftman?: string;
	path?: string;
	group?: string;
	install_date?: string;
	update_date?: string;
	update_result?: string;
	sakura_name?: string;
	kero_name?: string;
	[key: string]: unknown;
}

export interface ExplorerBalloonInfo {
	dir_name: string;
	name: string;
	path?: string;
	is_private?: boolean;
	descript?: Record<string, string>;
	[key: string]: unknown;
}

export interface ExplorerOptions {
	startupSelectMode?: boolean;
	lastGhosts?: string[];
	initialKind?: ExplorerKind;
}

export function getGhostFavoriteKey(ghost: ExplorerGhostInfo): string {
	return String(ghost.path || ghost.name || "").trim();
}

function escapeHtml(raw: string): string {
	return raw
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;");
}

function normalizeSearchText(raw: string): string {
	return raw
		.normalize("NFKC")
		.toLowerCase()
		.replace(/[\u30a1-\u30f6]/g, (ch) =>
			String.fromCharCode(ch.charCodeAt(0) - 0x60),
		);
}

function matchesSearchTerms(
	ghost: ExplorerGhostInfo,
	terms: string[],
): boolean {
	if (terms.length === 0) return true;
	const fields = [
		ghost.name,
		ghost.craftman,
		ghost.path,
		ghost.sakura_name,
		ghost.kero_name,
	].map((value) => normalizeSearchText(String(value || "")));
	return terms.every((term) => fields.some((field) => field.includes(term)));
}

function resolveLastBootSet(options?: ExplorerOptions): Set<string> {
	const result = new Set<string>();
	if (Array.isArray(options?.lastGhosts)) {
		for (const name of options.lastGhosts) {
			const trimmed = String(name || "").trim();
			if (trimmed) result.add(trimmed);
		}
		if (result.size > 0) return result;
	}
	const stateLastGhosts = AppConfig.state?.last_ghosts;
	if (Array.isArray(stateLastGhosts)) {
		for (const name of stateLastGhosts) {
			const trimmed = String(name || "").trim();
			if (trimmed) result.add(trimmed);
		}
		if (result.size > 0) return result;
	}
	const stateLastGhost = AppConfig.state?.last_ghost;
	if (typeof stateLastGhost === "string" && stateLastGhost.trim()) {
		result.add(stateLastGhost.trim());
		return result;
	}
	const profileLastGhost = getProfileState("last_ghost");
	if (profileLastGhost?.trim()) {
		result.add(profileLastGhost.trim());
	}
	return result;
}

function loadFavoriteKeys(): Set<string> {
	const raw = getProfileState(EXPLORER_FAVORITES_KEY);
	if (!raw) return new Set();
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!Array.isArray(parsed)) return new Set();
		return new Set(
			parsed
				.filter((item): item is string => typeof item === "string")
				.map((item) => item.trim())
				.filter(Boolean),
		);
	} catch {
		return new Set();
	}
}

function saveFavoriteKeys(keys: Set<string>): void {
	setProfileState(EXPLORER_FAVORITES_KEY, JSON.stringify(Array.from(keys)));
}

export function setupExplorerListeners(
	modalManager: ModalManagerHost,
	app: AppModalTarget | null,
	options?: ExplorerOptions,
) {
	const rows = modalManager.content?.querySelector("#explorer-rows");
	const status = modalManager.content?.querySelector("#explorer-status");
	const search = modalManager.content?.querySelector(
		"#explorer-search",
	) as HTMLInputElement | null;
	const favOnlyCheckbox = modalManager.content?.querySelector(
		"#explorer-fav-only",
	) as HTMLInputElement | null;
	const moveFolderBtn = modalManager.content?.querySelector(
		"#explorer-move-folder-btn",
	) as HTMLButtonElement | null;
	const kindGhostTab = modalManager.content?.querySelector(
		"#explorer-kind-ghost",
	) as HTMLButtonElement | null;
	const kindBalloonTab = modalManager.content?.querySelector(
		"#explorer-kind-balloon",
	) as HTMLButtonElement | null;
	const startupSelectMode = Boolean(options?.startupSelectMode);
	const lastBootSet = resolveLastBootSet(options);
	let activeKind: ExplorerKind =
		options?.initialKind === "balloon" ? "balloon" : "ghost";
	let ghosts: ExplorerGhostInfo[] = [];
	let balloons: ExplorerBalloonInfo[] = [];
	let ghostFolderEntries: SspFolderEntry[] = [];
	let balloonFolderEntries: SspFolderEntry[] = [];
	let selected: ExplorerGhostInfo | null = null;
	let selectedBalloon: ExplorerBalloonInfo | null = null;
	const selectedNames = new Set<string>();
	const selectedBalloonKeys = new Set<string>();
	let sortKey = "name";
	let sortAsc = true;
	let _searchIndex = -1;
	const favoriteKeys = loadFavoriteKeys();
	let favoritesOnly = getProfileState(EXPLORER_FAVORITES_ONLY_KEY) === "true";

	const getBalloonKey = (b: ExplorerBalloonInfo): string =>
		`${b.is_private ? "private:" : "shared:"}${b.path || b.dir_name || b.name}`;

	const isBalloonInUse = (b: ExplorerBalloonInfo): boolean => {
		const activeTheme = String(app?.currentBalloonTheme || "")
			.trim()
			.toLowerCase();
		if (!activeTheme) return false;
		return (
			activeTheme ===
				String(b.dir_name || "")
					.trim()
					.toLowerCase() ||
			activeTheme ===
				String(b.name || "")
					.trim()
					.toLowerCase()
		);
	};

	const getSelectedBalloons = (): ExplorerBalloonInfo[] => {
		if (selectedBalloonKeys.size > 0) {
			return balloons.filter((b) => selectedBalloonKeys.has(getBalloonKey(b)));
		}
		return selectedBalloon ? [selectedBalloon] : [];
	};

	const updateKindTabUi = () => {
		kindGhostTab?.classList?.toggle?.("is-active", activeKind === "ghost");
		kindGhostTab?.setAttribute?.(
			"aria-selected",
			activeKind === "ghost" ? "true" : "false",
		);
		kindBalloonTab?.classList?.toggle?.("is-active", activeKind === "balloon");
		kindBalloonTab?.setAttribute?.(
			"aria-selected",
			activeKind === "balloon" ? "true" : "false",
		);
	};

	const updateMoveFolderButtonState = () => {
		if (!moveFolderBtn) return;
		if (activeKind === "ghost") {
			moveFolderBtn.disabled = ghostFolderEntries.length <= 1;
			moveFolderBtn.title =
				ghostFolderEntries.length <= 1
					? "移動先の読み込みフォルダが2つ以上必要です"
					: "選択したゴーストを別のフォルダへ移動";
			return;
		}
		const targets = getSelectedBalloons();
		if (targets.some((b) => Boolean(b.is_private))) {
			moveFolderBtn.disabled = true;
			moveFolderBtn.title = "ゴーストの専用バルーンはフォルダ移動の対象外です";
		} else if (targets.some((b) => isBalloonInUse(b))) {
			moveFolderBtn.disabled = true;
			moveFolderBtn.title = "使用中のバルーンはフォルダ移動できません";
		} else if (balloonFolderEntries.length <= 1) {
			moveFolderBtn.disabled = true;
			moveFolderBtn.title = "移動先の読み込みフォルダが2つ以上必要です";
		} else {
			moveFolderBtn.disabled = targets.length === 0;
			moveFolderBtn.title = "選択したバルーンを別のフォルダへ移動";
		}
	};

	if (favOnlyCheckbox) {
		favOnlyCheckbox.checked = favoritesOnly;
	}

	const isFavorite = (ghost: ExplorerGhostInfo): boolean => {
		const key = getGhostFavoriteKey(ghost);
		return key ? favoriteKeys.has(key) : false;
	};

	const toggleFavorite = (ghost: ExplorerGhostInfo): void => {
		const key = getGhostFavoriteKey(ghost);
		if (!key) return;
		if (favoriteKeys.has(key)) {
			favoriteKeys.delete(key);
		} else {
			favoriteKeys.add(key);
		}
		saveFavoriteKeys(favoriteKeys);
		render();
	};

	const toggleFavoritesForSelection = (): void => {
		const targets =
			selectedNames.size > 0
				? ghosts.filter((g) => selectedNames.has(g.name))
				: selected
					? [selected]
					: [];
		if (targets.length === 0) return;
		const hasUnregistered = targets.some((g) => !isFavorite(g));
		for (const target of targets) {
			const key = getGhostFavoriteKey(target);
			if (!key) continue;
			if (hasUnregistered) {
				favoriteKeys.add(key);
			} else {
				favoriteKeys.delete(key);
			}
		}
		saveFavoriteKeys(favoriteKeys);
		render();
	};

	const format = (value: unknown) => {
		if (!value) return "—";
		const str = String(value);
		if (str.startsWith("1970")) return "—";
		return str;
	};
	const updateSortHeaderIndicators = () => {
		modalManager.content
			?.querySelectorAll<HTMLElement>("th[data-sort]")
			.forEach((header) => {
				const baseLabel =
					header.dataset.label ||
					(header.textContent ?? "").replace(/ [▲▼]$/, "");
				header.dataset.label = baseLabel;
				if (header.dataset.sort === sortKey) {
					header.textContent = `${baseLabel} ${sortAsc ? "▲" : "▼"}`;
				} else {
					header.textContent = baseLabel;
				}
			});
	};
	const resolveGhostGroup = (ghost: ExplorerGhostInfo): string | undefined => {
		if (ghost.group) return ghost.group;
		const gPath = String(ghost.path || "")
			.replaceAll("\\", "/")
			.toLowerCase();
		if (!gPath) return undefined;
		const matched = ghostFolderEntries.find((entry) => {
			const ePath = entry.path.replaceAll("\\", "/").toLowerCase();
			return ePath && gPath.startsWith(ePath);
		});
		return matched?.displayName || undefined;
	};

	const resolveBalloonGroup = (
		balloon: ExplorerBalloonInfo,
	): string | undefined => {
		if (balloon.is_private) return "専用バルーン";
		const bPath = String(balloon.path || "")
			.replaceAll("\\", "/")
			.toLowerCase();
		if (!bPath) return undefined;
		const matched = balloonFolderEntries.find((entry) => {
			const ePath = entry.path.replaceAll("\\", "/").toLowerCase();
			return ePath && bPath.startsWith(ePath);
		});
		return matched?.displayName || undefined;
	};

	const renderBalloons = () => {
		if (!rows) return;
		updateKindTabUi();
		updateSortHeaderIndicators();
		const terms = normalizeSearchText(String(search?.value || "").trim())
			.split(/\s+/)
			.filter(Boolean);
		const hasSearchQuery = terms.length > 0;
		const list = balloons
			.filter((balloon) => {
				if (!hasSearchQuery) return true;
				const craftman =
					balloon.descript?.craftman || balloon.descript?.craftmanw || "";
				const fields = [
					balloon.name,
					balloon.dir_name,
					craftman,
					balloon.path,
					balloon.is_private ? "専用バルーン" : "",
				].map((v) => normalizeSearchText(String(v || "")));
				return terms.every((term) => fields.some((f) => f.includes(term)));
			})
			.sort((a, b) => {
				// 専用バルーンを常に先頭ブロックへ寄せる (SSP 2.9.54)
				const privDiff = (a.is_private ? 0 : 1) - (b.is_private ? 0 : 1);
				if (privDiff !== 0) return privDiff;
				const getVal = (item: ExplorerBalloonInfo): string => {
					if (sortKey === "craftman") {
						return String(
							item.descript?.craftman || item.descript?.craftmanw || "",
						);
					}
					if (sortKey === "path")
						return String(item.path || item.dir_name || "");
					if (sortKey === "group")
						return String(resolveBalloonGroup(item) || "");
					return String(item.name || item.dir_name || "");
				};
				return (
					(getVal(a).localeCompare(getVal(b), "ja") ||
						String(a.name || "").localeCompare(String(b.name || ""), "ja")) *
					(sortAsc ? 1 : -1)
				);
			});

		rows.innerHTML = "";
		list.forEach((balloon, rowIdx) => {
			const key = getBalloonKey(balloon);
			const tr = document.createElement("tr");
			const isSelected =
				selectedBalloonKeys.size > 0
					? selectedBalloonKeys.has(key)
					: selectedBalloon !== null && getBalloonKey(selectedBalloon) === key;
			tr.className = isSelected ? "is-selected" : "";

			const iconHtml = balloon.is_private
				? `<span class="explorer-balloon-icon explorer-private-balloon-icon" title="ゴースト専用バルーン (フォルダ移動対象外)" aria-label="ゴースト専用バルーン">${PRIVATE_BALLOON_ICON_SVG}</span>`
				: `<span class="explorer-balloon-icon explorer-shared-balloon-icon" title="共有バルーン" aria-label="共有バルーン">${SHARED_BALLOON_ICON_SVG}</span>`;
			const badgeHtml = balloon.is_private
				? `<span class="explorer-private-badge" title="ゴースト専用バルーン">専用</span>`
				: "";
			const dispName = balloon.name || balloon.dir_name;
			const craftman =
				balloon.descript?.craftman || balloon.descript?.craftmanw || "";
			const favCell = `<td class="explorer-fav-cell">${iconHtml}</td>`;
			const nameCell = `<td title="${escapeHtml(dispName)}">${escapeHtml(format(dispName))}${badgeHtml}</td>`;
			const restCells = [
				craftman,
				balloon.path || balloon.dir_name,
				resolveBalloonGroup(balloon),
				undefined,
				undefined,
				undefined,
				undefined,
				undefined,
			]
				.map(
					(value) =>
						`<td title="${escapeHtml(String(value || ""))}">${escapeHtml(format(value))}</td>`,
				)
				.join("");
			tr.innerHTML = `${favCell}${nameCell}${restCells}`;

			tr.addEventListener("click", (ev) => {
				const mouseEv = ev as MouseEvent | undefined;
				if (mouseEv?.ctrlKey || mouseEv?.metaKey) {
					if (selectedBalloonKeys.has(key)) {
						selectedBalloonKeys.delete(key);
					} else {
						selectedBalloonKeys.add(key);
					}
					selectedBalloon = balloon;
				} else if (mouseEv?.shiftKey && selectedBalloon) {
					const anchorKey = getBalloonKey(selectedBalloon);
					const anchorIdx = list.findIndex(
						(b) => getBalloonKey(b) === anchorKey,
					);
					if (anchorIdx >= 0) {
						const [start, end] =
							anchorIdx <= rowIdx ? [anchorIdx, rowIdx] : [rowIdx, anchorIdx];
						selectedBalloonKeys.clear();
						for (let i = start; i <= end; i++) {
							selectedBalloonKeys.add(getBalloonKey(list[i]));
						}
					} else {
						selectedBalloonKeys.clear();
						selectedBalloonKeys.add(key);
						selectedBalloon = balloon;
					}
				} else {
					selectedBalloonKeys.clear();
					selectedBalloonKeys.add(key);
					selectedBalloon = balloon;
				}
				renderBalloons();
			});

			tr.addEventListener("dblclick", async (ev) => {
				const mouseEv = ev as MouseEvent | undefined;
				if (mouseEv?.ctrlKey || mouseEv?.shiftKey) return;
				const currentGhostName = app?.ghostController?.currentGhost?.name;
				if (await confirmBalloonSwitch(currentGhostName, balloon.dir_name)) {
					await app?.setBalloonTheme?.(balloon.dir_name);
					modalManager.hide();
				}
			});
			rows.appendChild(tr);
		});

		updateMoveFolderButtonState();
		if (status) {
			const privateCount = list.filter((b) => Boolean(b.is_private)).length;
			const suffix = privateCount > 0 ? `（うち専用: ${privateCount} 件）` : "";
			status.textContent = `${list.length} 件${suffix}`;
		}
	};

	const render = () => {
		if (activeKind === "balloon") {
			renderBalloons();
			return;
		}
		if (!rows) return;
		updateKindTabUi();
		updateMoveFolderButtonState();
		updateSortHeaderIndicators();
		const terms = normalizeSearchText(String(search?.value || "").trim())
			.split(/\s+/)
			.filter(Boolean);
		const hasSearchQuery = terms.length > 0;
		const list = ghosts
			.filter((ghost) => {
				if (hasSearchQuery && !matchesSearchTerms(ghost, terms)) {
					return false;
				}
				if (favoritesOnly) {
					if (isFavorite(ghost)) return true;
					// 起動時選択モードかつ検索語が空のときは、前回起動リストを例外表示して利便性を保つ
					if (
						startupSelectMode &&
						!hasSearchQuery &&
						lastBootSet.has(ghost.name)
					) {
						return true;
					}
					return false;
				}
				return true;
			})
			.sort((a, b) => {
				if (sortKey === "favorite") {
					const leftFav = isFavorite(a) ? 0 : 1;
					const rightFav = isFavorite(b) ? 0 : 1;
					const favCmp = (leftFav - rightFav) * (sortAsc ? 1 : -1);
					if (favCmp !== 0) return favCmp;
					return a.name.localeCompare(b.name, "ja");
				}
				const left = String(a[sortKey] || "");
				const right = String(b[sortKey] || "");
				return (
					(left.localeCompare(right, "ja") ||
						a.name.localeCompare(b.name, "ja")) * (sortAsc ? 1 : -1)
				);
			});
		rows.innerHTML = "";
		const visibleNames = new Set<string>();
		list.forEach((ghost, rowIdx) => {
			visibleNames.add(ghost.name);
			const tr = document.createElement("tr");
			const fav = isFavorite(ghost);
			const isSelected =
				selectedNames.size > 0
					? selectedNames.has(ghost.name)
					: ghost.name === selected?.name;
			const isLastBootException =
				startupSelectMode &&
				favoritesOnly &&
				!hasSearchQuery &&
				!fav &&
				lastBootSet.has(ghost.name);
			tr.className = isSelected ? "is-selected" : "";
			const favCell = `<td class="explorer-fav-cell"><button type="button" class="explorer-fav-btn${fav ? " is-favorite" : ""}" aria-pressed="${fav ? "true" : "false"}" title="${fav ? "お気に入り解除 (Ctrl+D)" : "お気に入り登録 (Ctrl+D)"}">${fav ? "♥" : "♡"}</button></td>`;
			const nameTitle = escapeHtml(String(ghost.name || ""));
			const nameBadge = isLastBootException
				? `<span class="explorer-last-boot-badge">前回起動</span>`
				: "";
			const nameCell = `<td title="${nameTitle}">${escapeHtml(format(ghost.name))}${nameBadge}</td>`;
			const restCells = [
				ghost.craftman,
				ghost.path,
				resolveGhostGroup(ghost),
				ghost.install_date,
				ghost.update_date,
				ghost.update_result,
				ghost.sakura_name,
				ghost.kero_name,
			]
				.map(
					(value) =>
						`<td title="${escapeHtml(String(value || ""))}">${escapeHtml(format(value))}</td>`,
				)
				.join("");
			tr.innerHTML = `${favCell}${nameCell}${restCells}`;
			const favBtn = tr.querySelector?.(".explorer-fav-btn");
			favBtn?.addEventListener("click", (e) => {
				e.stopPropagation();
				selected = ghost;
				if (selectedNames.size === 0) {
					selectedNames.add(ghost.name);
				}
				toggleFavorite(ghost);
			});
			favBtn?.addEventListener("dblclick", (e) => {
				e.stopPropagation();
			});
			tr.addEventListener("click", (ev) => {
				const mouseEv = ev as MouseEvent | undefined;
				if (mouseEv?.ctrlKey || mouseEv?.metaKey) {
					if (selectedNames.has(ghost.name)) {
						selectedNames.delete(ghost.name);
					} else {
						selectedNames.add(ghost.name);
					}
					selected = ghost;
				} else if (mouseEv?.shiftKey && selected) {
					const anchorIdx = list.findIndex((g) => g.name === selected?.name);
					if (anchorIdx >= 0) {
						const [start, end] =
							anchorIdx <= rowIdx ? [anchorIdx, rowIdx] : [rowIdx, anchorIdx];
						selectedNames.clear();
						for (let i = start; i <= end; i++) {
							selectedNames.add(list[i].name);
						}
					} else {
						selectedNames.clear();
						selectedNames.add(ghost.name);
						selected = ghost;
					}
				} else {
					selectedNames.clear();
					selectedNames.add(ghost.name);
					selected = ghost;
				}
				render();
			});
			tr.addEventListener("dblclick", async (ev) => {
				const mouseEv = ev as MouseEvent | undefined;
				if (mouseEv?.ctrlKey || mouseEv?.shiftKey) return;
				await app?.ghostController?.selectGhost?.(ghost.name);
				modalManager.hide();
			});
			rows.appendChild(tr);
		});
		if (status) {
			let hiddenSelectedCount = 0;
			for (const name of selectedNames) {
				if (!visibleNames.has(name)) hiddenSelectedCount++;
			}
			if (hiddenSelectedCount > 0) {
				status.textContent = `${list.length} 件（選択中: ${selectedNames.size} 件 / フィルタ外: ${hiddenSelectedCount} 件）`;
			} else if (selectedNames.size > 1) {
				status.textContent = `${list.length} 件（選択中: ${selectedNames.size} 件）`;
			} else {
				status.textContent = `${list.length} 件`;
			}
		}
	};
	const load = async () => {
		const currentGhostName = app?.ghostController?.currentGhost?.name;
		const [loadedGhosts, loadedBalloons, folderCfg] = await Promise.all([
			app?.ghostController?.scanGhosts?.() as Promise<
				ExplorerGhostInfo[] | undefined
			>,
			isTauriAvailable()
				? invoke<ExplorerBalloonInfo[]>(
						"scan_balloons",
						currentGhostName ? { ghostName: currentGhostName } : undefined,
					).catch(() => null)
				: Promise.resolve(null),
			loadSspFolderConfig().catch(() => null),
		]);
		ghosts = loadedGhosts || [];
		if (Array.isArray(loadedBalloons)) {
			balloons = loadedBalloons;
		} else if (Array.isArray(app?.availableBalloons)) {
			balloons = app.availableBalloons.map((b) => ({
				dir_name: String(b.dir_name || b.name || ""),
				name: String(b.name || b.dir_name || ""),
				path: typeof b.path === "string" ? b.path : undefined,
				is_private: Boolean(b.is_private),
				descript:
					b.descript && typeof b.descript === "object"
						? (b.descript as Record<string, string>)
						: undefined,
			}));
		} else {
			balloons = [];
		}
		ghostFolderEntries = (folderCfg?.ghost || []).filter((e) => e.enabled);
		balloonFolderEntries = (folderCfg?.balloon || []).filter((e) => e.enabled);
		selectedNames.clear();
		if (startupSelectMode && lastBootSet.size > 0) {
			for (const ghost of ghosts) {
				if (lastBootSet.has(ghost.name)) {
					selectedNames.add(ghost.name);
					if (!selected) selected = ghost;
				}
			}
		}
		if (selectedNames.size === 0) {
			selected =
				ghosts.find(
					(ghost) => ghost.name === app?.ghostController?.currentGhost?.name,
				) ||
				ghosts[0] ||
				null;
			if (selected) {
				selectedNames.add(selected.name);
			}
		}
		selectedBalloonKeys.clear();
		selectedBalloon =
			balloons.find((b) => isBalloonInUse(b)) || balloons[0] || null;
		if (selectedBalloon) {
			selectedBalloonKeys.add(getBalloonKey(selectedBalloon));
		}
		updateMoveFolderButtonState();
		render();
	};
	kindGhostTab?.addEventListener("click", () => {
		if (activeKind === "ghost") return;
		activeKind = "ghost";
		render();
	});
	kindBalloonTab?.addEventListener("click", () => {
		if (activeKind === "balloon") return;
		activeKind = "balloon";
		render();
	});
	modalManager.content
		?.querySelector("#explorer-refresh-btn")
		?.addEventListener("click", load);
	search?.addEventListener("input", () => {
		_searchIndex = -1;
		render();
	});
	favOnlyCheckbox?.addEventListener("change", () => {
		favoritesOnly = Boolean(favOnlyCheckbox.checked);
		setProfileState(
			EXPLORER_FAVORITES_ONLY_KEY,
			favoritesOnly ? "true" : "false",
		);
		render();
	});
	if (typeof modalManager.content?.addEventListener === "function") {
		modalManager.content.addEventListener("keydown", (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
				e.preventDefault();
				toggleFavoritesForSelection();
			}
		});
	}

	modalManager.content
		?.querySelectorAll<HTMLElement>("th[data-sort]")
		.forEach((th) => {
			th.addEventListener("click", () => {
				const key = th.dataset.sort;
				if (!key) return;
				if (sortKey === key) {
					sortAsc = !sortAsc;
				} else {
					sortKey = key;
					sortAsc = true;
				}
				render();
			});
		});

	modalManager.content
		?.querySelector("#explorer-switch-btn")
		?.addEventListener("click", async () => {
			if (activeKind === "balloon") {
				if (!selectedBalloon) return;
				const currentGhostName = app?.ghostController?.currentGhost?.name;
				if (
					await confirmBalloonSwitch(currentGhostName, selectedBalloon.dir_name)
				) {
					await app?.setBalloonTheme?.(selectedBalloon.dir_name);
					modalManager.hide();
				}
				return;
			}
			if (!selected) return;
			await app?.ghostController?.selectGhost?.(selected.name);
			modalManager.hide();
		});

	modalManager.content
		?.querySelector("#explorer-close-btn")
		?.addEventListener("click", () => modalManager.hide());

	moveFolderBtn?.addEventListener("click", async () => {
		if (activeKind === "balloon") {
			if (balloonFolderEntries.length <= 1) return;
			const targets = getSelectedBalloons();
			if (targets.length === 0) return;
			if (targets.some((b) => Boolean(b.is_private))) {
				if (status) {
					status.textContent = "ゴーストの専用バルーンはフォルダ移動できません";
				}
				return;
			}
			if (targets.some((b) => isBalloonInUse(b))) {
				if (status) {
					status.textContent = "使用中のバルーンはフォルダ移動できません";
				}
				return;
			}
			const listText = balloonFolderEntries
				.map((e, i) => `${i + 1}: ${e.displayName || e.path} (${e.path})`)
				.join("\n");
			const picked = globalThis.prompt?.(
				`移動先フォルダの番号を選択してください:\n${listText}`,
				"1",
			);
			if (!picked) return;
			const idx = Number.parseInt(picked.trim(), 10) - 1;
			if (
				!Number.isFinite(idx) ||
				idx < 0 ||
				idx >= balloonFolderEntries.length
			) {
				return;
			}
			const destFolder = balloonFolderEntries[idx].path;
			if (!isTauriAvailable()) return;
			try {
				const currentGhostName = app?.ghostController?.currentGhost?.name;
				for (const target of targets) {
					await invoke("move_balloon_to_folder", {
						balloonName: target.dir_name,
						targetFolder: destFolder,
						currentBalloon: app?.currentBalloonTheme || null,
						ghostName: currentGhostName || null,
					});
				}
				await load();
			} catch (e) {
				if (status) status.textContent = `フォルダ移動失敗: ${String(e)}`;
			}
			return;
		}
		if (ghostFolderEntries.length <= 1) return;
		const targets =
			selectedNames.size > 0
				? ghosts.filter((g) => selectedNames.has(g.name))
				: selected
					? [selected]
					: [];
		if (targets.length === 0) return;
		const listText = ghostFolderEntries
			.map((e, i) => `${i + 1}: ${e.displayName || e.path} (${e.path})`)
			.join("\n");
		const picked = globalThis.prompt?.(
			`移動先フォルダの番号を選択してください:\n${listText}`,
			"1",
		);
		if (!picked) return;
		const idx = Number.parseInt(picked.trim(), 10) - 1;
		if (!Number.isFinite(idx) || idx < 0 || idx >= ghostFolderEntries.length) {
			return;
		}
		const destFolder = ghostFolderEntries[idx].path;
		if (!isTauriAvailable()) return;
		try {
			for (const target of targets) {
				await invoke("move_ghost_to_folder", {
					ghostName: target.name,
					targetFolder: destFolder,
				});
			}
			await load();
		} catch (e) {
			if (status) status.textContent = `フォルダ移動失敗: ${String(e)}`;
		}
	});

	load();
}
