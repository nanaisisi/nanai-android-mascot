import assert from "node:assert/strict";
import { test } from "vitest";
import type {
	AppModalTarget,
	ModalManager,
} from "../../../ui/ts/ui/modal/modal.js";

interface MockExplorerRow {
	className: string;
	innerHTML: string;
	_listeners?: Record<string, (event?: unknown) => void>;
	addEventListener: (type: string, cb: (event?: unknown) => void) => void;
	click: () => void;
	dblclick: () => void;
}

interface MockExplorerElement {
	value: string;
	textContent: string;
	innerHTML: string;
	children: MockExplorerRow[];
	_listeners?: Record<string, (event?: unknown) => void>;
	appendChild: (child: MockExplorerRow) => void;
	addEventListener: (type: string, cb: (event?: unknown) => void) => void;
	querySelector: (sel: string) => MockExplorerElement;
	querySelectorAll: () => unknown[];
}

interface MockHeaderElement {
	dataset: Record<string, string>;
	textContent: string;
	_listeners?: Record<string, (event?: unknown) => void>;
	addEventListener: (t: string, cb: (event?: unknown) => void) => void;
}

globalThis.window = globalThis as unknown as Window & typeof globalThis;
globalThis.document = {
	createElement: (_tag: string) => {
		const row: MockExplorerRow = {
			className: "",
			innerHTML: "",
			addEventListener(type: string, cb: (event?: unknown) => void) {
				this._listeners = this._listeners || {};
				this._listeners[type] = cb;
			},
			click() {
				this._listeners?.click?.({});
			},
			dblclick() {
				this._listeners?.dblclick?.({});
			},
		};
		return row as unknown as HTMLElement;
	},
} as unknown as Document;

const { setupExplorerListeners } = await import(
	"../../../ui/ts/ui/modal/modal-explorer.js"
);

test("setupExplorerListeners covers load, render, filtering, sorting, and user actions", async () => {
	const elements: Record<string, MockExplorerElement> = {};
	const getEl = (id: string): MockExplorerElement => {
		if (!elements[id]) {
			elements[id] = {
				value: "",
				textContent: "",
				innerHTML: "",
				children: [],
				appendChild(child: MockExplorerRow) {
					this.children.push(child);
				},
				addEventListener(type: string, cb: (event?: unknown) => void) {
					this._listeners = this._listeners || {};
					this._listeners[type] = cb;
				},
				querySelector: (sel: string) => getEl(sel.replace("#", "")),
				querySelectorAll: () => [],
			};
		}
		return elements[id];
	};

	const mockModalManager = {
		_thList: null as MockHeaderElement[] | null,
		hidden: false,
		content: {
			querySelector: (sel: string) => getEl(sel.replace("#", "")),
			querySelectorAll: (sel: string) => {
				if (sel === "th[data-sort]") {
					if (!mockModalManager._thList) {
						mockModalManager._thList = [
							{
								dataset: { sort: "name" },
								textContent: "Name",
								addEventListener(t: string, cb: (event?: unknown) => void) {
									this._listeners = this._listeners || {};
									this._listeners[t] = cb;
								},
							},
							{
								dataset: { sort: "craftman" },
								textContent: "Craftman",
								addEventListener(t: string, cb: (event?: unknown) => void) {
									this._listeners = this._listeners || {};
									this._listeners[t] = cb;
								},
							},
							{
								dataset: {},
								textContent: "NoKey",
								addEventListener(t: string, cb: (event?: unknown) => void) {
									this._listeners = this._listeners || {};
									this._listeners[t] = cb;
								},
							},
						];
					}
					return mockModalManager._thList;
				}
				return [];
			},
		},
		hide() {
			this.hidden = true;
		},
	};

	const mockGhostController: {
		currentGhost: { name: string };
		selectedName?: string;
		scanGhosts: () => Promise<
			Array<{ name: string; craftman: string; path: string }>
		>;
		selectGhost: (name: string) => Promise<void>;
	} = {
		currentGhost: { name: "Ghost1" },
		scanGhosts: async () => [
			{ name: "Ghost1", craftman: "AuthorA", path: "/path1" },
			{ name: "Ghost2", craftman: "AuthorB", path: "/path2" },
		],
		selectGhost: async (name: string) => {
			mockGhostController.selectedName = name;
		},
	};
	const mockApp: AppModalTarget = {
		ghostController: mockGhostController,
	};

	setupExplorerListeners(mockModalManager as unknown as ModalManager, mockApp);
	await new Promise((r) => setTimeout(r, 20));

	// Test search input
	const search = getEl("explorer-search");
	search.value = "Ghost2";
	search._listeners?.input?.({});

	// Test refresh btn
	const refreshBtn = getEl("explorer-refresh-btn");
	refreshBtn._listeners?.click?.({});

	// Test sorting: click header ascending, then descending, then new key, then no-key header
	const thList = mockModalManager.content.querySelectorAll(
		"th[data-sort]",
	) as MockHeaderElement[];
	thList[0]._listeners?.click?.({});
	thList[0]._listeners?.click?.({});
	thList[1]._listeners?.click?.({});
	thList[2]._listeners?.click?.({});

	// Test row click and dblclick
	const rows = getEl("explorer-rows");
	if (rows.children.length > 0) {
		rows.children[0].click();
		rows.children[0].dblclick();
	}

	// Test switch btn
	const switchBtn = getEl("explorer-switch-btn");
	switchBtn._listeners?.click?.({});

	// Test switch btn with no selection
	mockGhostController.scanGhosts = async () => [];
	refreshBtn._listeners?.click?.({});
	await new Promise((r) => setTimeout(r, 20));
	switchBtn._listeners?.click?.({});

	// Test close btn
	const closeBtn = getEl("explorer-close-btn");
	closeBtn._listeners?.click?.({});
	assert.equal(mockModalManager.hidden, true);

	assert.ok(true);
});

