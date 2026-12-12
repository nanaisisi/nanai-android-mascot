import assert from "node:assert/strict";
import { test } from "vitest";

type MockEventCallback = (event?: Record<string, unknown>) => unknown;
type MockTauriEventCallback = (event: { payload?: unknown }) => unknown;

interface MockQuickButton {
	_cb?: (event?: { stopPropagation: () => void }) => void;
	addEventListener: (
		_type: string,
		cb: (event?: { stopPropagation: () => void }) => void,
	) => void;
	click: () => void;
}

interface MockGhostDragOptions {
	onGhostMouseDown?: (
		x: number,
		y: number,
		e: unknown,
		button?: number,
		inputType?: string,
	) => void;
	onGhostMouseUp?: (
		x: number,
		y: number,
		e: unknown,
		button?: number,
		inputType?: string,
	) => void;
	onGhostWheel?: (x: number, y: number, e: unknown, delta: number) => void;
	onGhostDragStart?: (x: number, y: number, e: unknown) => void;
	onGhostDragEnd?: (x: number, y: number, e: unknown) => void;
	onGhostHover?: (x: number, y: number, e: unknown) => void;
}

interface MockGhostDisplay {
	_onClick?: (x: number, y: number, e: unknown) => void;
	_onStroke?: (x: number, y: number, e: unknown) => void;
	_options?: MockGhostDragOptions;
	addEventListener: (type: string, cb: MockEventCallback) => void;
	getBoundingClientRect: () => {
		left: number;
		top: number;
		right: number;
		bottom: number;
	};
}

globalThis.window = globalThis as unknown as Window & typeof globalThis;
const quickBtns: Record<string, MockQuickButton> = {};
const documentListeners: Record<string, MockEventCallback> = {};
const globalListeners: Record<string, MockEventCallback> = {};
const tauriListeners: Record<string, MockTauriEventCallback> = {};

globalThis.document = {
	addEventListener(type: string, cb: MockEventCallback) {
		documentListeners[type] = cb;
	},
	removeEventListener() {},
	getElementById(id: string) {
		if (!quickBtns[id]) {
			quickBtns[id] = {
				addEventListener(_type, cb) {
					this._cb = cb;
				},
				click() {
					this._cb?.({ stopPropagation() {} });
				},
			};
		}
		return quickBtns[id];
	},
	documentElement: { style: {} },
	querySelector: () => null,
} as unknown as Document;

globalThis.screenX = 0;
globalThis.screenY = 0;
globalThis.addEventListener = ((type: string, cb: MockEventCallback) => {
	globalListeners[type] = cb;
}) as unknown as typeof globalThis.addEventListener;

globalThis.__TAURI_INTERNALS__ = {
	metadata: { currentWindow: { label: "main" } },
	invoke: async (cmd: string) => {
		if (cmd === "on_mouse_click") return;
	},
	transformCallback: (cb: unknown) => cb,
	plugins: {
		event: {
			listen: async (event: string, cb: MockTauriEventCallback) => {
				tauriListeners[event] = cb;
				return () => {};
			},
			emit: async (_event: string, _payload: unknown) => {},
		},
	},
};

const { eventMethods } = await import("../../../ui/ts/core/app/app-events.js");

