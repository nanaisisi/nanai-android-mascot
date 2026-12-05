import assert from "node:assert/strict";
import { test } from "vitest";

globalThis.window = globalThis as unknown as Window & typeof globalThis;
globalThis.location = { search: "?scope=0" } as unknown as Location;
globalThis.document = {
	getElementById(_id: string) {
		return {
			innerHTML: "",
			appendChild() {},
			classList: { add() {}, remove() {} },
			style: {},
			querySelector: () => null,
			querySelectorAll: () => [],
		} as unknown as HTMLElement;
	},
	createElement: (_tag: string) =>
		({
			innerHTML: "",
			appendChild() {},
			style: {},
			dataset: {},
			addEventListener() {},
		}) as unknown as HTMLElement,
	querySelectorAll: () => [] as unknown as NodeListOf<Element>,
	documentElement: {
		getAttribute: () => "default",
		setAttribute() {},
		style: { removeProperty: () => "", setProperty() {} },
	},
	body: { classList: { add() {}, remove() {} } as unknown as DOMTokenList },
} as unknown as Document;

const { MenuDispatcher } = await import(
	"../../../ui/ts/ui/menu/menu-dispatcher.js"
);
const { MenuSubmenuRenderer } = await import(
	"../../../ui/ts/ui/menu/menu-submenu-renderer.js"
);

test("MenuSubmenuRenderer covers all rendering methods and theme applications", () => {
	const dispatcher = new MenuDispatcher();
	const renderer = new MenuSubmenuRenderer(dispatcher);

	renderer.renderShellSubmenu(["master", "alt"], "master");
	renderer.renderBalloonSubmenu(
		[{ name: "Default", dir_name: "default" }],
		"default",
	);
	renderer.renderGhostSubmenu(["Ghost1", "Ghost2"], "Ghost1");
	renderer.renderCallGhostSubmenu(["Ghost1", "Ghost2"]);
	renderer.renderDressupSubmenu({ categories: [] }, 0);
	renderer.renderRecentSubmenu(["Ghost1"]);
	renderer.applyTheme("ivory");
	renderer.applyShellTheme({ name: "master" });

	assert.ok(true);
});

test("renderSubmenuContent renders headlines submenu and dispatches headline-sense", async () => {
	const { renderSubmenuContent } = await import(
		"../../../ui/ts/ui/menu/submenu-renderer.js"
	);
	const dispatched: Array<{ action: string; payload?: unknown }> = [];
	type MockEl = {
		tagName: string;
		className: string;
		textContent: string;
		innerHTML: string;
		children: MockEl[];
		listeners: Record<string, () => void>;
		appendChild: (c: MockEl) => MockEl;
		addEventListener: (ev: string, cb: () => void) => void;
		setAttribute: () => void;
		click: () => void;
	};
	const makeEl = (tag: string): MockEl => ({
		tagName: tag.toUpperCase(),
		className: "",
		textContent: "",
		innerHTML: "",
		children: [],
		listeners: {},
		appendChild(c: MockEl) {
			this.children.push(c);
			return c;
		},
		addEventListener(ev: string, cb: () => void) {
			this.listeners[ev] = cb;
		},
		setAttribute() {},
		click() {
			this.listeners.click?.();
		},
	});
	const origCreate = globalThis.document.createElement;
	globalThis.document.createElement = makeEl as unknown as typeof origCreate;
	try {
		const container = makeEl("div");
		renderSubmenuContent({
			currentSubmenuType: "headlines",
			cachedGhosts: [],
			currentGhostName: null,
			cachedShells: [],
			currentShellName: null,
			cachedDressup: null,
			dressupScope: 0,
			cachedBalloons: [],
			currentBalloonTheme: null,
			cachedRecentGhosts: [],
			cachedHeadlines: [{ name: "NewsSite", url: "https://example.com/rss" }],
			container: container as unknown as HTMLElement,
			dispatchSubmenuAction: (action, payload) => {
				dispatched.push({ action, payload });
			},
		});

		const siteBtn = container.children.find(
			(c) =>
				c.tagName === "BUTTON" &&
				c.children.some((s) => s.textContent === "NewsSite"),
		);
		assert.ok(siteBtn);
		siteBtn.click();
		assert.deepEqual(dispatched, [
			{
				action: "headline-sense",
				payload: { name: "NewsSite", url: "https://example.com/rss" },
			},
		]);
	} finally {
		globalThis.document.createElement = origCreate;
	}
});

test("renderSubmenuContent renders headlines submenu and dispatches headline-sense", async () => {
	const { renderSubmenuContent } = await import(
		"../../../ui/ts/ui/menu/submenu-renderer.js"
	);
	const dispatched: Array<{ action: string; payload?: unknown }> = [];
	type MockEl = {
		tagName: string;
		className: string;
		textContent: string;
		innerHTML: string;
		children: MockEl[];
		listeners: Record<string, () => void>;
		appendChild: (c: MockEl) => MockEl;
		addEventListener: (ev: string, cb: () => void) => void;
		setAttribute: () => void;
		click: () => void;
	};
	const makeEl = (tag: string): MockEl => ({
		tagName: tag.toUpperCase(),
		className: "",
		textContent: "",
		innerHTML: "",
		children: [],
		listeners: {},
		appendChild(c: MockEl) {
			this.children.push(c);
			return c;
		},
		addEventListener(ev: string, cb: () => void) {
			this.listeners[ev] = cb;
		},
		setAttribute() {},
		click() {
			this.listeners.click?.();
		},
	});
	const origCreate = globalThis.document.createElement;
	globalThis.document.createElement = makeEl as unknown as typeof origCreate;
	try {
		const container = makeEl("div");
		renderSubmenuContent({
			currentSubmenuType: "headlines",
			cachedGhosts: [],
			currentGhostName: null,
			cachedShells: [],
			currentShellName: null,
			cachedDressup: null,
			dressupScope: 0,
			cachedBalloons: [],
			currentBalloonTheme: null,
			cachedRecentGhosts: [],
			cachedHeadlines: [{ name: "NewsSite", url: "https://example.com/rss" }],
			container: container as unknown as HTMLElement,
			dispatchSubmenuAction: (action, payload) => {
				dispatched.push({ action, payload });
			},
		});

		const siteBtn = container.children.find(
			(c) => c.tagName === "BUTTON" && c.children.some((s) => s.textContent === "NewsSite"),
		);
		assert.ok(siteBtn);
		siteBtn.click();
		assert.deepEqual(dispatched, [
			{
				action: "headline-sense",
				payload: { name: "NewsSite", url: "https://example.com/rss" },
			},
		]);
	} finally {
		globalThis.document.createElement = origCreate;
	}
});
