import assert from "node:assert/strict";
import { test } from "vitest";

interface MockRendererElement {
	tagName: string;
	className: string;
	innerHTML: string;
	style: Record<string, string>;
	_listeners?: Record<string, (ev: unknown) => void>;
	addEventListener(type: string, cb: (ev: unknown) => void): void;
	click(): void;
}

interface DispatchedAction {
	action: string;
	payload?: unknown;
}

globalThis.window = globalThis as unknown as Window & typeof globalThis;
const children: MockRendererElement[] = [];
globalThis.document = {
	getElementById(id: string) {
		if (id === "submenu-content") {
			return {
				innerHTML: "",
				children,
				appendChild(child: MockRendererElement) {
					this.children.push(child);
				},
			};
		}
		return null;
	},
	createElement(tag: string): MockRendererElement {
		return {
			tagName: tag.toUpperCase(),
			className: "",
			innerHTML: "",
			style: {},
			addEventListener(type: string, cb: (ev: unknown) => void) {
				this._listeners = this._listeners || {};
				this._listeners[type] = cb;
			},
			click() {
				this._listeners?.click?.({});
			},
		};
	},
} as unknown as Document;

const { setProfileSetting } = await import(
	"../../../ui/ts/core/app-settings.js"
);
const { renderSubmenuContent } = await import(
	"../../../ui/ts/ui/menu/submenu-renderer.js"
);