test("eventMethods covers 100% of event listeners, buttons, external menus, and ghost click/stroke", async () => {
	const listeners: Record<string, MockEventCallback> = {};
	let shioriDoubleRes: { script: string } | null = null;
	const eventsSent: Array<{ ev: string; args: unknown }> = [];

	const ghostDisplay: MockGhostDisplay = {
		addEventListener(type: string, cb: MockEventCallback) {
			listeners[type] = cb;
		},
		getBoundingClientRect: () => ({
			left: 0,
			top: 0,
			right: 100,
			bottom: 50,
		}),
	};

	const mockApp = {
		...eventMethods,
		interactionManager: {
			setupDragging(
				el: MockGhostDisplay,
				onClick: (x: number, y: number, e: unknown) => void,
				onStroke: (x: number, y: number, e: unknown) => void,
				options: MockGhostDragOptions,
			) {
				el._onClick = onClick;
				el._onStroke = onStroke;
				el._options = options;
			},
		},
		elements: {
			ghostDisplay,
			keroDisplay: {
				addEventListener(type: string, cb: MockEventCallback) {
					listeners[`kero_${type}`] = cb;
				},
				getBoundingClientRect: () => ({
					left: 0,
					top: 0,
					right: 100,
					bottom: 50,
				}),
			},
			menuBtn: {
				getBoundingClientRect: () => ({
					left: 0,
					top: 0,
					right: 50,
					bottom: 25,
				}),
				addEventListener(type: string, cb: MockEventCallback) {
					listeners[`menu_${type}`] = cb;
				},
			},
			quickBubble: {
				addEventListener(type: string, cb: MockEventCallback) {
					listeners[`quick_${type}`] = cb;
				},
			},
			balloonDisplay: {
				addEventListener(type: string, cb: MockEventCallback) {
					listeners[`balloon_${type}`] = cb;
				},
			},
		},
		toggleMenu() {},
		toggleQuickActionsPanel() {},
		hideQuickActionsPanel() {},
		handleMenuAction() {},
		sakuraPlayer: { skip() {}, timeCritical: false, isPlaying: false },
		modalManager: { hide() {} },
		hideMenu() {},
		closeApp() {},
		syncMenuGhosts() {},
		ghostController: {
			sendShioriEvent: async (ev: string, args: unknown) => {
				eventsSent.push({ ev, args });
				if (ev === "OnMouseDoubleClick") return shioriDoubleRes;
				return { script: "click_script" };
			},
			currentSurfaces: new Map([[1, "subchar.png"]]),
		},
		surfaceManager: {
			detectCollision() {
				return { name: "Head", canvasX: 10, canvasY: 20 };
			},
		},
		switchToNextGhost() {},
	};

	await mockApp.setupEventListeners();

	// Test setupDragging onClick & onStroke callbacks (lines 16-17 in setup.ts)
	mockApp.elements.ghostDisplay._onClick?.(10, 20, {});
	mockApp.elements.ghostDisplay._onStroke?.(10, 20, {});

	// 1. Test contextmenu on ghost & kero display
	listeners.contextmenu?.({
		preventDefault() {},
		stopPropagation() {},
		screenX: 10,
		screenY: 20,
	});
	listeners.kero_contextmenu?.({
		preventDefault() {},
		stopPropagation() {},
		screenX: 15,
		screenY: 25,
	});

	// 2. Test UI buttons
	listeners.menu_click?.({ stopPropagation() {}, screenX: 30, screenY: 40 });
	listeners.quick_click?.({ stopPropagation() {} });
	listeners.balloon_click?.();

	// Quick action buttons
	quickBtns["qa-talk-btn"]?.click();
	quickBtns["qa-ghost-btn"]?.click();
	quickBtns["qa-balloon-btn"]?.click();
	quickBtns["qa-minimize-btn"]?.click();

	// 3. Test global document event listeners
	documentListeners.click?.();
	documentListeners.contextmenu?.({
		preventDefault() {},
		screenX: 50,
		screenY: 60,
	});

	documentListeners.keydown?.({ key: "Escape" });
	documentListeners.keydown?.({ key: "w", ctrlKey: true, preventDefault() {} });
	documentListeners.keydown?.({ key: "q", metaKey: true, preventDefault() {} });

	// 4. Test external menu listeners (Tauri + postMessage)
	await tauriListeners["menu-action"]?.({});
	await tauriListeners["menu-action"]?.({
		payload: { action: "request-sync", payload: { scope: 1 } },
	});
	await tauriListeners["menu-action"]?.({
		payload: { action: "talk", payload: null },
	});
	await tauriListeners["request-subchar-image"]?.({ payload: { scopeId: 1 } });
	await new Promise((r) => setTimeout(r, 10));

	globalListeners.message?.({ data: null });
	globalListeners.message?.({ data: { type: "other" } });
	globalListeners.message?.({
		data: {
			type: "menu-action",
			action: "request-sync",
			payload: { scope: 1 },
		},
	});
	globalListeners.message?.({
		data: { type: "menu-action", action: "talk", payload: null },
	});

	// 5. Test onGhostClick and onGhostStroke (with script response)
	shioriDoubleRes = { script: "double_click_script" };
	await mockApp.onGhostClick(10, 20, {}, 0);
	await mockApp.onGhostStroke(10, 20, {}, 0);

	// Test onGhostClick fallback to OnMouseClick when double click has no script
	shioriDoubleRes = null;
	await mockApp.onGhostClick(10, 20, {}, 0);

	// Test timeCritical section early return
	mockApp.sakuraPlayer.timeCritical = true;
	mockApp.sakuraPlayer.isPlaying = true;
	await mockApp.onGhostClick(10, 20, {}, 0);
	await mockApp.onGhostStroke(10, 20, {}, 0);

	// 6. Test onGhostMouseDown, onGhostMouseUp, onGhostWheel, onGhostDragStart, onGhostDragEnd, onGhostHover
	mockApp.sakuraPlayer.timeCritical = false;
	mockApp.sakuraPlayer.isPlaying = false;
	await mockApp.onGhostMouseDown(10, 20, {}, 0, "mouse", 0);
	await mockApp.onGhostMouseUp(10, 20, {}, 0, "mouse", 0);
	await mockApp.onGhostWheel(10, 20, {}, 120, 0);
	await mockApp.onGhostDragStart(10, 20, {}, 0);
	await mockApp.onGhostDragEnd(10, 20, {}, 0);
	await mockApp.onGhostHover(10, 20, {}, 0);

	// Test timeCritical early return for new mouse handlers
	mockApp.sakuraPlayer.timeCritical = true;
	mockApp.sakuraPlayer.isPlaying = true;
	await mockApp.onGhostMouseDown(10, 20, {}, 0, "mouse", 0);
	await mockApp.onGhostMouseUp(10, 20, {}, 0, "mouse", 0);
	await mockApp.onGhostWheel(10, 20, {}, 120, 0);
	await mockApp.onGhostDragStart(10, 20, {}, 0);
	await mockApp.onGhostDragEnd(10, 20, {}, 0);
	await mockApp.onGhostHover(10, 20, {}, 0);

	// Verify eventsSent contains the new events
	const eventNames = eventsSent.map((e) => e.ev);
	assert.ok(eventNames.includes("OnMouseDown"));
	assert.ok(eventNames.includes("OnMouseUp"));
	assert.ok(eventNames.includes("OnMouseWheel"));
	assert.ok(eventNames.includes("OnMouseDragStart"));
	assert.ok(eventNames.includes("OnMouseDragEnd"));
	assert.ok(eventNames.includes("OnMouseHover"));

	// Check Reference parameters of OnMouseDown
	const mouseDownEv = eventsSent.find((e) => e.ev === "OnMouseDown");
	assert.ok(mouseDownEv);
	assert.deepEqual(mouseDownEv.args, [10, 20, 0, 0, "Head", 0, "mouse"]);

	// Check Reference parameters of OnMouseWheel
	const wheelEv = eventsSent.find((e) => e.ev === "OnMouseWheel");
	assert.ok(wheelEv);
	assert.deepEqual(wheelEv.args, [10, 20, 120, 0, "Head", 0, "mouse"]);

	// 7. Test interactionManager setup options invocation
	const ghostOpts = mockApp.elements.ghostDisplay._options;
	assert.ok(ghostOpts);
	ghostOpts.onGhostMouseDown?.(10, 20, {}, 0, "mouse");
	ghostOpts.onGhostMouseUp?.(10, 20, {}, 0, "mouse");
	ghostOpts.onGhostWheel?.(10, 20, {}, 120);
	ghostOpts.onGhostDragStart?.(10, 20, {});
	ghostOpts.onGhostDragEnd?.(10, 20, {});
	ghostOpts.onGhostHover?.(10, 20, {});

	// 8. Test getCollisionInfo & detectPart
	const col = mockApp.getCollisionInfo(10, 20, {}, 0);
	assert.equal(col.name, "Head");
	const part = mockApp.detectPart(10, 20, {});
	assert.equal(part, "Head");

	delete globalThis.__TAURI_INTERNALS__;
	assert.ok(true);
});

