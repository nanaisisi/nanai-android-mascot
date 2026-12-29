import {
	getProfileSetting,
	getProfileState,
	resolveDarkModeState,
} from "../../core/app-settings.js";
import { invoke, isTauriAvailable } from "../../core/tauri-helper.js";
import type {
	BalloonMenuItem,
	DressupMenuPayload,
	RecentGhostInput,
} from "../renderers/menu-balloon-dressup-renderer.js";
import type {
	MenuGhostInput,
	MenuShellInput,
} from "../renderers/menu-ghost-shell-renderer.js";

export interface CalendarMenuState {
	alwaysOnTop: boolean;
	alwaysCenter: boolean;
	scale: number;
	skin: string;
	skins: string[];
	sensors: string[];
}

export type PluginMenuItem = string | { name?: string; id?: string };
export type HeadlineMenuItem =
	string | { name?: string; title?: string; url?: string; id?: string };

export interface SubmenuRenderOptions {
	currentSubmenuType: string;
	cachedGhosts: MenuGhostInput[];
	currentGhostName: string | null;
	cachedShells: MenuShellInput[];
	currentShellName: string | null;
	cachedDressup: DressupMenuPayload | null;
	dressupScope: number;
	cachedBalloons: BalloonMenuItem[];
	currentBalloonTheme: string | null;
	cachedRecentGhosts: RecentGhostInput[];
	cachedPlugins?: PluginMenuItem[];
	cachedHeadlines?: HeadlineMenuItem[];
	container?: HTMLElement | null;
	skipDirectInvoke?: boolean;
	hasSyncedBalloons?: boolean;
	hasSyncedShells?: boolean;
	currentShellScale?: number;
	currentBalloonScale?: number;
	calendarState?: CalendarMenuState;
	dispatchSubmenuAction: (action: string, payload?: unknown) => void;
}

/**
 * サブメニューの内容を描画するレンダラ
 */
function readSavedScalePercent(
	settingKey: "shellScale" | "balloonScale",
	legacyKey: string,
): number {
	try {
		const val = getProfileSetting(settingKey);
		if (val !== undefined && val !== null && val !== "") {
			const n = parseInt(String(val), 10);
			if (Number.isFinite(n) && n > 0) return n;
		}
		const saved = getProfileState(legacyKey) || getProfileState(settingKey);
		if (saved) {
			const n = parseInt(saved, 10);
			if (Number.isFinite(n) && n > 0) return n;
		}
	} catch (_e) {}
	return 100;
}

interface ActionMenuItemSpec {
	action?: string;
	payload?: unknown;
	label?: string;
	checked?: boolean;
	disabled?: boolean;
	isHeader?: boolean;
	type?: string;
}

function renderActionMenuItems(
	container: HTMLElement,
	items: ActionMenuItemSpec[],
	dispatchSubmenuAction: (action: string, payload?: unknown) => void,
) {
	items.forEach((item) => {
		if (item.type === "separator") {
			const separator = document.createElement("hr");
			separator.className = "menu-separator";
			container.appendChild(separator);
			return;
		}
		if (item.isHeader) {
			const header = document.createElement("div");
			header.className = "menu-item is-disabled";
			header.style.cssText =
				"font-weight: bold; opacity: 0.5; color: #888888; font-size: 11px; padding: 2px 8px; cursor: not-allowed; user-select: none;";
			header.textContent = item.label || "";
			container.appendChild(header);
			return;
		}

		const btn = document.createElement("button");
		btn.type = "button";
		const isDisabled = Boolean(item.disabled);
		btn.disabled = isDisabled;
		btn.className = `menu-item${item.checked ? " is-current" : ""}${isDisabled ? " is-disabled" : ""}`;
		if (isDisabled) {
			btn.style.cssText = "opacity: 0.5; color: #888888; cursor: not-allowed;";
		}
		btn.innerHTML = `<span class="menu-item-indicator">${item.checked ? "✓" : ""}</span><span class="menu-item-label">${item.label || ""}</span>`;
		if (!isDisabled) {
			btn.addEventListener("click", () => {
				if (item.action) {
					dispatchSubmenuAction(item.action, item.payload);
				}
			});
		}
		container.appendChild(btn);
	});
}