test("renderSubmenuContent covers all submenu types (ghost, shell, dressup, balloon, recent)", () => {
	const dispatched: DispatchedAction[] = [];
	const dispatchSubmenuAction = (action: string, payload?: unknown) => {
		dispatched.push({ action, payload });
	};

	// 1. type = "ghost"
	children.length = 0;
	renderSubmenuContent({
		currentSubmenuType: "ghost",
		cachedGhosts: ["Ghost1", { name: "Ghost2" }],
		currentGhostName: "Ghost1",
		cachedShells: [],
		currentShellName: "",
		cachedDressup: null,
		dressupScope: 0,
		cachedBalloons: [],
		currentBalloonTheme: "",
		cachedRecentGhosts: [],
		dispatchSubmenuAction,
	});
	assert.ok(children.length > 0);
	children[0].click();
	assert.equal(dispatched[0].action, "switch-ghost");

	// 2. type = "shell"
	children.length = 0;
	dispatched.length = 0;
	renderSubmenuContent({
		currentSubmenuType: "shell",
		cachedGhosts: [],
		currentGhostName: "",
		cachedShells: [],
		currentShellName: null,
		cachedDressup: null,
		dressupScope: 0,
		cachedBalloons: [],
		currentBalloonTheme: "",
		cachedRecentGhosts: [],
		skipDirectInvoke: true,
		hasSyncedShells: false,
		dispatchSubmenuAction,
	});
	assert.equal(children.length, 0);

	children.length = 0;
	dispatched.length = 0;
	renderSubmenuContent({
		currentSubmenuType: "shell",
		cachedGhosts: [],
		currentGhostName: "",
		cachedShells: ["master", { name: "alt", display_name: "Alternative" }],
		currentShellName: null,
		cachedDressup: null,
		dressupScope: 0,
		cachedBalloons: [],
		currentBalloonTheme: "",
		cachedRecentGhosts: [],
		skipDirectInvoke: true,
		hasSyncedShells: true,
		dispatchSubmenuAction,
	});
	assert.equal(children.length, 2);
	assert.ok(children[0].className.includes("is-current"));
	assert.ok(children[0].innerHTML.includes("✓"));
	children[1].click();
	assert.equal(dispatched[0].action, "switch-shell");

	// 3. type = "dressup" (Sakura & Kero, empty categories)
	children.length = 0;
	dispatched.length = 0;
	renderSubmenuContent({
		currentSubmenuType: "dressup",
		cachedGhosts: [],
		currentGhostName: "",
		cachedShells: [],
		currentShellName: "",
		cachedDressup: {
			sakura: {
				categories: [
					{ category: "Hat", parts: [{ part: "Ribbon", on: true }] },
				],
			},
			kero: { categories: [] },
		},
		dressupScope: 0,
		cachedBalloons: [],
		currentBalloonTheme: "",
		cachedRecentGhosts: [],
		dispatchSubmenuAction,
	});
	assert.ok(children.length > 0);
	children[1].click(); // click part button
	assert.equal(dispatched[0].action, "dressup-toggle");

	// Test kero empty dressup
	children.length = 0;
	renderSubmenuContent({
		currentSubmenuType: "dressup",
		cachedGhosts: [],
		currentGhostName: "",
		cachedShells: [],
		currentShellName: "",
		cachedDressup: { sakura: { categories: [] }, kero: { categories: [] } },
		dressupScope: 1,
		cachedBalloons: [],
		currentBalloonTheme: "",
		cachedRecentGhosts: [],
		dispatchSubmenuAction,
	});
	assert.ok(children.length > 0); // shows "(着せ替えパーツなし)"

	// 4. type = "balloon"
	children.length = 0;
	dispatched.length = 0;
	renderSubmenuContent({
		currentSubmenuType: "balloon",
		cachedGhosts: [],
		currentGhostName: "",
		cachedShells: [],
		currentShellName: "",
		cachedDressup: null,
		dressupScope: 0,
		cachedBalloons: [{ dir_name: "ivory", name: "Ivory" }],
		currentBalloonTheme: "ivory",
		cachedRecentGhosts: [],
		dispatchSubmenuAction,
	});
	assert.ok(children.length > 0);
	children[0].click();
	assert.equal(dispatched[0].action, "balloon-theme-ivory");

	// 5. type = "recent" (with items and empty)
	children.length = 0;
	dispatched.length = 0;
	renderSubmenuContent({
		currentSubmenuType: "recent",
		cachedGhosts: [],
		currentGhostName: "",
		cachedShells: [],
		currentShellName: "",
		cachedDressup: null,
		dressupScope: 0,
		cachedBalloons: [],
		currentBalloonTheme: "",
		cachedRecentGhosts: ["Ghost1"],
		dispatchSubmenuAction,
	});
	assert.ok(children.length > 0);
	children[0].click();
	assert.equal(dispatched[0].action, "recent-ghost");

	// Empty recent
	children.length = 0;
	renderSubmenuContent({
		currentSubmenuType: "recent",
		cachedGhosts: [],
		currentGhostName: "",
		cachedShells: [],
		currentShellName: "",
		cachedDressup: null,
		dressupScope: 0,
		cachedBalloons: [],
		currentBalloonTheme: "",
		cachedRecentGhosts: [],
		dispatchSubmenuAction,
	});
	assert.ok(children.length > 0);

	// 6. type = "call-ghost" (with items and empty)
	children.length = 0;
	dispatched.length = 0;
	renderSubmenuContent({
		currentSubmenuType: "call-ghost",
		cachedGhosts: ["Ghost1", { name: "Ghost2" }],
		currentGhostName: "Ghost1",
		cachedShells: [],
		currentShellName: "",
		cachedDressup: null,
		dressupScope: 0,
		cachedBalloons: [],
		currentBalloonTheme: "",
		cachedRecentGhosts: [],
		dispatchSubmenuAction,
	});
	assert.equal(children.length, 2);
	children[0].click();
	assert.equal(dispatched[0].action, "call-ghost");
	assert.equal(dispatched[0].payload, "Ghost1");

	// Empty ghost list
	children.length = 0;
	renderSubmenuContent({
		currentSubmenuType: "ghost",
		cachedGhosts: [],
		currentGhostName: "",
		cachedShells: [],
		currentShellName: "",
		cachedDressup: null,
		dressupScope: 0,
		cachedBalloons: [],
		currentBalloonTheme: "",
		cachedRecentGhosts: [],
		dispatchSubmenuAction,
	});
	assert.equal(children.length, 1);
	assert.ok(children[0].className.includes("is-disabled"));

	// 7. type = "ghost-history" alias & custom container
	const customChildren: MockRendererElement[] = [];
	const customContainer = {
		innerHTML: "",
		children: customChildren,
		appendChild(child: MockRendererElement) {
			customChildren.push(child);
		},
	} as unknown as HTMLElement;
	dispatched.length = 0;
	renderSubmenuContent({
		currentSubmenuType: "ghost-history",
		cachedGhosts: [],
		currentGhostName: "",
		cachedShells: [],
		currentShellName: "",
		cachedDressup: null,
		dressupScope: 0,
		cachedBalloons: [],
		currentBalloonTheme: "",
		cachedRecentGhosts: ["GhostHistory1"],
		container: customContainer,
		dispatchSubmenuAction,
	});
	assert.equal(customChildren.length, 1);
	customChildren[0].click();
	assert.equal(dispatched[0].action, "recent-ghost");

	// 8. type = "plugin" (empty and populated)
	children.length = 0;
	dispatched.length = 0;
	renderSubmenuContent({
		currentSubmenuType: "plugin",
		cachedGhosts: [],
		currentGhostName: "",
		cachedShells: [],
		currentShellName: "",
		cachedDressup: null,
		dressupScope: 0,
		cachedBalloons: [],
		currentBalloonTheme: "",
		cachedRecentGhosts: [],
		cachedPlugins: [],
		dispatchSubmenuAction,
	});
	assert.equal(children.length, 3);
	assert.ok(children[0].className.includes("is-disabled"));
	children[2].click();
	assert.equal(dispatched[0].action, "plugins");

	children.length = 0;
	dispatched.length = 0;
	renderSubmenuContent({
		currentSubmenuType: "plugin",
		cachedGhosts: [],
		currentGhostName: "",
		cachedShells: [],
		currentShellName: "",
		cachedDressup: null,
		dressupScope: 0,
		cachedBalloons: [],
		currentBalloonTheme: "",
		cachedRecentGhosts: [],
		cachedPlugins: ["SamplePlugin"],
		dispatchSubmenuAction,
	});
	assert.equal(children.length, 3);
	children[0].click();
	assert.equal(dispatched[0].action, "plugins");
	assert.deepEqual(dispatched[0].payload, { name: "SamplePlugin" });

	assert.ok(true);
});