test("eventMethods covers edge branches in setupGhostInteractions (null element) and request-subchar-image listener", async () => {
	const mockApp = {
		...eventMethods,
		interactionManager: { setupDragging() {} },
		elements: {},
		ghostController: {
			currentSurfaces: new Map([[1, "cached.png"]]),
		},
		syncMenuGhosts() {},
		handleMenuAction() {},
		hideMenu() {},
	};
	mockApp.setupGhostInteractions();
	await mockApp.setupExternalMenuListeners();

	await tauriListeners["request-subchar-image"]?.({
		payload: { scopeId: "invalid" },
	});
	await tauriListeners["request-subchar-image"]?.({
		payload: { scopeId: 999 },
	});
	await tauriListeners["request-subchar-image"]?.({ payload: { scopeId: 1 } });
	await new Promise((r) => setTimeout(r, 10));
	assert.ok(true);
});

test("balloon-ready listener re-emits current balloon HTML for requested scope", async () => {
	const gAny = globalThis as unknown as {
		__NANAI_OVERLAY_IPC__?: {
			invoke?: () => void;
			emitEvent?: (eventName: string, payloadJson: string) => void;
		};
		__NANAI_OVERLAY_EVENT_DISPATCH__?: (
			eventName: string,
			payloadJson: string,
		) => void;
	};
	const origOverlayIpc = gAny.__NANAI_OVERLAY_IPC__;
	const emitted: Array<{ event: string; payload: unknown }> = [];
	gAny.__NANAI_OVERLAY_IPC__ = {
		invoke: () => {},
		emitEvent: (eventName: string, payloadJson: string) => {
			emitted.push({
				event: eventName,
				payload: JSON.parse(payloadJson),
			});
		},
	};
	try {
		const mockApp = {
			...eventMethods,
			currentBalloonTheme: "nam",
			interactionManager: { setupDragging() {} },
			elements: {
				balloonText: { innerHTML: "<span>Hello</span>", textContent: "Hello" },
				keroBalloonText: {
					innerHTML: "<span>Kero</span>",
					textContent: "Kero",
				},
			},
			ghostController: { currentSurfaces: new Map() },
			syncMenuGhosts() {},
			handleMenuAction() {},
			hideMenu() {},
		};
		await mockApp.setupExternalMenuListeners();
		gAny.__NANAI_OVERLAY_EVENT_DISPATCH__?.(
			"balloon-ready",
			JSON.stringify({ scopeId: 0 }),
		);
		gAny.__NANAI_OVERLAY_EVENT_DISPATCH__?.(
			"balloon-ready",
			JSON.stringify({ scopeId: 1 }),
		);
		await new Promise((r) => setTimeout(r, 10));
		assert.deepEqual(emitted, [
			{
				event: "update-balloon-content-0",
				payload: { html: "<span>Hello</span>", marker: "", theme: "nam" },
			},
			{
				event: "update-balloon-content-1",
				payload: { html: "<span>Kero</span>", marker: "", theme: "nam" },
			},
		]);
	} finally {
		if (origOverlayIpc === undefined) {
			delete gAny.__NANAI_OVERLAY_IPC__;
		} else {
			gAny.__NANAI_OVERLAY_IPC__ = origOverlayIpc;
		}
	}
});