test("setupExplorerListeners supports SSP-compatible favorites, ♥only filter, Ctrl+D, and persistence", async () => {
	const { getProfileState, removeProfileState } = await import(
		"../../../ui/ts/core/app-settings.js"
	);
	const { EXPLORER_FAVORITES_KEY, EXPLORER_FAVORITES_ONLY_KEY } = await import(
		"../../../ui/ts/ui/modal/modal-explorer.js"
	);

	removeProfileState(EXPLORER_FAVORITES_KEY);
	removeProfileState(EXPLORER_FAVORITES_ONLY_KEY);

	const origCreateElement = globalThis.document.createElement;
	const favButtons = new WeakMap<
		object,
		{
			_listeners: Record<string, (e?: unknown) => void>;
			addEventListener: (t: string, cb: (e?: unknown) => void) => void;
		}
	>();

	globalThis.document.createElement = ((tag: string) => {
		const row = origCreateElement(tag) as unknown as MockExplorerRow & {
			querySelector?: (sel: string) => unknown;
		};
		const btn = {
			_listeners: {} as Record<string, (e?: unknown) => void>,
			addEventListener(t: string, cb: (e?: unknown) => void) {
				this._listeners[t] = cb;
			},
		};
		favButtons.set(row, btn);
		row.querySelector = (sel: string) => {
			if (sel === ".explorer-fav-btn") return btn;
			return null;
		};
		return row as unknown as HTMLElement;
	}) as typeof globalThis.document.createElement;

	try {
		const createHarness = () => {
			const elements: Record<
				string,
				MockExplorerElement & { checked?: boolean }
			> = {};
			const getEl = (id: string) => {
				if (!elements[id]) {
					let _innerHTML = "";
					const el: MockExplorerElement & { checked?: boolean } = {
						value: "",
						checked: false,
						textContent: "",
						get innerHTML() {
							return _innerHTML;
						},
						set innerHTML(val: string) {
							_innerHTML = val;
							if (val === "") {
								this.children = [];
							}
						},
						children: [],
						appendChild(child: MockExplorerRow) {
							this.children.push(child);
						},
						addEventListener(type: string, cb: (event?: unknown) => void) {
							this._listeners = this._listeners || {};
							this._listeners[type] = cb;
						},
						querySelector: (sel: string) => getEl(sel.replace("#", "")),
						querySelectorAll: () => [],
					};
					elements[id] = el;
				}
				return elements[id];
			};
			const contentListeners: Record<string, (event?: unknown) => void> = {};
			const thList: MockHeaderElement[] = [
				{
					dataset: { sort: "favorite" },
					textContent: "♥",
					addEventListener(t: string, cb: (event?: unknown) => void) {
						this._listeners = this._listeners || {};
						this._listeners[t] = cb;
					},
				},
				{
					dataset: { sort: "name" },
					textContent: "名前",
					addEventListener(t: string, cb: (event?: unknown) => void) {
						this._listeners = this._listeners || {};
						this._listeners[t] = cb;
					},
				},
			];
			const mockModalManager = {
				hidden: false,
				content: {
					querySelector: (sel: string) => getEl(sel.replace("#", "")),
					querySelectorAll: (sel: string) =>
						sel === "th[data-sort]" ? thList : [],
					addEventListener(type: string, cb: (event?: unknown) => void) {
						contentListeners[type] = cb;
					},
				},
				hide() {
					this.hidden = true;
				},
			};
			let switchedTo: string | null = null;
			const mockApp: AppModalTarget = {
				ghostController: {
					currentGhost: { name: "Alpha" },
					scanGhosts: async () => [
						{ name: "Alpha", craftman: "A", path: "C:/ghost/alpha" },
						{ name: "Beta", craftman: "B", path: "C:/ghost/beta" },
					],
					selectGhost: async (name: string) => {
						switchedTo = name;
					},
				},
			};
			setupExplorerListeners(
				mockModalManager as unknown as ModalManager,
				mockApp,
			);
			return {
				getEl,
				contentListeners,
				thList,
				mockModalManager,
				getSwitchedTo: () => switchedTo,
			};
		};

		const h1 = createHarness();
		await new Promise((r) => setTimeout(r, 20));

		const rows = h1.getEl("explorer-rows");
		assert.equal(rows.children.length, 2);
		assert.ok(
			rows.children[0].innerHTML.startsWith('<td class="explorer-fav-cell">'),
		);
		assert.ok(rows.children[0].innerHTML.includes(">♡</button>"));

		// Click heart on second row ("Beta")
		let stopped = false;
		favButtons.get(rows.children[1])?._listeners.click?.({
			stopPropagation: () => {
				stopped = true;
			},
		});
		assert.equal(stopped, true);
		assert.ok(rows.children[1].innerHTML.includes("is-favorite"));
		assert.ok(rows.children[1].innerHTML.includes(">♥</button>"));
		assert.equal(
			getProfileState(EXPLORER_FAVORITES_KEY),
			JSON.stringify(["C:/ghost/beta"]),
		);

		// Double-click heart must not trigger ghost switch
		let dblStopped = false;
		favButtons.get(rows.children[1])?._listeners.dblclick?.({
			stopPropagation: () => {
				dblStopped = true;
			},
		});
		assert.equal(dblStopped, true);
		assert.equal(h1.getSwitchedTo(), null);
		assert.equal(h1.mockModalManager.hidden, false);

		// Sort by favorite ascending -> Beta (favorite) comes first
		h1.thList[0]._listeners?.click?.({});
		assert.ok(rows.children[0].innerHTML.includes("Beta"));

		// Enable ♥only filter
		const favOnly = h1.getEl("explorer-fav-only");
		favOnly.checked = true;
		favOnly._listeners?.change?.({});
		assert.equal(rows.children.length, 1);
		assert.ok(rows.children[0].innerHTML.includes("Beta"));
		assert.equal(getProfileState(EXPLORER_FAVORITES_ONLY_KEY), "true");

		// Re-open explorer -> favorites & ♥only state persist
		const h2 = createHarness();
		await new Promise((r) => setTimeout(r, 20));
		assert.equal(h2.getEl("explorer-fav-only").checked, true);
		assert.equal(h2.getEl("explorer-rows").children.length, 1);
		assert.ok(h2.getEl("explorer-rows").children[0].innerHTML.includes("Beta"));

		// Ctrl+D un-favorites selected ("Alpha" is initially selected, so select Beta then Ctrl+D)
		h2.getEl("explorer-rows").children[0].click();
		let prevented = false;
		h2.contentListeners.keydown?.({
			ctrlKey: true,
			metaKey: false,
			key: "d",
			preventDefault: () => {
				prevented = true;
			},
		});
		assert.equal(prevented, true);
		assert.equal(h2.getEl("explorer-rows").children.length, 0);
		assert.ok(
			h2.getEl("explorer-status").textContent.includes("フィルタ外: 1 件"),
		);
	} finally {
		globalThis.document.createElement = origCreateElement;
		removeProfileState(EXPLORER_FAVORITES_KEY);
		removeProfileState(EXPLORER_FAVORITES_ONLY_KEY);
	}
});