test("utility submenu places developer items immediately below open-folder and hides them when developer mode is disabled", () => {
	const g = globalThis as unknown as {
		localStorage?: Storage;
	};
	const origLocalStorage = g.localStorage;
	const dispatched: DispatchedAction[] = [];
	const dispatchSubmenuAction = (action: string, payload?: unknown) => {
		dispatched.push({ action, payload });
	};

	try {
		// 1. Developer mode enabled
		setProfileSetting("developerModeEnabled", true);
		g.localStorage = {
			length: 1,
			clear: () => {},
			key: () => null,
			removeItem: () => {},
			setItem: () => {},
			getItem: (key: string) =>
				key === "nanai-android-mascot-settings"
					? JSON.stringify({ developerModeEnabled: true })
					: null,
		} satisfies Storage;

		children.length = 0;
		renderSubmenuContent({
			currentSubmenuType: "utility",
			cachedGhosts: [],
			currentGhostName: "",
			cachedShells: [],
			currentShellName: "",
			cachedDressup: null,
			dressupScope: 0,
			cachedBalloons: [],
			currentBalloonTheme: "",
			cachedRecentGhosts: [],
			dispatchSubmenuAction,
		});

		const labels = children.map((el) => el.innerHTML);
		const folderIdx = labels.findIndex((html) =>
			html.includes("フォルダを選択する (<u>S</u>)"),
		);
		const scriptLogIdx = labels.findIndex((html) =>
			html.includes("スクリプトログ (<u>L</u>)"),
		);
		const devPaletteIdx = labels.findIndex((html) =>
			html.includes("開発用パレット (<u>D</u>)"),
		);
		const clearCacheIdx = labels.findIndex((html) =>
			html.includes("ゴーストキャッシュ開放 (<u>G</u>)"),
		);

		assert.ok(folderIdx >= 0);
		assert.equal(scriptLogIdx, folderIdx + 2);
		assert.equal(devPaletteIdx, folderIdx + 3);
		assert.equal(clearCacheIdx, folderIdx + 5);
		assert.equal(
			children.some((el) => el.tagName === "HR"),
			true,
		);

		children[scriptLogIdx].click();
		children[devPaletteIdx].click();
		assert.deepEqual(
			dispatched.map((d) => d.action),
			["script-log", "dev-palette"],
		);

		// 2. Developer mode disabled
		setProfileSetting("developerModeEnabled", false);
		g.localStorage = {
			length: 1,
			clear: () => {},
			key: () => null,
			removeItem: () => {},
			setItem: () => {},
			getItem: (key: string) =>
				key === "nanai-android-mascot-settings"
					? JSON.stringify({ developerModeEnabled: false })
					: null,
		} satisfies Storage;

		children.length = 0;
		renderSubmenuContent({
			currentSubmenuType: "utility",
			cachedGhosts: [],
			currentGhostName: "",
			cachedShells: [],
			currentShellName: "",
			cachedDressup: null,
			dressupScope: 0,
			cachedBalloons: [],
			currentBalloonTheme: "",
			cachedRecentGhosts: [],
			dispatchSubmenuAction,
		});

		const nonDevLabels = children.map((el) => el.innerHTML);
		const nonDevFolderIdx = nonDevLabels.findIndex((html) =>
			html.includes("フォルダを選択する (<u>S</u>)"),
		);
		const nonDevClearCacheIdx = nonDevLabels.findIndex((html) =>
			html.includes("ゴーストキャッシュ開放 (<u>G</u>)"),
		);
		assert.equal(
			nonDevLabels.some(
				(html) =>
					html.includes("スクリプトログ (<u>L</u>)") ||
					html.includes("開発用パレット (<u>D</u>)"),
			),
			false,
		);
		assert.equal(nonDevClearCacheIdx, nonDevFolderIdx + 2);
	} finally {
		if (origLocalStorage === undefined) {
			delete g.localStorage;
		} else {
			g.localStorage = origLocalStorage;
		}
	}
});