test("toggleHtmlMenu tracks scope 1 across switch and request-sync, and InteractionManager passes scopeId", async () => {
	const { menuMethods } = await import("../../../ui/ts/ui/app-menu.js");
	const { InteractionManager } = await import(
		"../../../ui/ts/surface/interaction.js"
	);

	const syncedScopes: number[] = [];
	const menuContainer = { style: { display: "none" } };
	const fakeApp = {
		elements: { menuContainer },
		_activeHtmlMenuScope: undefined as number | undefined,
		syncMenuGhosts: async (scope = 0) => {
			syncedScopes.push(scope);
		},
		handleMenuAction: () => {},
		hideMenu: menuMethods.hideMenu,
		toggleHtmlMenu: menuMethods.toggleHtmlMenu,
	};

	// Open scope 0, then switch to scope 1 without closing, then close on second scope 1 toggle
	fakeApp.toggleHtmlMenu(0);
	assert.equal(menuContainer.style.display, "block");
	assert.equal(fakeApp._activeHtmlMenuScope, 0);

	fakeApp.toggleHtmlMenu(1);
	assert.equal(menuContainer.style.display, "block");
	assert.equal(fakeApp._activeHtmlMenuScope, 1);
	assert.deepEqual(syncedScopes, [0, 1]);

	// request-sync from embedded iframe without scope keeps _activeHtmlMenuScope (1)
	const activeHtmlScope = fakeApp._activeHtmlMenuScope;
	const resolvedScope =
		typeof activeHtmlScope === "number" ? activeHtmlScope : 0;
	assert.equal(resolvedScope, 1);

	fakeApp.toggleHtmlMenu(1);
	assert.equal(menuContainer.style.display, "none");
	assert.equal(fakeApp._activeHtmlMenuScope, undefined);

	// InteractionManager passes scopeId=1 to toggleMenu on long press
	let toggledScope: number | undefined;
	const origSetTimeout = globalThis.setTimeout;
	const origClearTimeout = globalThis.clearTimeout;
	const origGetElById = globalThis.document.getElementById;
	let scheduledCb: (() => void) | null = null;
	globalThis.document.getElementById = (() =>
		null) as unknown as typeof globalThis.document.getElementById;
	globalThis.setTimeout = ((cb: () => void) => {
		scheduledCb = cb;
		return 1 as unknown as ReturnType<typeof setTimeout>;
	}) as typeof setTimeout;
	globalThis.clearTimeout = (() => {}) as typeof clearTimeout;

	try {
		const listeners: Record<string, (e: unknown) => void> = {};
		const target = {
			addEventListener: (ev: string, fn: (e: unknown) => void) => {
				listeners[ev] = fn;
			},
			removeEventListener: () => {},
			querySelector: () => null,
			getBoundingClientRect: () => ({
				left: 0,
				top: 0,
				width: 100,
				height: 100,
			}),
		} as unknown as HTMLElement;

		const manager = new InteractionManager({
			toggleMenu: (_x?: number | null, _y?: number | null, scope?: number) => {
				toggledScope = scope;
			},
		});
		manager.setupDragging(target, undefined, undefined, { scopeId: 1 });
		listeners.touchstart?.({
			type: "touchstart",
			cancelable: true,
			preventDefault() {},
			touches: [{ clientX: 50, clientY: 50 }],
		});
		(scheduledCb as (() => void) | null)?.();
		assert.equal(toggledScope, 1);
	} finally {
		globalThis.document.getElementById = origGetElById;
		globalThis.setTimeout = origSetTimeout;
		globalThis.clearTimeout = origClearTimeout;
	}
});

