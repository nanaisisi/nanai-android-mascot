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

test("renderSubmenuContent renders headlines submenu and dispatches headline-sense (variant 1)", async () => {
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

test("renderSubmenuContent renders headlines submenu and dispatches headline-sense (variant 2)", async () => {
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

test("context-menu.css preserves sidebar image aspect ratio (#327)", async () => {
	const fs = await import("node:fs");
	const css = fs.readFileSync("ui/css/context-menu.css", "utf8");
	const match = css.match(/body\.has-sidebar\s+\.menu-sidebar\s*\{[^}]*\}/);
	assert.ok(match, "body.has-sidebar .menu-sidebar rule should exist");
	assert.ok(
		/background-size:\s*auto\s*,/.test(match[0]),
		"sidebar background-size must render at intrinsic size (auto, not stretched)",
	);
	assert.ok(
		!/background-size:\s*100%\s+100%/.test(match[0]),
		"sidebar background-size must not stretch vertically",
	);
	assert.ok(
		/min-width:\s*var\(--menu-sidebar-min-width,\s*0\)/.test(match[0]),
		"sidebar min-width must not force-expand images narrower than 28px",
	);
	assert.ok(
		css.includes("--menu-sidebar-edge-image"),
		"sidebar should layer edge extension image behind the main sidebar image",
	);

	const submenuCss = fs.readFileSync("ui/css/submenu-window.css", "utf8");
	const submenuMatch = submenuCss.match(
		/body\.has-sidebar\s+\.menu-sidebar\s*\{[^}]*\}/,
	);
	assert.ok(
		submenuMatch,
		"submenu-window.css body.has-sidebar .menu-sidebar rule should exist",
	);
	assert.ok(
		/min-width:\s*var\(--menu-sidebar-min-width,\s*0\)/.test(submenuMatch[0]),
		"submenu sidebar min-width must not force-expand images narrower than 28px",
	);
});

test("applyShellMenuTheme waits for sidebar preload before marking menu-theme-ready and supports center alignment (#327/#328)", async () => {
	const { assetCache } = await import("../../../ui/ts/core/asset-cache.js");
	const { applyShellMenuTheme } = await import(
		"../../../ui/ts/ui/menu/submenu-theme.js"
	);

	const origPreload = assetCache.preload.bind(assetCache);
	const origGet = assetCache.get.bind(assetCache);
	const origSetProperty = document.documentElement.style.setProperty.bind(
		document.documentElement.style,
	);
	const origGetPropertyValue =
		document.documentElement.style.getPropertyValue?.bind(
			document.documentElement.style,
		);
	const styleMap = new Map<string, string>();
	document.documentElement.style.setProperty = (k: string, v: string) => {
		styleMap.set(k, v);
		origSetProperty(k, v);
	};
	document.documentElement.style.getPropertyValue = (k: string) =>
		styleMap.get(k) ?? origGetPropertyValue?.(k) ?? "";

	const origClassList = document.body.classList;
	const classes = new Set<string>(["menu-theme-ready"]);
	Object.defineProperty(document.body, "classList", {
		value: {
			add: (c: string) => classes.add(c),
			remove: (c: string) => classes.delete(c),
			toggle: (c: string, force?: boolean) => {
				if (force === undefined) {
					if (classes.has(c)) classes.delete(c);
					else classes.add(c);
				} else if (force) classes.add(c);
				else classes.delete(c);
			},
			contains: (c: string) => classes.has(c),
		},
		configurable: true,
	});

	const preloadHolder: { fn: ((img: HTMLImageElement | null) => void) | null } =
		{ fn: null };
	assetCache.get = () => null;
	assetCache.preload = () =>
		new Promise<HTMLImageElement | null>((resolve) => {
			preloadHolder.fn = resolve;
		});

	try {
		const promise = applyShellMenuTheme(
			{
				name: "shell-b",
				path: "C:/ghost/test/shell/b",
				menu_theme: {
					sidebar_bitmap: "menu_sidebar.png",
					sidebar_alignment: "center",
				},
			},
			null,
			0,
		);
		assert.equal(
			document.documentElement.style.getPropertyValue(
				"--menu-sidebar-position",
			),
			"left center",
		);
		assert.equal(
			classes.has("menu-theme-ready"),
			false,
			"menu-theme-ready must wait until preload finishes",
		);
		preloadHolder.fn?.({ naturalWidth: 36 } as HTMLImageElement);
		await promise;
		assert.equal(
			document.documentElement.style.getPropertyValue("--menu-sidebar-width"),
			"36px",
		);
		assert.equal(classes.has("menu-theme-ready"), true);
	} finally {
		assetCache.preload = origPreload;
		assetCache.get = origGet;
		document.documentElement.style.setProperty = origSetProperty;
		if (origGetPropertyValue) {
			document.documentElement.style.getPropertyValue = origGetPropertyValue;
		}
		Object.defineProperty(document.body, "classList", {
			value: origClassList,
			configurable: true,
		});
	}
});

test("createSyncRevisionGuard rejects stale out-of-order sync revisions (#328)", async () => {
	const { createSyncRevisionGuard } = await import(
		"../../../ui/ts/ui/menu/context-menu-sync.js"
	);
	const guard = createSyncRevisionGuard();
	assert.equal(guard.accept(1), true);
	assert.equal(guard.accept(3), true);
	assert.equal(guard.accept(2), false, "older revision must be rejected");
	assert.equal(guard.accept(3), true, "equal follow-up revision is accepted");
	assert.equal(guard.accept(4), true);
	assert.equal(guard.current(), 4);
});