test("renderSubmenuContent renders biff, inquire, and language submenus and dispatches actions", () => {
	const g = globalThis as unknown as { localStorage?: Storage };
	const origLocalStorage = g.localStorage;
	g.localStorage = {
		length: 0,
		key: () => null,
		clear: () => {},
		removeItem: () => {},
		setItem: () => {},
		getItem: (key: string) =>
			key === "nanai-android-mascot-settings"
				? JSON.stringify({ autoBiffEnabled: true, uiLanguage: "en" })
				: null,
	} satisfies Storage;

	try {
		const dispatched: Array<{ action: string; payload?: unknown }> = [];
		const dispatchSubmenuAction = (action: string, payload?: unknown) => {
			dispatched.push({ action, payload });
		};

		children.length = 0;
		renderSubmenuContent({
			currentSubmenuType: "biff",
			cachedGhosts: [],
			currentGhostName: "",
			cachedShells: [],
			currentShellName: "",
			cachedDressup: null,
			dressupScope: 0,
			cachedBalloons: [],
			currentBalloonTheme: "",
			cachedRecentGhosts: [],
			dispatchSubmenuAction,
		});
		assert.ok(
			children.some((el) => el.innerHTML.includes("メールチェック (<u>M</u>)")),
		);
		assert.ok(
			children.some(
				(el) =>
					el.innerHTML.includes("自動メールチェック") &&
					el.className.includes("is-current"),
			),
		);
		children[0].click();
		assert.deepEqual(dispatched[0], { action: "biff", payload: undefined });

		children.length = 0;
		renderSubmenuContent({
			currentSubmenuType: "inquire",
			cachedGhosts: [],
			currentGhostName: "",
			cachedShells: [],
			currentShellName: "",
			cachedDressup: null,
			dressupScope: 0,
			cachedBalloons: [],
			currentBalloonTheme: "",
			cachedRecentGhosts: [],
			dispatchSubmenuAction,
		});
		assert.ok(
			children.some((el) =>
				el.innerHTML.includes("バージョン情報 / ヘルプ (<u>A</u>)"),
			),
		);
		assert.ok(
			children.some((el) => el.innerHTML.includes("著作権・ライセンス")),
		);
		children[1].click();
		assert.deepEqual(dispatched[1], { action: "license", payload: undefined });

		children.length = 0;
		renderSubmenuContent({
			currentSubmenuType: "language",
			cachedGhosts: [],
			currentGhostName: "",
			cachedShells: [],
			currentShellName: "",
			cachedDressup: null,
			dressupScope: 0,
			cachedBalloons: [],
			currentBalloonTheme: "",
			cachedRecentGhosts: [],
			dispatchSubmenuAction,
		});
		assert.ok(
			children.some(
				(el) =>
					el.innerHTML.includes("English (英語)") &&
					el.className.includes("is-current"),
			),
		);
		children[1].click();
		assert.deepEqual(dispatched[2], {
			action: "set-ui-language",
			payload: "ja",
		});
	} finally {
		if (origLocalStorage === undefined) {
			delete g.localStorage;
		} else {
			g.localStorage = origLocalStorage;
		}
	}
});

