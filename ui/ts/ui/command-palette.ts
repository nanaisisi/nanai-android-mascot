/**
 * @file command-palette.ts
 * @brief コマンドパレット UI モジュール (ネイティブ <dialog> + IME-safe キーボード操作)
 */

import { getProfileSetting } from "../core/app-settings.js";
import { registerCommandPaletteHandler } from "../core/events/ui-bridge.js";
import {
	invoke,
	isOverlayWindow,
	isSinglePageUi,
	isTauriAvailable,
	startDraggingWindow,
} from "../core/tauri-helper.js";
import { t } from "../i18n/index.js";

export interface CommandPaletteItem {
	id: string;
	action: string;
	label: string;
	category: string;
	shortcut?: string;
	keywords?: string[];
	payload?: unknown;
	devOnly?: boolean;
}

export interface CommandPaletteContext {
	handleMenuAction?: (action: string, payload?: unknown) => unknown;
	ghostController?: {
		currentGhost?: { name?: string } | null;
		ghosts?: Array<{ name?: string }> | null;
	} | null;
	availableBalloons?: Array<{ name?: string; dir_name?: string }> | null;
	settings?: Record<string, unknown> | null;
	isDevMode?: boolean;
}

const DIALOG_ID = "nanai-command-palette";
const INPUT_ID = "command-palette-input";
const LISTBOX_ID = "command-palette-listbox";

