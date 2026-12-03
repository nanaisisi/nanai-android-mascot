import assert from "node:assert/strict";
import { test } from "vitest";
import { eventMethods } from "../../../ui/ts/core/app/app-events.js";
import { updateMethods } from "../../../ui/ts/core/app/app-update.js";
import { actionMethods } from "../../../ui/ts/core/app-actions.js";
import { settingsMethods } from "../../../ui/ts/core/app-settings.js";
import { AppConfig, loadAppConfig } from "../../../ui/ts/core/config.js";
import {
	emit,
	invoke,
	isTauriAvailable,
	listen,
} from "../../../ui/ts/core/tauri-helper.js";

test("AppConfig test", async () => {
	assert.ok(AppConfig.paths.defaultGhostDir);
	globalThis.__TAURI_INTERNALS__ = {
		invoke: async (cmd: string) => {
			if (cmd === "get_app_config") {
				return { paths: { defaultGhostDir: "test_dir" } };
			}
			return null;
		},
	};
	await loadAppConfig();
	assert.equal(AppConfig.paths.defaultGhostDir, "test_dir");
});

test("AppConfig loadAppConfig with shiori and state", async () => {
	globalThis.__TAURI_INTERNALS__ = {
		invoke: async (cmd: string) => {
			if (cmd === "get_app_config") {
				return {
					shiori: { path: "shiori.dll" },
					state: { booted: true },
				};
			}
			return null;
		},
	};
	await loadAppConfig();
	assert.equal(AppConfig.shiori?.path, "shiori.dll");
	assert.equal(AppConfig.state?.booted, true);
});

test("tauri-helper test", async () => {
	globalThis.window = globalThis as unknown as Window & typeof globalThis;
	assert.equal(typeof isTauriAvailable(), "boolean");
	globalThis.__TAURI_INTERNALS__ = {
		invoke: async (cmd: string) => `ok_${cmd}`,
		transformCallback: (cb: unknown) => cb,
	};
	assert.equal(isTauriAvailable(), true);

	const invRes = await invoke("test_cmd", { a: 1 });
	assert.equal(invRes, "ok_test_cmd");

	let emited: { cmd: string; args: unknown } | null = null;
	const tauriInternals = globalThis.__TAURI_INTERNALS__ as {
		invoke: (cmd: string, args: unknown) => Promise<unknown>;
	};
	tauriInternals.invoke = async (cmd: string, args: unknown) => {
		emited = { cmd, args };
	};
	await emit("test-event", { payload: 123 });
	const emittedVal = emited as { cmd: string; args: unknown } | null;
	assert.equal(emittedVal?.cmd, "plugin:event|emit");

	await listen("test-event", () => {});
});

test("AppEvents, AppSettings, AppUpdate, actionMethods test", async () => {
	const mockEl = {
		addEventListener() {},
		style: {},
		classList: { toggle() {} },
	};
	globalThis.document = {
		body: { classList: { toggle: () => false } },
		addEventListener() {},
		getElementById() {
			return mockEl;
		},
	} as unknown as Document;
	globalThis.localStorage = {
		getItem() {
			return null;
		},
		setItem() {},
	} as unknown as Storage;
	globalThis.addEventListener = () => {};

	const mockApp = {
		...eventMethods,
		...settingsMethods,
		...updateMethods,
		...actionMethods,
		ghostController: {
			currentGhost: { name: "g", path: "/path" },
			selectGhost: async () => {},
			sendShioriEvent: async () => ({}),
			scanGhosts: async () => {},
		},
		modalManager: {
			show() {},
		},
		interactionManager: {
			setupDragging() {},
		},
		elements: {
			ghostDisplay: mockEl,
			balloonDisplay: mockEl,
			balloonText: { textContent: "" },
		},
		showBalloon(_text?: string, _scopeId?: number) {},
		hideBalloon() {},
		currentBalloonTheme: "default",
		settings: { darkMode: true, shellScale: 100, balloonScale: 100 },
		setBalloonTheme() {},
	};

	mockApp.setupEventListeners();
	mockApp.onGhostClick(0, 0, { left: 0, top: 0, width: 100, height: 100 }, 0);
	mockApp.onGhostStroke(0, 0, { left: 0, top: 0, width: 100, height: 100 }, 0);

	mockApp.loadSettings();
	mockApp.applySettings();
	mockApp.showBalloon("test");
	mockApp.hideBalloon();

	mockApp.handleMenuAction("ghost-info");

	await mockApp.sendUpdateResultSummary("g", true, 0, null);
});

import {
	convertFileSrc,
	getCurrentWindowPosition,
	moveCurrentWindowBy,
	startDraggingWindow,
} from "../../../ui/ts/core/tauri-helper.js";

test("tauri-helper advanced coverage test", async () => {
	delete globalThis.__TAURI__;
	delete globalThis.__TAURI_INTERNALS__;

	assert.equal(convertFileSrc(""), "");
	assert.equal(
		convertFileSrc("http://example.com/img.png"),
		"http://example.com/img.png",
	);
	assert.equal(
		convertFileSrc("https://example.com/img.png"),
		"https://example.com/img.png",
	);
	assert.equal(
		convertFileSrc("asset://localhost/img.png"),
		"asset://localhost/img.png",
	);
	assert.equal(convertFileSrc("./img.png"), "./img.png");
	assert.equal(convertFileSrc("/img.png"), "/img.png");
	assert.equal(
		convertFileSrc("C:\\path\\to\\img.png"),
		"asset://localhost/C:/path/to/img.png",
	);

	await startDraggingWindow();
	await moveCurrentWindowBy(10, 10, { x: 0, y: 0 });
	await getCurrentWindowPosition();
});
