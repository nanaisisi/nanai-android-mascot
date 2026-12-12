import assert from "node:assert/strict";
import { afterEach, describe, test } from "vitest";

interface ListenerMap {
	[type: string]: Array<(event?: unknown) => void>;
}

class MockEl {
	id = "";
	tagName = "DIV";
	className = "";
	style: Record<string, string> = {};
	innerHTML = "";
	textContent = "";
	children: MockEl[] = [];
	parent: MockEl | null = null;
	listeners: ListenerMap = {};
	private classes = new Set<string>();

	constructor(tagName = "DIV", id = "", className = "") {
		this.tagName = tagName.toUpperCase();
		this.id = id;
		this.className = className;
		for (const c of className.split(/\s+/).filter(Boolean)) {
			this.classes.add(c);
		}
	}

	classList = {
		add: (...tokens: string[]) => {
			for (const t of tokens) this.classes.add(t);
		},
		remove: (...tokens: string[]) => {
			for (const t of tokens) this.classes.delete(t);
		},
		contains: (token: string) => this.classes.has(token),
	};

	appendChild(child: MockEl) {
		child.parent = this;
		this.children.push(child);
		return child;
	}

	addEventListener(type: string, cb: (event?: unknown) => void) {
		this.listeners[type] = this.listeners[type] || [];
		this.listeners[type].push(cb);
	}

	dispatch(type: string, event: Record<string, unknown> = {}) {
		for (const cb of this.listeners[type] || []) {
			cb(event);
		}
	}

	closest(selector: string): MockEl | null {
		const parts = selector.split(",").map((s) => s.trim());
		let cur: MockEl | null = this;
		while (cur) {
			for (const part of parts) {
				if (part.startsWith(".")) {
					if (cur.classes.has(part.slice(1))) return cur;
				} else if (part.startsWith("#")) {
					if (cur.id === part.slice(1)) return cur;
				} else if (cur.tagName === part.toUpperCase()) {
					return cur;
				}
			}
			cur = cur.parent;
		}
		return null;
	}

	querySelector(selector: string): MockEl | null {
		if (selector.startsWith("#")) {
			return findById(this, selector.slice(1));
		}
		if (selector.startsWith(".")) {
			const cls = selector.slice(1);
			const walk = (node: MockEl): MockEl | null => {
				if (node.classes.has(cls)) return node;
				for (const c of node.children) {
					const found = walk(c);
					if (found) return found;
				}
				return null;
			};
			return walk(this);
		}
		return null;
	}

	querySelectorAll() {
		return [] as unknown as NodeListOf<Element>;
	}
}

function findById(root: MockEl, id: string): MockEl | null {
	if (root.id === id) return root;
	for (const c of root.children) {
		const found = findById(c, id);
		if (found) return found;
	}
	return null;
}