const STATIC_COMMANDS: readonly CommandPaletteItem[] = [
	// ゴースト操作
	{
		id: "cmd-ghost-manager",
		action: "ghost-manager",
		label: "ゴースト切り替え / 管理",
		category: "ゴースト",
		keywords: ["ghost", "switch", "change", "list", "切り替え", "管理"],
	},
	{
		id: "cmd-recommend",
		action: "recommend",
		label: "おすすめサイト",
		category: "ゴースト",
		shortcut: "R",
		keywords: ["recommend", "link", "url", "おすすめ"],
	},
	{
		id: "cmd-portal",
		action: "portal",
		label: "ポータルサイト",
		category: "ゴースト",
		shortcut: "T",
		keywords: ["portal", "site", "ポータル"],
	},
	{
		id: "cmd-update",
		action: "update",
		label: "ネットワーク更新",
		category: "ゴースト",
		shortcut: "U",
		keywords: ["update", "network", "更新"],
	},
	{
		id: "cmd-reload-ghost",
		action: "reload-ghost",
		label: "ゴースト再読み込み",
		category: "ゴースト",
		keywords: ["reload", "refresh", "リロード", "再読み込み"],
	},
	{
		id: "cmd-keep-temp-ghost",
		action: "keep-temporary-ghost",
		label: "一時起動ゴーストを保持",
		category: "ゴースト",
		shortcut: "Ctrl+K",
		keywords: ["keep", "temporary", "一時", "保持"],
	},
	{
		id: "cmd-install-ghost",
		action: "install-ghost",
		label: "ゴーストをインストール (.nar)",
		category: "ゴースト",
		keywords: ["install", "nar", "import", "インストール", "取り込み"],
	},
	{
		id: "cmd-uninstall-ghost",
		action: "uninstall-ghost",
		label: "ゴーストをアンインストール",
		category: "ゴースト",
		shortcut: "D",
		keywords: ["uninstall", "delete", "remove", "削除", "アンインストール"],
	},
	// バルーン・シェル表示
	{
		id: "cmd-balloon-manager",
		action: "balloon-manager",
		label: "バルーン切り替え / 管理",
		category: "表示",
		shortcut: "B",
		keywords: ["balloon", "theme", "バルーン", "吹き出し"],
	},
	{
		id: "cmd-reset-shell-pos",
		action: "reset-shell-position",
		label: "シェル（キャラ）位置を初期化",
		category: "表示",
		shortcut: "Ctrl+Shift+F12",
		keywords: [
			"reset",
			"shell",
			"position",
			"character",
			"シェル",
			"キャラ",
			"位置",
			"初期化",
		],
	},
	{
		id: "cmd-reset-balloon-pos",
		action: "reset-balloon-position",
		label: "バルーン位置を初期化",
		category: "表示",
		shortcut: "Ctrl+Shift+F10",
		keywords: ["reset", "balloon", "position", "バルーン", "位置", "初期化"],
	},
	{
		id: "cmd-close-balloon",
		action: "close-balloon",
		label: "バルーンを消す",
		category: "表示",
		shortcut: "Ctrl+Shift+Del",
		keywords: ["close", "hide", "balloon", "バルーン", "消す", "閉じる"],
	},
	{
		id: "cmd-toggle-balloon-side",
		action: "toggle-balloon-side",
		label: "バルーン左右反転",
		category: "表示",
		keywords: ["flip", "side", "balloon", "反転", "左右"],
	},
	// ツール・設定
	{
		id: "cmd-settings",
		action: "settings",
		label: "本体設定",
		category: "設定・ツール",
		shortcut: "O",
		keywords: [
			"settings",
			"options",
			"preferences",
			"config",
			"設定",
			"オプション",
		],
	},
	{
		id: "cmd-check-app-update",
		action: "check-app-update",
		label: "NAM本体の更新確認",
		category: "設定・ツール",
		keywords: ["update", "updater", "version", "更新", "アップデート"],
	},
	{
		id: "cmd-theme-mode-auto",
		action: "theme-mode-auto",
		label: "テーマ: 自動 (OS設定)",
		category: "設定・ツール",
		keywords: ["theme", "auto", "dark", "light", "テーマ", "自動"],
	},
	{
		id: "cmd-theme-mode-light",
		action: "theme-mode-light",
		label: "テーマ: ライトモード",
		category: "設定・ツール",
		keywords: ["theme", "light", "テーマ", "ライト"],
	},
	{
		id: "cmd-theme-mode-dark",
		action: "theme-mode-dark",
		label: "テーマ: ダークモード",
		category: "設定・ツール",
		keywords: ["theme", "dark", "テーマ", "ダーク"],
	},
	{
		id: "cmd-plugins",
		action: "plugins",
		label: "プラグイン管理",
		category: "設定・ツール",
		shortcut: "P",
		keywords: ["plugins", "extension", "プラグイン"],
	},
	{
		id: "cmd-explorer",
		action: "explorer",
		label: "エクスプローラ",
		category: "設定・ツール",
		shortcut: "Ctrl+E",
		keywords: ["explorer", "files", "ゴースト一覧", "エクスプローラ"],
	},
	{
		id: "cmd-backlog",
		action: "backlog",
		label: "バックログ / 発言履歴",
		category: "設定・ツール",
		shortcut: "Ctrl+B",
		keywords: ["backlog", "history", "log", "履歴", "バックログ"],
	},
	{
		id: "cmd-biff",
		action: "biff",
		label: "メールチェック",
		category: "設定・ツール",
		shortcut: "M",
		keywords: ["mail", "biff", "email", "メール"],
	},
	{
		id: "cmd-calendar",
		action: "calendar",
		label: "カレンダー",
		category: "設定・ツール",
		shortcut: "Ctrl+D",
		keywords: ["calendar", "schedule", "カレンダー"],
	},
	{
		id: "cmd-sntp",
		action: "sntp",
		label: "時刻合わせ (SNTP)",
		category: "設定・ツール",
		keywords: ["sntp", "clock", "time", "時刻"],
	},
	{
		id: "cmd-help",
		action: "help",
		label: "バージョン情報 / ヘルプ",
		category: "設定・ツール",
		shortcut: "A",
		keywords: ["help", "about", "info", "version", "情報", "ヘルプ"],
	},
	{
		id: "cmd-license",
		action: "license",
		label: "著作権・ライセンス表示",
		category: "設定・ツール",
		keywords: [
			"license",
			"copyright",
			"oss",
			"third-party",
			"ライセンス",
			"著作権",
		],
	},
	// 開発者ツール
	{
		id: "cmd-dev-palette",
		action: "dev-palette",
		label: "開発用パレット",
		category: "開発者",
		shortcut: "Ctrl+Shift+D",
		keywords: ["dev", "developer", "palette", "debug", "開発", "パレット"],
		devOnly: true,
	},
	{
		id: "cmd-script-log",
		action: "script-log",
		label: "スクリプトログ",
		category: "開発者",
		shortcut: "Ctrl+L",
		keywords: ["script", "log", "sakura", "スクリプト", "ログ"],
		devOnly: true,
	},
	{
		id: "cmd-toggle-collision",
		action: "toggle-collision-area",
		label: "当たり判定領域の表示切替",
		category: "開発者",
		keywords: ["collision", "hit", "area", "debug", "当たり判定"],
		devOnly: true,
	},
	{
		id: "cmd-surface-test",
		action: "surface-test",
		label: "サーフェステスト",
		category: "開発者",
		keywords: ["surface", "test", "shell", "サーフェス", "テスト"],
		devOnly: true,
	},
	// アプリ制御
	{
		id: "cmd-minimize",
		action: "minimize",
		label: "アイコン化 / 最小化",
		category: "アプリ",
		shortcut: "Ctrl+I",
		keywords: ["minimize", "iconify", "最小化", "アイコン"],
	},
	{
		id: "cmd-close",
		action: "close",
		label: "終了",
		category: "アプリ",
		shortcut: "Ctrl+W",
		keywords: ["close", "quit", "終了"],
	},
	{
		id: "cmd-close-all",
		action: "close-all",
		label: "全て終了",
		category: "アプリ",
		shortcut: "Ctrl+Q",
		keywords: ["exit", "close all", "quit", "全て終了"],
	},
];