test("setupGhostInteractions(targetEl, 2) binds scope 2 without re-binding scope 0 or 1", async () => {
	const { setupMethods } = await import("../../../ui/ts/core/events/setup.js");
	const setupCalls: Array<{ el: unknown; scopeId: number | undefined }> = [];
	const makeEl = () => ({
		addEventListener() {},
	});
	const ghostDisplay = makeEl();
	const keroDisplay = makeEl();
	const charDisplay2 = makeEl();

	const fakeApp = {
		elements: { ghostDisplay, keroDisplay },
		interactionManager: {
			setupDragging(
				el: unknown,
				_onClick: unknown,
				_onStroke: unknown,
				opts?: { scopeId?: number },
			) {
				setupCalls.push({ el, scopeId: opts?.scopeId });
			},
		},
		onGhostClick() {},
		onGhostStroke() {},
		onGhostMouseDown() {},
		onGhostMouseUp() {},
		onGhostWheel() {},
		onGhostDragStart() {},
		onGhostDragEnd() {},
		onGhostHover() {},
		toggleMenu() {},
		setupGhostInteractions: setupMethods.setupGhostInteractions,
	};

	fakeApp.setupGhostInteractions();
	fakeApp.setupGhostInteractions(charDisplay2 as unknown as HTMLElement, 2);
	fakeApp.setupGhostInteractions(charDisplay2 as unknown as HTMLElement, 2);

	assert.equal(setupCalls.length, 3);
	assert.deepEqual(
		setupCalls.map((c) => c.scopeId),
		[0, 1, 2],
	);
	assert.equal(setupCalls[2].el, charDisplay2);
});