describe("Utility window movability & version display", () => {
	const globalListeners: ListenerMap = {};
	const prevDoc = globalThis.document;
	const prevWin = globalThis.window;
	const prevAdd = globalThis.addEventListener;
	const prevRaf = globalThis.requestAnimationFrame;
	const prevCancelRaf = globalThis.cancelAnimationFrame;

	afterEach(() => {
		delete globalThis.__TAURI__;
		delete globalThis.__TAURI_INTERNALS__;
		globalThis.document = prevDoc;
		globalThis.window = prevWin;
		globalThis.addEventListener = prevAdd;
		globalThis.requestAnimationFrame = prevRaf;
		globalThis.cancelAnimationFrame = prevCancelRaf;
		for (const k of Object.keys(globalListeners)) {
			delete globalListeners[k];
		}
	});

	function setupDom() {
		const body = new MockEl("body");
		const overlay = new MockEl("div", "modal-overlay", "modal-overlay");
		const modalBox = new MockEl("div", "", "modal");
		const closeBtn = new MockEl("button", "modal-close", "close-btn");
		const content = new MockEl("div", "modal-content");
		const helpAppVer = new MockEl("span", "help-app-version");
		const helpTauriVer = new MockEl("span", "help-tauri-version");
		const appVer = new MockEl("span", "app-version");
		const tauriVer = new MockEl("span", "tauri-version");
		const osInfo = new MockEl("span", "os-info");
		const settingsVer = new MockEl("span", "settings-app-version");

		content.appendChild(helpAppVer);
		content.appendChild(helpTauriVer);
		content.appendChild(appVer);
		content.appendChild(tauriVer);
		content.appendChild(osInfo);
		content.appendChild(settingsVer);
		modalBox.appendChild(closeBtn);
		modalBox.appendChild(content);
		overlay.appendChild(modalBox);
		body.appendChild(overlay);

		globalThis.window = globalThis as unknown as Window & typeof globalThis;
		globalThis.addEventListener = ((
			type: string,
			cb: (event?: unknown) => void,
		) => {
			globalListeners[type] = globalListeners[type] || [];
			globalListeners[type].push(cb);
		}) as typeof globalThis.addEventListener;
		globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
			cb(0);
			return 1;
		}) as typeof requestAnimationFrame;
		globalThis.cancelAnimationFrame = (() => {}) as typeof cancelAnimationFrame;
		globalThis.document = {
			body: body as unknown as HTMLElement,
			getElementById: (id: string) =>
				findById(body, id) as unknown as HTMLElement | null,
			querySelectorAll: () => [] as unknown as NodeListOf<Element>,
			createElement: (tag: string) => new MockEl(tag) as unknown as HTMLElement,
		} as unknown as Document;

		return {
			body,
			overlay,
			modalBox,
			content,
			helpAppVer,
			helpTauriVer,
			appVer,
			tauriVer,
			osInfo,
			settingsVer,
		};
	}

	test("ModalManager drags .ssp-settings-header and .calendar-titlebar in browser/single-page mode and populates help version", async () => {
		const dom = setupDom();
		const { ModalManager } = await import("../../../ui/ts/ui/modal/modal.js");
		const manager = new ModalManager({
			settings: {},
			ghostController: {},
			scanBalloons: async () => [],
		} as never);

		const sspHeader = new MockEl("div", "", "ssp-settings-header");
		const calTitlebar = new MockEl(
			"div",
			"calendar-drag-handle",
			"calendar-titlebar",
		);
		const closeInside = new MockEl("button", "close-surface-test-btn");
		calTitlebar.appendChild(closeInside);
		dom.content.appendChild(sspHeader);
		dom.content.appendChild(calTitlebar);

		// Button inside header must NOT start drag
		dom.modalBox.dispatch("mousedown", { button: 0, target: closeInside });
		for (const cb of globalListeners.mousemove || []) {
			cb({ clientX: 50, clientY: 30 });
		}
		assert.equal(dom.modalBox.style.transform || "", "");

		// Dragging .ssp-settings-header translates modal
		dom.modalBox.dispatch("mousedown", {
			button: 0,
			target: sspHeader,
			clientX: 10,
			clientY: 20,
		});
		for (const cb of globalListeners.mousemove || []) {
			cb({ clientX: 45, clientY: 60 });
		}
		assert.equal(dom.modalBox.style.transform, "translate3d(35px, 40px, 0)");
		for (const cb of globalListeners.mouseup || []) cb({});

		// Dragging .calendar-titlebar translates modal from previous offset
		dom.modalBox.dispatch("mousedown", {
			button: 0,
			target: calTitlebar,
			clientX: 100,
			clientY: 100,
		});
		for (const cb of globalListeners.mousemove || []) {
			cb({ clientX: 110, clientY: 120 });
		}
		assert.equal(dom.modalBox.style.transform, "translate3d(45px, 60px, 0)");
		for (const cb of globalListeners.mouseup || []) cb({});

		// Help modal populates version
		manager.show("help-modal-content");
		await new Promise((r) => setTimeout(r, 10));
		assert.equal(dom.helpAppVer.textContent, "v0.2.2");
		assert.equal(dom.helpTauriVer.textContent, "WebView / Browser");
	});

	test("ModalManager uses OS window startDragging and adds desktop class when Tauri desktop is active", async () => {
		const dom = setupDom();
		let startDraggingCalls = 0;
		globalThis.__TAURI_INTERNALS__ = {
			metadata: {
				currentWindow: { label: "main" },
				currentWebview: { label: "main" },
			},
			invoke: async (cmd: string) => {
				if (cmd === "plugin:window|start_dragging") {
					startDraggingCalls += 1;
				}
			},
			transformCallback: (cb: unknown) => cb,
		} as never;

		const { ModalManager } = await import("../../../ui/ts/ui/modal/modal.js");
		new ModalManager({
			settings: {},
			ghostController: {},
			scanBalloons: async () => [],
		} as never);

		assert.equal(dom.body.classList.contains("is-desktop-modal-window"), true);

		const header = new MockEl("div", "", "ssp-settings-header");
		dom.content.appendChild(header);
		dom.modalBox.dispatch("mousedown", {
			button: 0,
			target: header,
			clientX: 10,
			clientY: 10,
		});
		await new Promise((r) => setTimeout(r, 10));
		assert.equal(startDraggingCalls, 1);
		assert.equal(dom.modalBox.style.transform || "", "");
	});

	test("ModalSettingsHandlers populates version in debug and settings modals", async () => {
		const dom = setupDom();
		const { ModalSettingsHandlers } = await import(
			"../../../ui/ts/ui/modal/modal-settings-handlers.js"
		);
		const handlers = new ModalSettingsHandlers({
			app: { settings: {} },
			hide: () => {},
		} as never);

		handlers.setupDebugListeners();
		handlers.setupSettingsListeners();
		await new Promise((r) => setTimeout(r, 10));

		assert.equal(dom.appVer.textContent, "v0.2.2");
		assert.equal(dom.tauriVer.textContent, "WebView / Browser");
		assert.ok(dom.osInfo.textContent.length > 0);
		assert.equal(dom.settingsVer.textContent, "v0.2.2");
	});
});