function resolveDevMode(context?: CommandPaletteContext): boolean {
	if (typeof context?.isDevMode === "boolean") {
		return context.isDevMode;
	}
	const settingsDev =
		context?.settings?.developerModeEnabled ??
		context?.settings?.devModeEnabled;
	if (typeof settingsDev === "boolean") {
		return settingsDev;
	}
	const savedDev =
		getProfileSetting<boolean>("developerModeEnabled") ??
		getProfileSetting<boolean>("devModeEnabled");
	if (typeof savedDev === "boolean") {
		return savedDev;
	}
	return isTauriAvailable();
}

/**
 * コンテキストからコマンドパレットのコマンド一覧を構築する
 */
export function buildCommandPaletteItems(
	context?: CommandPaletteContext,
): CommandPaletteItem[] {
	const isDevMode = resolveDevMode(context);
	const items: CommandPaletteItem[] = STATIC_COMMANDS.filter(
		(cmd) => !cmd.devOnly || isDevMode,
	);

	const ghosts = context?.ghostController?.ghosts;
	if (Array.isArray(ghosts)) {
		const currentName = context?.ghostController?.currentGhost?.name;
		for (const ghost of ghosts) {
			const name = ghost?.name?.trim();
			if (!name) continue;
			const isCurrent = name === currentName;
			items.push({
				id: `cmd-switch-ghost-${name}`,
				action: "switch-ghost",
				label: isCurrent
					? `ゴースト: ${name} (現在起動中)`
					: `ゴースト切り替え: ${name}`,
				category: "ゴースト切り替え",
				payload: { name },
				keywords: ["ghost", "switch", name, "ゴースト", "切り替え"],
			});
		}
	}

	const balloons = context?.availableBalloons;
	if (Array.isArray(balloons)) {
		for (const balloon of balloons) {
			const name = (balloon?.name || balloon?.dir_name)?.trim();
			const theme = (balloon?.dir_name || balloon?.name)?.trim();
			if (!name || !theme) continue;
			items.push({
				id: `cmd-switch-balloon-${theme}`,
				action: "set-balloon-theme",
				label: `バルーン変更: ${name}`,
				category: "バルーン変更",
				payload: { theme },
				keywords: ["balloon", "theme", name, theme, "バルーン"],
			});
		}
	}

	return items;
}

/**
 * 検索クエリでコマンド一覧をフィルタリング・スコアリングして返す
 */
export function filterCommandPaletteItems(
	items: readonly CommandPaletteItem[],
	query: string,
): CommandPaletteItem[] {
	const trimmed = query.trim().toLowerCase();
	if (!trimmed) {
		return [...items];
	}

	const tokens = trimmed.split(/\s+/).filter(Boolean);
	const scored: Array<{ item: CommandPaletteItem; score: number }> = [];

	for (const item of items) {
		const labelLower = item.label.toLowerCase();
		const categoryLower = item.category.toLowerCase();
		const actionLower = item.action.toLowerCase();
		const shortcutLower = (item.shortcut ?? "").toLowerCase();
		const keywordsLower = (item.keywords ?? []).join(" ").toLowerCase();
		const searchPool = `${labelLower} ${categoryLower} ${actionLower} ${shortcutLower} ${keywordsLower}`;

		let allMatched = true;
		let score = 0;

		for (const token of tokens) {
			if (!searchPool.includes(token)) {
				allMatched = false;
				break;
			}
			if (labelLower.startsWith(token)) {
				score += 100;
			} else if (labelLower.includes(token)) {
				score += 60;
			} else if (actionLower.includes(token)) {
				score += 40;
			} else {
				score += 20;
			}
		}

		if (allMatched) {
			scored.push({ item, score });
		}
	}

	scored.sort((a, b) => b.score - a.score);
	return scored.map((entry) => entry.item);
}