test("setupExplorerListeners balances ♥only, search filter, and startup last-boot list", async () => {
	const { setProfileState, removeProfileState } = await import(
		"../../../ui/ts/core/app-settings.js"
	);
	const { EXPLORER_FAVORITES_KEY, EXPLORER_FAVORITES_ONLY_KEY } = await import(
		"../../../ui/ts/ui/modal/modal-explorer.js"
	);

	removeProfileState(EXPLORER_FAVORITES_KEY);
	removeProfileState(EXPLORER_FAVORITES_ONLY_KEY);
	setProfileState(EXPLORER_FAVORITES_KEY, JSON.stringify(["C:/ghost/fav"]));
	setProfileState(EXPLORER_FAVORITES_ONLY_KEY, "true");

	const origCreateElement = globalThis.document.createElement;
	globalThis.document.createElement = ((tag: string) => {
		const row = origCreateElement(tag) as unknown as MockExplorerRow & {
			querySelector?: (sel: string) => unknown;
		};
		row.querySelector = () => null;
		return row as unknown as HTMLElement;
	}) as typeof globalThis.document.createElement;

	try {
		const elements: Record<
			string,
			MockExplorerElement & { checked?: boolean }
		> = {};
		const getEl = (id: string) => {
			if (!elements[id]) {
				let _innerHTML = "";
				elements[id] = {
					value: "",
					checked: false,
					textContent: "",
					get innerHTML() {
						return _innerHTML;
					},
					set innerHTML(val: string) {
						_innerHTML = val;
						if (val === "") this.children = [];
					},
					children: [],
					appendChild(child: MockExplorerRow) {
						this.children.push(child);
					},
					addEventListener(type: string, cb: (event?: unknown) => void) {
						this._listeners = this._listeners || {};
						this._listeners[type] = cb;
					},
					querySelector: (sel: string) => getEl(sel.replace("#", "")),
					querySelectorAll: () => [],
				};
			}
			return elements[id];
		};
		const contentListeners: Record<string, (event?: unknown) => void> = {};
		const mockModalManager = {
			hidden: false,
			content: {
				querySelector: (sel: string) => getEl(sel.replace("#", "")),
				querySelectorAll: () => [],
				addEventListener(type: string, cb: (event?: unknown) => void) {
					contentListeners[type] = cb;
				},
			},
			hide() {
				this.hidden = true;
			},
		};
		const mockApp: AppModalTarget = {
			ghostController: {
				currentGhost: { name: "FavGhost" },
				scanGhosts: async () => [
					{ name: "FavGhost", craftman: "Author1", path: "C:/ghost/fav" },
					{
						name: "LastBootGhost",
						craftman: "Author2",
						path: "C:/ghost/last",
					},
					{
						name: "さくら",
						craftman: "Other",
						path: "C:/ghost/other",
					},
				],
				selectGhost: async () => {},
			},
		};

		setupExplorerListeners(
			mockModalManager as unknown as ModalManager,
			mockApp,
			{ startupSelectMode: true, lastGhosts: ["LastBootGhost"] },
		);
		await new Promise((r) => setTimeout(r, 20));

		const rows = getEl("explorer-rows");
		// ♥only is ON, search is empty -> FavGhost + LastBootGhost (with 前回起動 badge) are shown
		assert.equal(rows.children.length, 2);
		assert.ok(rows.children[1].innerHTML.includes("LastBootGhost"));
		assert.ok(rows.children[1].innerHTML.includes("前回起動"));
		assert.ok(rows.children[1].className.includes("is-selected"));

		// Typing search query "Fav" overrides last-boot exception and hides LastBootGhost,
		// while status indicates 1 selected item is outside the filter
		const search = getEl("explorer-search");
		search.value = "ｆａｖ";
		search._listeners?.input?.({});
		assert.equal(rows.children.length, 1);
		assert.ok(rows.children[0].innerHTML.includes("FavGhost"));
		assert.ok(
			getEl("explorer-status").textContent.includes("フィルタ外: 1 件"),
		);

		// Clearing search restores LastBootGhost exception
		search.value = "";
		search._listeners?.input?.({});
		assert.equal(rows.children.length, 2);

		// Ctrl+click FavGhost to multi-select (FavGhost=fav, LastBootGhost=not fav)
		rows.children[0]._listeners?.click?.({ ctrlKey: true });
		// Ctrl+D with mixed selection registers all selected ghosts
		contentListeners.keydown?.({
			ctrlKey: true,
			metaKey: false,
			key: "d",
			preventDefault: () => {},
		});
		// Now LastBootGhost is favorited, so it no longer needs the 前回起動 exception badge
		assert.equal(rows.children[1].innerHTML.includes("前回起動"), false);
		assert.ok(rows.children[1].innerHTML.includes("is-favorite"));
	} finally {
		globalThis.document.createElement = origCreateElement;
		removeProfileState(EXPLORER_FAVORITES_KEY);
		removeProfileState(EXPLORER_FAVORITES_ONLY_KEY);
	}
});