test("settings submenu renders NAM original light/dark theme mode items with backward-compatible defaults", () => {
	const dispatched: DispatchedAction[] = [];
	const dispatchSubmenuAction = (action: string, payload?: unknown) => {
		dispatched.push({ action, payload });
	};

	const renderSettings = () => {
		children.length = 0;
		renderSubmenuContent({
			currentSubmenuType: "settings",
			cachedGhosts: [],
			currentGhostName: "",
			cachedShells: [],
			currentShellName: "",
			cachedDressup: null,
			dressupScope: 0,
			cachedBalloons: [],
			currentBalloonTheme: "",
			cachedRecentGhosts: [],
			dispatchSubmenuAction,
		});
	};

	// デフォルトは auto
	setProfileSetting("darkModeOpt", undefined);
	setProfileSetting("darkMode", undefined);
	renderSettings();

	// 既存のSSP互換項目が先頭側に維持されていること
	assert.ok(children[0].innerHTML.includes("本体設定..."));
	const autoItem = children.find((el) =>
		el.innerHTML.includes("テーマ: 自動 (OS設定)"),
	);
	const lightItem = children.find((el) =>
		el.innerHTML.includes("テーマ: ライトモード"),
	);
	const darkItem = children.find((el) =>
		el.innerHTML.includes("テーマ: ダークモード"),
	);
	assert.ok(autoItem && lightItem && darkItem);
	assert.ok(autoItem.className.includes("is-current"));
	assert.ok(!lightItem.className.includes("is-current"));
	assert.ok(!darkItem.className.includes("is-current"));

	lightItem.click();
	darkItem.click();
	autoItem.click();
	assert.deepEqual(
		dispatched.map((d) => d.action),
		["theme-mode-light", "theme-mode-dark", "theme-mode-auto"],
	);

	// 後方互換: darkMode: true のみの旧設定では dark が選択状態になること
	setProfileSetting("darkModeOpt", undefined);
	setProfileSetting("darkMode", true);
	renderSettings();
	const darkLegacyItem = children.find((el) =>
		el.innerHTML.includes("テーマ: ダークモード"),
	);
	assert.ok(darkLegacyItem?.className.includes("is-current"));

	// 明示的な light 指定
	setProfileSetting("darkModeOpt", "light");
	setProfileSetting("darkMode", false);
	renderSettings();
	const lightActiveItem = children.find((el) =>
		el.innerHTML.includes("テーマ: ライトモード"),
	);
	assert.ok(lightActiveItem?.className.includes("is-current"));
});