/**
 * 検索テキストに一致する部分を安全にハイライトした DocumentFragment を生成する
 */
function buildHighlightedLabel(text: string, query: string): DocumentFragment {
	const frag = document.createDocumentFragment();
	const tokens = query
		.trim()
		.toLowerCase()
		.split(/\s+/)
		.filter((t) => t.length > 0);

	if (tokens.length === 0) {
		frag.appendChild(document.createTextNode(text));
		return frag;
	}

	const lower = text.toLowerCase();
	let bestIndex = -1;
	let bestLen = 0;

	for (const token of tokens) {
		const idx = lower.indexOf(token);
		if (idx !== -1 && (bestIndex === -1 || idx < bestIndex)) {
			bestIndex = idx;
			bestLen = token.length;
		}
	}

	if (bestIndex === -1) {
		frag.appendChild(document.createTextNode(text));
		return frag;
	}

	if (bestIndex > 0) {
		frag.appendChild(document.createTextNode(text.slice(0, bestIndex)));
	}
	const mark = document.createElement("mark");
	mark.className = "command-palette-highlight";
	mark.textContent = text.slice(bestIndex, bestIndex + bestLen);
	frag.appendChild(mark);
	if (bestIndex + bestLen < text.length) {
		frag.appendChild(document.createTextNode(text.slice(bestIndex + bestLen)));
	}

	return frag;
}

function attachLightDismissFallback(dialog: HTMLDialogElement): void {
	if ("closedBy" in HTMLDialogElement.prototype) {
		return;
	}
	const isOutside = (e: PointerEvent): boolean => {
		const rect = dialog.getBoundingClientRect();
		return (
			e.clientX < rect.left ||
			e.clientX > rect.right ||
			e.clientY < rect.top ||
			e.clientY > rect.bottom
		);
	};
	let pressedOutside = false;
	dialog.addEventListener("pointerdown", (e) => {
		pressedOutside = isOutside(e);
	});
	dialog.addEventListener("pointerup", (e) => {
		if (pressedOutside && isOutside(e)) {
			dialog.close();
		}
		pressedOutside = false;
	});
}

function hideTauriModalWindowIfIdle(): void {
	const modalOverlay = document.getElementById("modal-overlay");
	const devPalette = document.getElementById("nanai-dev-palette-window");
	if (
		isTauriAvailable() &&
		modalOverlay?.style.display !== "flex" &&
		!devPalette
	) {
		void invoke("hide_modal_window").catch(() => {});
	}
}

function attachCommandPaletteDrag(dialog: HTMLDialogElement): void {
	const header = dialog.querySelector?.(
		".command-palette-header",
	) as HTMLElement | null;
	if (!header) return;

	let isDragging = false;
	let startPointer = { x: 0, y: 0 };
	let startOffset = { x: 0, y: 0 };
	let currentOffset = { x: 0, y: 0 };

	const applyOffset = (x: number, y: number) => {
		currentOffset = { x, y };
		if (dialog.style) {
			dialog.style.transform =
				x === 0 && y === 0 ? "" : `translate3d(${x}px, ${y}px, 0)`;
		}
	};

	const stopDrag = () => {
		isDragging = false;
	};

	dialog.addEventListener("close", () => {
		stopDrag();
		applyOffset(0, 0);
	});

	header.addEventListener("mousedown", (e: MouseEvent) => {
		if (e.button !== 0) return;
		const target = e.target as HTMLElement | null;
		if (target?.closest?.("button, input, select, textarea, a")) return;
		if (isTauriAvailable() && !isSinglePageUi() && !isOverlayWindow()) {
			void startDraggingWindow();
			return;
		}
		isDragging = true;
		startPointer = { x: e.clientX, y: e.clientY };
		startOffset = { ...currentOffset };
	});

	globalThis.addEventListener("mousemove", (e: MouseEvent) => {
		if (!isDragging) return;
		applyOffset(
			Math.round(startOffset.x + (e.clientX - startPointer.x)),
			Math.round(startOffset.y + (e.clientY - startPointer.y)),
		);
	});
	globalThis.addEventListener("mouseup", stopDrag);
	globalThis.addEventListener("blur", stopDrag);
}