test("setupExplorerListeners balloon tab renders private balloon icon and blocks folder move for private/in-use balloons (SSP 2.9.54)", async () => {
	const { saveSspFolderConfig } = await import(
		"../../../ui/ts/ui/modal/modal-settings-folder.js"
	);
	const origTauriInternals = (globalThis as unknown as Record<string, unknown>)
		.__TAURI_INTERNALS__;
	const origPrompt = globalThis.prompt;
	const invokeCalls: Array<{ cmd: string; args?: Record<string, unknown> }> =
		[];

	await saveSspFolderConfig({
		ghost: [{ path: "assets/ghost", displayName: "標準", enabled: true }],
		balloon: [
			{ path: "assets/balloon", displayName: "標準", enabled: true },
			{ path: "extra/balloon", displayName: "追加", enabled: true },
		],
		headline: [],
		plugin: [],
		selectGhostFolderOnBoot: false,
		selectBalloonFolderOnBoot: false,
		selectInstallFolder: false,
		tempDir: "temp",
		narDir: "nar",
	});

	(globalThis as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
		invoke: async (cmd: string, args?: Record<string, unknown>) => {
			invokeCalls.push({ cmd, args });
			if (cmd === "get_ssp_folder_config") {
				return {
					ghost: [{ path: "assets/ghost", displayName: "標準", enabled: true }],
					balloon: [
						{ path: "assets/balloon", displayName: "標準", enabled: true },
						{ path: "extra/balloon", displayName: "追加", enabled: true },
					],
					headline: [],
					plugin: [],
					selectGhostFolderOnBoot: false,
					selectBalloonFolderOnBoot: false,
					selectInstallFolder: false,
					tempDir: "temp",
					narDir: "nar",
				};
			}
			if (cmd === "scan_balloons") {
				return [
					{
						dir_name: "my_private",
						name: "専用バルーンA",
						path: "ghost/CurrentGhost/balloon/my_private",
						is_private: true,
						descript: { craftman: "GhostAuthor" },
					},
					{
						dir_name: "nam",
						name: "NAM標準",
						path: "assets/balloon/nam",
						is_private: false,
						descript: { craftman: "NAM" },
					},
					{
						dir_name: "shared_other",
						name: "共有サブ",
						path: "assets/balloon/shared_other",
						is_private: false,
						descript: { craftman: "SharedAuthor" },
					},
				];
			}
			if (cmd === "get_balloon_policy") {
				return { effective: null, recommended: null };
			}
			if (cmd === "move_balloon_to_folder") {
				return "extra/balloon/shared_other";
			}
			return null;
		},
	};
	globalThis.prompt = () => "2";

	const elements: Record<
		string,
		MockExplorerElement & {
			disabled?: boolean;
			title?: string;
			classList?: { toggle: () => void };
			setAttribute?: () => void;
		}
	> = {};
	const getEl = (id: string) => {
		if (!elements[id]) {
			elements[id] = {
				value: "",
				textContent: "",
				innerHTML: "",
				disabled: false,
				title: "",
				children: [],
				classList: { toggle: () => {} },
				setAttribute: () => {},
				appendChild(child: MockExplorerRow) {
					this.children.push(child);
				},
				addEventListener(type: string, cb: (event?: unknown) => void) {
					this._listeners = this._listeners || {};
					this._listeners[type] = cb;
				},
				querySelector: (sel: string) => getEl(sel.replace("#", "")),
				querySelectorAll: () => [],
			};
		}
		return elements[id];
	};

	let switchedTheme = "";
	const mockModalManager = {
		hidden: false,
		content: {
			querySelector: (sel: string) => getEl(sel.replace("#", "")),
			querySelectorAll: () => [],
			addEventListener: () => {},
		},
		hide() {
			this.hidden = true;
		},
	};
	const mockApp: AppModalTarget = {
		currentBalloonTheme: "nam",
		ghostController: {
			currentGhost: { name: "CurrentGhost" },
			scanGhosts: async () => [{ name: "CurrentGhost" }],
		},
		setBalloonTheme: (theme: string) => {
			switchedTheme = theme;
		},
	};

	try {
		setupExplorerListeners(
			mockModalManager as unknown as ModalManager,
			mockApp,
			{ initialKind: "balloon" },
		);
		// Flush async promises without using real-clock timers
		for (let i = 0; i < 10; i++) {
			await Promise.resolve();
		}

		// scan_balloons was called with the bound ghost name
		const scanCall = invokeCalls.find((c) => c.cmd === "scan_balloons");
		assert.deepEqual(scanCall?.args, { ghostName: "CurrentGhost" });

		const rows = getEl("explorer-rows");
		assert.equal(rows.children.length, 3);
		// Private balloon is listed first with person-in-bubble SVG icon & badge
		assert.ok(
			rows.children[0].innerHTML.includes("explorer-private-balloon-icon"),
		);
		assert.ok(rows.children[0].innerHTML.includes("専用バルーンA"));
		assert.ok(rows.children[0].innerHTML.includes("専用バルーン"));
		assert.ok(getEl("explorer-status").textContent.includes("うち専用: 1 件"));

		const moveBtn = getEl("explorer-move-folder-btn");
		// Initially in-use balloon ("nam") is selected -> folder move disabled
		assert.equal(moveBtn.disabled, true);

		// Selecting private balloon -> folder move MUST stay disabled (SSP 2.9.54)
		rows.children[0].click();
		assert.equal(moveBtn.disabled, true);
		assert.ok((moveBtn.title || "").includes("専用バルーン"));

		// Selecting unused shared balloon -> folder move enabled and invokes move_balloon_to_folder
		rows.children[2].click();
		assert.equal(moveBtn.disabled, false);
		await moveBtn._listeners?.click?.({});
		for (let i = 0; i < 6; i++) {
			await Promise.resolve();
		}
		const moveCall = invokeCalls.find(
			(c) => c.cmd === "move_balloon_to_folder",
		);
		assert.equal(moveCall?.args?.balloonName, "shared_other");
		assert.equal(moveCall?.args?.targetFolder, "extra/balloon");

		// Double-clicking private balloon switches theme to it
		rows.children[0].dblclick();
		for (let i = 0; i < 6; i++) {
			await Promise.resolve();
		}
		assert.equal(switchedTheme, "my_private");
	} finally {
		(globalThis as unknown as Record<string, unknown>).__TAURI_INTERNALS__ =
			origTauriInternals;
		globalThis.prompt = origPrompt;
	}
});