export function renderSubmenuContent({
	currentSubmenuType,
	cachedGhosts,
	currentGhostName,
	cachedShells,
	currentShellName,
	cachedDressup,
	dressupScope,
	cachedBalloons,
	currentBalloonTheme,
	cachedRecentGhosts,
	cachedPlugins = [],
	cachedHeadlines = [],
	container: customContainer,
	skipDirectInvoke = false,
	hasSyncedBalloons = false,
	hasSyncedShells = false,
	currentShellScale,
	currentBalloonScale,
	calendarState,
	dispatchSubmenuAction,
}: SubmenuRenderOptions) {
	const container =
		customContainer ?? document.getElementById("submenu-content");
	if (!container) return;
	container.innerHTML = "";

	if (currentSubmenuType === "ghost" || currentSubmenuType === "call-ghost") {
		const isCall = currentSubmenuType === "call-ghost";
		if (!cachedGhosts || cachedGhosts.length === 0) {
			const empty = document.createElement("div");
			empty.className = "menu-item is-disabled";
			empty.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label">(ゴーストなし)</span>`;
			container.appendChild(empty);
			return;
		}
		cachedGhosts.forEach((ghostItem) => {
			const ghostName =
				typeof ghostItem === "string" ? ghostItem : ghostItem?.name || "";
			const isCurrent = !isCall && ghostName === currentGhostName;
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = `menu-item${isCurrent ? " is-current" : ""}`;
			btn.innerHTML = `<span class="menu-item-indicator">${isCurrent ? "✓" : ""}</span><span class="menu-item-label">${ghostName}</span>`;
			btn.addEventListener("click", () => {
				dispatchSubmenuAction(
					isCall ? "call-ghost" : "switch-ghost",
					ghostName,
				);
			});
			container.appendChild(btn);
		});
	} else if (currentSubmenuType === "shell") {
		if (skipDirectInvoke && !hasSyncedShells && cachedShells.length === 0) {
			container.innerHTML = `<div class="menu-item is-disabled"><span class="menu-item-indicator"></span><span class="menu-item-label">読み込み中...</span></div>`;
			return;
		}
		const activeShell = currentShellName || "master";
		(cachedShells.length > 0 ? cachedShells : ["master"]).forEach(
			(shellItem) => {
				const shellName =
					typeof shellItem === "string"
						? shellItem
						: shellItem?.name || "master";
				const displayName =
					typeof shellItem === "object" && shellItem?.display_name
						? shellItem.display_name
						: shellName;
				const isCurrent = shellName === activeShell;
				const btn = document.createElement("button");
				btn.type = "button";
				btn.className = `menu-item${isCurrent ? " is-current" : ""}`;
				btn.innerHTML = `<span class="menu-item-indicator">${isCurrent ? "✓" : ""}</span><span class="menu-item-label">${displayName}</span>`;
				btn.addEventListener("click", () => {
					dispatchSubmenuAction("switch-shell", shellName);
				});
				container.appendChild(btn);
			},
		);
	} else if (currentSubmenuType === "dressup") {
		const data =
			dressupScope === 1 ? cachedDressup?.kero : cachedDressup?.sakura;
		const categories = data?.categories ?? [];
		if (categories.length === 0) {
			const empty = document.createElement("div");
			empty.className = "menu-item is-disabled";
			empty.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label">(着せ替えパーツなし)</span>`;
			container.appendChild(empty);
		}
		for (const cat of categories) {
			const label = document.createElement("div");
			label.className = "menu-item is-disabled";
			label.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label"><b>${cat.category}</b></span>`;
			container.appendChild(label);

			for (const part of cat.parts) {
				const btn = document.createElement("button");
				btn.type = "button";
				btn.className = `menu-item${part.on ? " is-current" : ""}`;
				btn.innerHTML = `<span class="menu-item-indicator">${part.on ? "✓" : ""}</span><span class="menu-item-label">${part.part}</span>`;
				btn.addEventListener("click", () => {
					dispatchSubmenuAction("dressup-toggle", {
						category: cat.category,
						part: part.part,
						scope: dressupScope,
					});
				});
				container.appendChild(btn);
			}
		}
	} else if (currentSubmenuType === "balloon") {
		const renderBalloons = (balloonsList: BalloonMenuItem[]) => {
			container.innerHTML = "";
			const activeTheme =
				currentBalloonTheme ||
				(typeof document !== "undefined"
					? document.documentElement.getAttribute("data-balloon-theme")
					: null) ||
				getProfileState("nanai_balloon_theme") ||
				"nam";

			const currentNorm = String(activeTheme || "")
				.trim()
				.toLowerCase();

			const resolvedList =
				balloonsList.length > 0
					? balloonsList
					: [
							{ dir_name: "nam", name: "NAMデフォルト+" },
							{
								dir_name: "nam_vertical",
								name: "NAMデフォルト+(頭上)",
							},
						];
			// SSP 2.9.54: 専用バルーンを最上部に並べ、共有バルーンとの間に水平線区切りを入れる
			const privateBalloons = resolvedList.filter((b) =>
				Boolean((b as { is_private?: boolean }).is_private),
			);
			const sharedBalloons = resolvedList.filter(
				(b) => !(b as { is_private?: boolean }).is_private,
			);
			const groups =
				privateBalloons.length > 0 && sharedBalloons.length > 0
					? [privateBalloons, sharedBalloons]
					: [resolvedList];

			groups.forEach((group, groupIndex) => {
				if (groupIndex > 0) {
					const sep = document.createElement("div");
					sep.className = "menu-separator";
					container.appendChild(sep);
				}
				group.forEach((balloonItem) => {
					const dirName = String(
						balloonItem.dir_name || balloonItem.name || "",
					).trim();
					const displayName = balloonItem.name || dirName;
					const balloonNorm = dirName.toLowerCase();
					const isCurrent =
						currentNorm === balloonNorm ||
						currentNorm ===
							String(balloonItem.name || "")
								.trim()
								.toLowerCase();

					const btn = document.createElement("button");
					btn.type = "button";
					btn.className = `menu-item${isCurrent ? " is-current" : ""}`;
					btn.innerHTML = `<span class="menu-item-indicator">${isCurrent ? "✓" : ""}</span><span class="menu-item-label">${displayName}</span>`;
					btn.addEventListener("click", () => {
						dispatchSubmenuAction(`balloon-theme-${dirName}`);
					});
					container.appendChild(btn);
				});
			});
		};

		if (!cachedBalloons || cachedBalloons.length === 0) {
			if (skipDirectInvoke) {
				if (hasSyncedBalloons) {
					renderBalloons([]);
				} else {
					container.innerHTML = `<div class="menu-item is-disabled"><span class="menu-item-indicator"></span><span class="menu-item-label">読み込み中...</span></div>`;
				}
			} else {
				container.innerHTML = `<div class="menu-item is-disabled"><span class="menu-item-indicator"></span><span class="menu-item-label">読み込み中...</span></div>`;
				invoke("scan_balloons")
					.catch(() => invoke("list_balloons"))
					.then((res) => {
						if (Array.isArray(res) && res.length > 0) {
							renderBalloons(res as BalloonMenuItem[]);
						} else {
							renderBalloons([]);
						}
					})
					.catch(() => renderBalloons([]));
			}
		} else {
			renderBalloons(cachedBalloons);
		}
	} else if (
		currentSubmenuType === "recent" ||
		currentSubmenuType === "ghost-history"
	) {
		if (!cachedRecentGhosts || cachedRecentGhosts.length === 0) {
			const empty = document.createElement("div");
			empty.className = "menu-item is-disabled";
			empty.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label">(最近使った履歴なし)</span>`;
			container.appendChild(empty);
			return;
		}
		cachedRecentGhosts.forEach((item) => {
			const ghostName = typeof item === "string" ? item : item?.name || "";
			const hasSub =
				typeof item === "object" &&
				item !== null &&
				(item.hasSubmenu ||
					(item.subitems && item.subitems.length > 0) ||
					(item.shells && item.shells.length > 0));

			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = `menu-item${hasSub ? " has-submenu" : ""}`;
			if (hasSub) {
				btn.setAttribute("aria-haspopup", "true");
			}
			btn.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label">${ghostName}</span>`;
			btn.addEventListener("click", () => {
				const action =
					typeof item === "object" && item?.action
						? item.action
						: "recent-ghost";
				dispatchSubmenuAction(
					action,
					typeof item === "object" ? item : ghostName,
				);
			});
			container.appendChild(btn);
		});
	} else if (
		currentSubmenuType === "utility" ||
		currentSubmenuType === "utility-root" ||
		currentSubmenuType === "tools"
	) {
		const utilityItems = [
			{
				action: "command-palette",
				label: "コマンドパレット (<u>P</u>)",
				shortcut: "Ctrl+Shift+P",
			},
			{
				action: "calendar",
				label: "カレンダー (<u>C</u>)",
				shortcut: "Ctrl+D",
			},
			{
				action: "sspim",
				label: "SSPメッセンジャ (<u>M</u>)",
				shortcut: "Ctrl+M",
			},
			{ action: "sntp", label: "時刻合わせ (<u>N</u>)", shortcut: "" },
			{
				action: "explorer",
				label: "エクスプローラ (<u>E</u>)",
				shortcut: "Ctrl+E",
			},
			{ action: "pictureviewer", label: "画像ビューワ", shortcut: "" },
			{ action: "archiveviewer", label: "アーカイブビューワ", shortcut: "" },
			{ action: "backlog", label: "バックログ/発言履歴", shortcut: "Ctrl+B" },
			{
				action: "updatecheck",
				label: "本体更新をチェック (<u>U</u>)",
				shortcut: "",
			},
			{ type: "separator" },
			{ action: "speech-recognition", label: "音声認識", shortcut: "" },
			{
				action: "speech-synthesis",
				label: "音声合成 (<u>V</u>)",
				shortcut: "",
			},
			{ type: "separator" },
			{
				action: "addressbar",
				label: "アドレスバー (<u>A</u>)",
				shortcut: "Ctrl+Shift+U",
			},
			{
				action: "open-file",
				label: "ファイルを開く (<u>I</u>)",
				shortcut: "Ctrl+O",
			},
			{
				action: "open-folder",
				label: "フォルダを選択する (<u>S</u>)",
				shortcut: "Ctrl+F",
			},
			{ type: "separator" },
			{
				action: "script-log",
				label: "スクリプトログ (<u>L</u>)",
				shortcut: "Ctrl+L",
				isDevOnly: true,
			},
			{
				action: "dev-palette",
				label: "開発用パレット (<u>D</u>)",
				shortcut: "Ctrl+Shift+D",
				isDevOnly: true,
			},
			{ type: "separator" },
			{
				action: "clear-cache",
				label: "ゴーストキャッシュ開放 (<u>G</u>)",
				shortcut: "Ctrl+F",
			},
			{
				action: "update-fmo",
				label: "FMOの整理/更新 (<u>E</u>)",
				shortcut: "",
			},
			{
				action: "reload-info",
				label: "動作情報再読み込み (<u>R</u>)",
				shortcut: "",
			},
			{ type: "separator" },
			{
				action: "reload-ghost",
				label: "ゴースト再読み込み (<u>O</u>)",
				shortcut: "",
			},
			{
				action: "keep-temporary-ghost",
				label: "一時起動ゴーストを保持 (<u>K</u>)",
				shortcut: "Ctrl+K",
			},
			{ type: "separator" },
			{
				action: "reset-shell-position",
				label: "シェル位置初期化 (<u>H</u>)",
				shortcut: "Ctrl+Shift+F12",
			},
			{
				action: "reset-balloon-position",
				label: "バルーン位置初期化 (<u>N</u>)",
				shortcut: "Ctrl+Shift+F10",
			},
			{
				action: "close-balloon",
				label: "バルーンを消す (<u>B</u>)",
				shortcut: "Ctrl+Shift+Del",
			},
		];

		const savedDev =
			getProfileSetting<unknown>("developerModeEnabled") ??
			getProfileSetting<unknown>("devModeEnabled");
		const isDevMode =
			savedDev !== undefined ? Boolean(savedDev) : isTauriAvailable();

		let lastWasSeparator = true;
		utilityItems.forEach((item) => {
			if (item.type === "separator") {
				if (!lastWasSeparator) {
					const separator = document.createElement("hr");
					separator.className = "menu-separator";
					container.appendChild(separator);
					lastWasSeparator = true;
				}
				return;
			}
			if (item.isDevOnly && !isDevMode) return;

			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "menu-item";
			btn.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label">${item.label}</span>${item.shortcut ? `<span style="opacity:0.6; font-size:0.75rem; margin-left:8px;">${item.shortcut}</span>` : ""}`;
			btn.addEventListener("click", () => {
				if (item.action) {
					dispatchSubmenuAction(item.action);
				}
			});
			container.appendChild(btn);
			lastWasSeparator = false;
		});
	} else if (
		currentSubmenuType === "shell-scale-root" ||
		currentSubmenuType === "shell-scale" ||
		currentSubmenuType === "ghost-scale-root" ||
		currentSubmenuType === "ghost-scale"
	) {
		const currentScale =
			typeof currentShellScale === "number" && currentShellScale > 0
				? currentShellScale
				: readSavedScalePercent("shellScale", "nanai_shell_scale");

		const otherBtn = document.createElement("button");
		otherBtn.type = "button";
		otherBtn.className = "menu-item";
		otherBtn.id = "shell-scale-other-btn";
		otherBtn.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label">その他の倍率(<u>O</u>)...</span>`;
		otherBtn.addEventListener("click", () => {
			dispatchSubmenuAction("shell-scale-other");
		});
		container.appendChild(otherBtn);

		const separator = document.createElement("hr");
		separator.className = "menu-separator";
		container.appendChild(separator);

		const scaleLevels = [
			300, 275, 250, 225, 200, 175, 166, 150, 133, 125, 100, 80, 75, 66, 50, 33,
			25, 20,
		];
		scaleLevels.forEach((pct) => {
			const isCurrent = pct === currentScale;
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = `menu-item${isCurrent ? " is-current" : ""}`;
			const label = pct === 100 ? "100%" : `${pct}%`;
			btn.innerHTML = `<span class="menu-item-indicator">${isCurrent ? "・" : ""}</span><span class="menu-item-label">${label}</span>`;
			btn.addEventListener("click", () => {
				dispatchSubmenuAction(`scale-${pct}`);
			});
			container.appendChild(btn);
		});
	} else if (currentSubmenuType === "balloon-scale") {
		const resolvedBalloonScale =
			typeof currentBalloonScale === "number" && currentBalloonScale > 0
				? currentBalloonScale
				: readSavedScalePercent("balloonScale", "nanai_balloon_scale");

		const otherBtn = document.createElement("button");
		otherBtn.type = "button";
		otherBtn.className = "menu-item";
		otherBtn.id = "balloon-scale-other-btn";
		otherBtn.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label">その他の倍率(<u>O</u>)...</span>`;
		otherBtn.addEventListener("click", () => {
			dispatchSubmenuAction("balloon-scale-other");
		});
		container.appendChild(otherBtn);

		const separator = document.createElement("hr");
		separator.className = "menu-separator";
		container.appendChild(separator);

		const balloonScales = [
			300, 275, 250, 225, 200, 175, 166, 150, 133, 125, 100, 80, 75, 66, 50, 33,
			25, 20,
		];
		balloonScales.forEach((pct) => {
			const isCurrent = pct === resolvedBalloonScale;
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = `menu-item${isCurrent ? " is-current" : ""}`;
			const label = `${pct}%`;
			btn.innerHTML = `<span class="menu-item-indicator">${isCurrent ? "・" : ""}</span><span class="menu-item-label">${label}</span>`;
			btn.addEventListener("click", () => {
				dispatchSubmenuAction(`balloon-scale-${pct}`);
			});
			container.appendChild(btn);
		});
	} else if (
		currentSubmenuType === "settings" ||
		currentSubmenuType === "settings-root" ||
		currentSubmenuType === "preferences"
	) {
		const settingsItems = [
			{ action: "settings-main", label: "本体設定...(<u>P</u>)" },
			{ action: "settings-ghost", label: "ゴーストごとの設定...(<u>G</u>)" },
			{ action: "check-app-update", label: "NAM本体の更新確認..." },
			{ type: "separator" },
			{
				action: "window-mode-all",
				label: "ウインドウモード - 全ゴースト",
				checked: true,
			},
			{
				action: "window-mode-per-ghost",
				label: "ウインドウモード - ゴーストごと",
				checked: false,
			},
			{
				action: "toggle-proxy",
				label: "プロキシサーバを有効にする(<u>X</u>)",
			},
			{ action: "charset-settings", label: "文字コード設定(<u>C</u>)" },
			{ type: "separator" },
			{
				label: "[旧互換機能]",
				isHeader: true,
				disabled: true,
			},
			{
				action: "talk-interval-ghost-choice",
				label: "　話すタイミングをゴースト任せ(<u>L</u>)",
				checked: true,
			},
			{
				action: "legacy-spec-support",
				label: "　旧仕様サポート(<u>O</u>)",
				disabled: true,
			},
			{ type: "separator" },
			{
				label: "[NAMオリジナル]",
				isHeader: true,
				disabled: true,
			},
		];

		const { mode: currentDarkModeOpt } = resolveDarkModeState(
			getProfileSetting("darkModeOpt"),
			getProfileSetting("darkMode"),
		);
		settingsItems.push(
			{
				action: "theme-mode-auto",
				label: "　テーマ: 自動 (OS設定)",
				checked: currentDarkModeOpt === "auto",
			},
			{
				action: "theme-mode-light",
				label: "　テーマ: ライトモード",
				checked: currentDarkModeOpt === "light",
			},
			{
				action: "theme-mode-dark",
				label: "　テーマ: ダークモード",
				checked: currentDarkModeOpt === "dark",
			},
		);

		renderActionMenuItems(container, settingsItems, dispatchSubmenuAction);
	} else if (currentSubmenuType === "biff") {
		const autoBiff = Boolean(getProfileSetting("autoBiffEnabled"));
		renderActionMenuItems(
			container,
			[
				{ action: "biff", label: "メールチェック (<u>M</u>)" },
				{ action: "biff-all", label: "全ゴーストメールチェック" },
				{ type: "separator" },
				{
					action: "toggle-auto-biff",
					label: "自動メールチェック",
					checked: autoBiff,
				},
				{ action: "settings-mail", label: "メール設定..." },
			],
			dispatchSubmenuAction,
		);
	} else if (
		currentSubmenuType === "inquire" ||
		currentSubmenuType === "info"
	) {
		renderActionMenuItems(
			container,
			[
				{ action: "inquire", label: "バージョン情報 / ヘルプ (<u>A</u>)" },
				{ action: "license", label: "著作権・ライセンス" },
				{ type: "separator" },
				{ action: "ghost-info", label: "ゴースト情報" },
				{ action: "reload-info", label: "動作情報再読み込み (<u>R</u>)" },
			],
			dispatchSubmenuAction,
		);
	} else if (currentSubmenuType === "language") {
		const currentLang = String(getProfileSetting("uiLanguage") || "auto");
		renderActionMenuItems(
			container,
			[
				{
					action: "set-ui-language",
					payload: "auto",
					label: "OSの言語に合わせる (Auto)",
					checked: currentLang === "auto",
				},
				{
					action: "set-ui-language",
					payload: "ja",
					label: "日本語 (Japanese)",
					checked: currentLang === "ja",
				},
				{
					action: "set-ui-language",
					payload: "en",
					label: "English (英語)",
					checked: currentLang === "en",
				},
			],
			dispatchSubmenuAction,
		);
	} else if (
		currentSubmenuType === "headlines" ||
		currentSubmenuType === "headline"
	) {
		const autoHeadline = Boolean(getProfileSetting("autoHeadlineEnabled"));
		renderActionMenuItems(
			container,
			[
				{ action: "headlines", label: "すべてヘッドラインセンス (<u>H</u>)" },
				{ type: "separator" },
			],
			dispatchSubmenuAction,
		);
		if (!cachedHeadlines || cachedHeadlines.length === 0) {
			const empty = document.createElement("div");
			empty.className = "menu-item is-disabled";
			const indicator = document.createElement("span");
			indicator.className = "menu-item-indicator";
			const label = document.createElement("span");
			label.className = "menu-item-label";
			label.textContent = "(ヘッドラインなし)";
			empty.appendChild(indicator);
			empty.appendChild(label);
			container.appendChild(empty);
		} else {
			cachedHeadlines.forEach((headlineItem) => {
				const headlineName =
					typeof headlineItem === "string"
						? headlineItem
						: headlineItem?.title ||
							headlineItem?.name ||
							headlineItem?.id ||
							"";
				if (!headlineName) return;
				const btn = document.createElement("button");
				btn.type = "button";
				btn.className = "menu-item";
				const indicator = document.createElement("span");
				indicator.className = "menu-item-indicator";
				const label = document.createElement("span");
				label.className = "menu-item-label";
				label.textContent = headlineName;
				btn.appendChild(indicator);
				btn.appendChild(label);
				btn.addEventListener("click", () => {
					dispatchSubmenuAction("headline-sense", headlineItem);
				});
				container.appendChild(btn);
			});
		}
		renderActionMenuItems(
			container,
			[
				{ type: "separator" },
				{
					action: "toggle-auto-headline",
					label: "自動ヘッドラインセンス",
					checked: autoHeadline,
				},
			],
			dispatchSubmenuAction,
		);
	} else if (
		currentSubmenuType === "plugin" ||
		currentSubmenuType === "plugins"
	) {
		if (!cachedPlugins || cachedPlugins.length === 0) {
			const empty = document.createElement("div");
			empty.className = "menu-item is-disabled";
			empty.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label">(プラグインなし)</span>`;
			container.appendChild(empty);
		} else {
			cachedPlugins.forEach((pluginItem) => {
				const pluginName =
					typeof pluginItem === "string"
						? pluginItem
						: pluginItem?.name || pluginItem?.id || "";
				if (!pluginName) return;
				const btn = document.createElement("button");
				btn.type = "button";
				btn.className = "menu-item";
				btn.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label">${pluginName}</span>`;
				btn.addEventListener("click", () => {
					dispatchSubmenuAction(
						"plugins",
						typeof pluginItem === "string" ? { name: pluginItem } : pluginItem,
					);
				});
				container.appendChild(btn);
			});
		}
		const separator = document.createElement("hr");
		separator.className = "menu-separator";
		container.appendChild(separator);

		const manageBtn = document.createElement("button");
		manageBtn.type = "button";
		manageBtn.className = "menu-item";
		manageBtn.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label">プラグイン一覧・管理...</span>`;
		manageBtn.addEventListener("click", () => {
			dispatchSubmenuAction("plugins");
		});
		container.appendChild(manageBtn);
	} else if (currentSubmenuType === "cal-delete") {
		const modes: Array<{ label: string; mode: string }> = [
			{ label: "D: この日の予定を削除", mode: "D" },
			{ label: "M: この月の予定を削除", mode: "M" },
			{ label: "Y: この年の予定を削除", mode: "Y" },
			{ label: "B: この日より前全てを削除", mode: "B" },
			{ label: "A: すべての予定を削除", mode: "A" },
			{ label: "G: このゴーストの予定を削除", mode: "G" },
		];
		for (const entry of modes) {
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "menu-item";
			btn.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label">${entry.label}</span>`;
			btn.addEventListener("click", () => {
				dispatchSubmenuAction("calendar-dmyag", { mode: entry.mode });
			});
			container.appendChild(btn);
		}
	} else if (currentSubmenuType === "cal-view") {
		const viewItems = [
			{
				label: "常に手前に表示",
				checked: Boolean(calendarState?.alwaysOnTop),
				action: "calendar-toggle-always-top",
			},
			{
				label: "常に画面中央に表示",
				checked: Boolean(calendarState?.alwaysCenter),
				action: "calendar-toggle-always-center",
			},
		];
		for (const item of viewItems) {
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = `menu-item${item.checked ? " is-current" : ""}`;
			btn.innerHTML = `<span class="menu-item-indicator">${item.checked ? "✓" : ""}</span><span class="menu-item-label">${item.label}</span>`;
			btn.addEventListener("click", () => {
				dispatchSubmenuAction(item.action);
			});
			container.appendChild(btn);
		}
	} else if (currentSubmenuType === "cal-scale") {
		const curScale = calendarState?.scale ?? 1;
		for (const s of [0.75, 1, 1.25, 1.5, 2]) {
			const isCurrent = curScale === s;
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = `menu-item${isCurrent ? " is-current" : ""}`;
			btn.innerHTML = `<span class="menu-item-indicator">${isCurrent ? "✓" : ""}</span><span class="menu-item-label">${Math.round(s * 100)}%</span>`;
			btn.addEventListener("click", () => {
				dispatchSubmenuAction("calendar-scale", { scale: s });
			});
			container.appendChild(btn);
		}
	} else if (currentSubmenuType === "cal-skin") {
		const curSkin = calendarState?.skin ?? "default";
		const skinList = Array.from(
			new Set(["default", ...(calendarState?.skins ?? [])]),
		);
		for (const skin of skinList) {
			const isCurrent = curSkin === skin;
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = `menu-item${isCurrent ? " is-current" : ""}`;
			btn.innerHTML = `<span class="menu-item-indicator">${isCurrent ? "✓" : ""}</span><span class="menu-item-label">${skin}</span>`;
			btn.addEventListener("click", () => {
				dispatchSubmenuAction("calendar-skin", { skin });
			});
			container.appendChild(btn);
		}
	} else if (currentSubmenuType === "cal-sensor") {
		const sensors = calendarState?.sensors ?? [];
		if (sensors.length === 0) {
			const empty = document.createElement("div");
			empty.className = "menu-item is-disabled";
			empty.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label">(スケジュールセンサなし)</span>`;
			container.appendChild(empty);
		} else {
			for (const sensor of sensors) {
				const btn = document.createElement("button");
				btn.type = "button";
				btn.className = "menu-item";
				btn.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label">${sensor}</span>`;
				btn.addEventListener("click", () => {
					dispatchSubmenuAction("calendar-sensor", { sensor });
				});
				container.appendChild(btn);
			}
		}
	}
}