function createCommandPaletteDialog(): HTMLDialogElement {
	const dialog = document.createElement("dialog");
	dialog.id = DIALOG_ID;
	dialog.className = "command-palette-dialog";
	dialog.setAttribute("closedby", "any");
	dialog.setAttribute("aria-labelledby", "command-palette-title");

	dialog.innerHTML = `
		<div class="command-palette-surface">
			<div class="command-palette-header">
				<h1 id="command-palette-title" class="command-palette-title">${t("cmd.title")}</h1>
				<button type="button" class="command-palette-close-btn" aria-label="閉じる">✕</button>
			</div>
			<div class="command-palette-search-row">
				<label for="${INPUT_ID}" class="visually-hidden">コマンドを検索</label>
				<input
					id="${INPUT_ID}"
					class="command-palette-input"
					type="search"
					role="combobox"
					aria-autocomplete="list"
					aria-expanded="true"
					aria-controls="${LISTBOX_ID}"
					aria-activedescendant=""
					placeholder="${t("cmd.placeholder")}"
					autocomplete="off"
					spellcheck="false"
					autofocus
				/>
			</div>
			<ul id="${LISTBOX_ID}" class="command-palette-list" role="listbox" aria-label="コマンド一覧"></ul>
			<div class="command-palette-footer" aria-hidden="true">
				<span><kbd>↑</kbd><kbd>↓</kbd> 選択</span>
				<span><kbd>Enter</kbd> 実行</span>
				<span><kbd>Esc</kbd> 閉じる</span>
			</div>
		</div>
	`;

	attachLightDismissFallback(dialog);
	attachCommandPaletteDrag(dialog);
	document.body.appendChild(dialog);
	return dialog;
}

let activeContext: CommandPaletteContext | undefined;
let activeController: AbortController | null = null;

/**
 * コマンドパレットを閉じる
 */
export function closeCommandPalette(): void {
	if (typeof document === "undefined") return;
	const dialog = document.getElementById(DIALOG_ID) as HTMLDialogElement | null;
	if (dialog?.open) {
		dialog.close();
	}
}

/**
 * コマンドパレットを開き、既に開いている場合は閉じる（トグル動作）
 */
export function showCommandPalette(context?: CommandPaletteContext): void {
	if (typeof document === "undefined") return;

	const existing = document.getElementById(
		DIALOG_ID,
	) as HTMLDialogElement | null;
	if (existing?.open) {
		existing.close();
		return;
	}

	activeContext = context;
	const dialog = existing ?? createCommandPaletteDialog();

	activeController?.abort();
	const controller = new AbortController();
	activeController = controller;
	const { signal } = controller;

	const input = dialog.querySelector<HTMLInputElement>(`#${INPUT_ID}`);
	const listbox = dialog.querySelector<HTMLUListElement>(`#${LISTBOX_ID}`);
	const closeBtn = dialog.querySelector<HTMLButtonElement>(
		".command-palette-close-btn",
	);

	if (!input || !listbox) return;

	const allItems = buildCommandPaletteItems(activeContext);
	let filteredItems = [...allItems];
	let selectedIndex = 0;

	const executeItem = (item: CommandPaletteItem | undefined) => {
		if (!item) return;
		dialog.close("executed");
		if (typeof activeContext?.handleMenuAction === "function") {
			activeContext.handleMenuAction(item.action, item.payload);
		}
	};

	const updateSelectionHighlight = () => {
		const options = listbox.querySelectorAll<HTMLLIElement>('[role="option"]');
		options.forEach((opt, idx) => {
			const isSelected = idx === selectedIndex;
			opt.setAttribute("aria-selected", isSelected ? "true" : "false");
			opt.classList.toggle("is-selected", isSelected);
		});
		const activeOpt = options[selectedIndex];
		if (activeOpt) {
			input.setAttribute("aria-activedescendant", activeOpt.id);
			activeOpt.scrollIntoView?.({ block: "nearest" });
		} else {
			input.setAttribute("aria-activedescendant", "");
		}
	};

	const renderList = () => {
		listbox.textContent = "";
		const query = input.value;
		filteredItems = filterCommandPaletteItems(allItems, query);

		if (filteredItems.length === 0) {
			selectedIndex = -1;
			input.setAttribute("aria-activedescendant", "");
			const emptyEl = document.createElement("li");
			emptyEl.className = "command-palette-empty";
			emptyEl.setAttribute("role", "presentation");
			emptyEl.textContent = t("cmd.empty");
			listbox.appendChild(emptyEl);
			return;
		}

		if (selectedIndex < 0 || selectedIndex >= filteredItems.length) {
			selectedIndex = 0;
		}

		const frag = document.createDocumentFragment();
		filteredItems.forEach((item, idx) => {
			const li = document.createElement("li");
			li.id = `command-palette-option-${idx}`;
			li.className = "command-palette-item";
			li.setAttribute("role", "option");
			li.setAttribute(
				"aria-selected",
				idx === selectedIndex ? "true" : "false",
			);
			if (idx === selectedIndex) {
				li.classList.add("is-selected");
			}

			const left = document.createElement("div");
			left.className = "command-palette-item-main";

			const cat = document.createElement("span");
			cat.className = "command-palette-category";
			cat.textContent = item.category;

			const label = document.createElement("span");
			label.className = "command-palette-label";
			label.appendChild(buildHighlightedLabel(item.label, query));

			left.appendChild(cat);
			left.appendChild(label);
			li.appendChild(left);

			if (item.shortcut) {
				const kbd = document.createElement("kbd");
				kbd.className = "command-palette-shortcut";
				kbd.textContent = item.shortcut;
				li.appendChild(kbd);
			}

			li.addEventListener(
				"mouseenter",
				() => {
					selectedIndex = idx;
					updateSelectionHighlight();
				},
				{ signal },
			);
			li.addEventListener(
				"click",
				() => {
					executeItem(item);
				},
				{ signal },
			);

			frag.appendChild(li);
		});

		listbox.appendChild(frag);
		const activeOpt = listbox.children[selectedIndex] as
			| HTMLElement
			| undefined;
		input.setAttribute("aria-activedescendant", activeOpt?.id ?? "");
	};

	input.value = "";
	renderList();

	input.addEventListener(
		"input",
		() => {
			selectedIndex = 0;
			renderList();
		},
		{ signal },
	);

	input.addEventListener(
		"keydown",
		(e: KeyboardEvent) => {
			if (e.key === "ArrowDown") {
				e.preventDefault();
				if (filteredItems.length > 0) {
					selectedIndex = (selectedIndex + 1) % filteredItems.length;
					updateSelectionHighlight();
				}
			} else if (e.key === "ArrowUp") {
				e.preventDefault();
				if (filteredItems.length > 0) {
					selectedIndex =
						(selectedIndex - 1 + filteredItems.length) % filteredItems.length;
					updateSelectionHighlight();
				}
			} else if (e.key === "Enter") {
				e.preventDefault();
				// IME 変換確定中の Enter による誤実行を防止
				if (e.isComposing || e.keyCode === 229) {
					return;
				}
				executeItem(filteredItems[selectedIndex]);
			}
		},
		{ signal },
	);

	closeBtn?.addEventListener(
		"click",
		() => {
			dialog.close("dismiss");
		},
		{ signal },
	);

	dialog.addEventListener(
		"close",
		() => {
			const reason = dialog.returnValue;
			dialog.returnValue = "";
			controller.abort();
			if (activeController === controller) {
				activeController = null;
			}
			// コマンド実行で別モーダルを開かない場合は hide_modal_window を呼ぶ
			if (reason !== "executed") {
				hideTauriModalWindowIfIdle();
			} else {
				queueMicrotask(() => {
					hideTauriModalWindowIfIdle();
				});
			}
		},
		{ signal },
	);

	if (typeof dialog.showModal === "function") {
		dialog.showModal();
	} else {
		dialog.setAttribute("open", "");
	}

	if (isTauriAvailable()) {
		void invoke("show_modal_window", { skipTaskbar: true }).catch(() => {});
	}

	requestAnimationFrame(() => {
		input.focus();
	});
}

registerCommandPaletteHandler(showCommandPalette);
