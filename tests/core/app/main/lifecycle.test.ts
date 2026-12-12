import assert from "node:assert/strict";
import { test } from "vitest";
import { getProfileState } from "../../../../ui/ts/core/app-settings.js";
import {
	createTauriInternals,
	NanaiAndroidMascotApp,
	setupMainDomGlobals,
} from "./helpers.js";

test("NanaiAndroidMascotApp initialization and mixin delegation", async () => {
	setupMainDomGlobals();
	delete (globalThis as Record<string, unknown>).__TAURI__;
	delete (globalThis as Record<string, unknown>).__TAURI_INTERNALS__;
	const app = new NanaiAndroidMascotApp();
	assert.equal(app.ghostId, "main");
	assert.equal(app.initialGhostName, "mock_nanai");

	(app.ghostController as Record<string, unknown>).sendShioriEvent =
		async () => ({});
	(
		app as unknown as {
			onGhostClick: (
				x: number,
				y: number,
				rect: Record<string, number>,
				scope: number,
			) => void;
		}
	).onGhostClick(10, 10, { left: 0, top: 0, width: 100, height: 100 }, 0);
	// Direct call to original class method onGhostClick before/aside from Object.assign override
	const origEventOnGhostClick = Object.getOwnPropertyDescriptor(
		NanaiAndroidMascotApp.prototype,
		"onGhostClick",
	);
	assert.ok(origEventOnGhostClick);

	app.scanBalloons = async () => [];
	app.ghostController.autoLoadGhost = async () => {};
	app.ghostController.stopSecondChangeTimer = () => {};

	app.settings.autoLoadGhost = false;
	await app.init();
	assert.equal(app.isInitialized, true);

	app.settings.autoLoadGhost = true;
	await app.init();

	(globalThis as Record<string, unknown>).__TAURI_INTERNALS__ =
		createTauriInternals(async () => 1);
	app.initUIEnvironment();
	const origGetEl = globalThis.document.getElementById;
	globalThis.document.getElementById = () => null;
	app.initUIEnvironment();
	globalThis.document.getElementById = origGetEl;
	delete (globalThis as Record<string, unknown>).__TAURI_INTERNALS__;

	// Test fallback URL params (no ghost_id / ghost_name in search)
	const origSearch = globalThis.location.search;
	(globalThis.location as { search: string }).search = "";
	const origInit = NanaiAndroidMascotApp.prototype.init;
	NanaiAndroidMascotApp.prototype.init = async () => {};
	const appFallback = new NanaiAndroidMascotApp();
	assert.equal(appFallback.ghostId, "main");
	assert.equal(appFallback.initialGhostName, null);
	NanaiAndroidMascotApp.prototype.init = origInit;
	(globalThis.location as { search: string }).search = origSearch;

	(
		globalThis as {
			_globalListeners?: { DOMContentLoaded?: () => void };
		}
	)._globalListeners?.DOMContentLoaded?.();

	assert.ok(true);
});

test("NanaiAndroidMascotApp.init awaits backend profile sync before autoLoadGhost", async () => {
	setupMainDomGlobals();
	(globalThis as Record<string, unknown>).__TAURI_INTERNALS__ =
		createTauriInternals(async (cmd: string) => {
			if (cmd === "get_active_config_profile") {
				await new Promise((r) => setTimeout(r, 25));
				return {
					slot_name: "default",
					settings: {
						autoLoadGhost: true,
						uiLanguage: "en",
					},
					state: {
						ghost_first_boot_mock_nanai: "done",
					},
					os_specific: {},
				};
			}
			return null;
		});

	const origReadyState = globalThis.document.readyState;
	Object.defineProperty(globalThis.document, "readyState", {
		value: "loading",
		configurable: true,
	});
	try {
		const app = new NanaiAndroidMascotApp();
		let firstBootStateAtAutoLoad: string | null = null;
		let uiLanguageAtAutoLoad: unknown;

		app.scanBalloons = async () => [];
		app.scanPlugins = async () => {};
		app.ghostController.stopSecondChangeTimer = () => {};
		app.ghostController.autoLoadGhost = async () => {
			firstBootStateAtAutoLoad = getProfileState("ghost_first_boot_mock_nanai");
			uiLanguageAtAutoLoad = app.settings.uiLanguage;
		};

		await app.init();

		assert.equal(firstBootStateAtAutoLoad, "done");
		assert.equal(uiLanguageAtAutoLoad, "en");
	} finally {
		Object.defineProperty(globalThis.document, "readyState", {
			value: origReadyState,
			configurable: true,
		});
		delete (globalThis as Record<string, unknown>).__TAURI_INTERNALS__;
	}
});

test("NanaiAndroidMascotApp.closeApp waits for OnClose playback finish and supports repeated force exit (#317)", async () => {
	setupMainDomGlobals();
	const invoked: string[] = [];
	(globalThis as Record<string, unknown>).__TAURI_INTERNALS__ =
		createTauriInternals(async (cmd: string) => {
			invoked.push(cmd);
			return null;
		});

	try {
		// 1. Normal finish wait: waits until sakuraPlayer.isPlaying becomes false
		const app = new NanaiAndroidMascotApp();
		let onCloseReason: unknown = null;
		app.hideMenu = () => {};
		app.modalManager = { hide: () => {} } as unknown as typeof app.modalManager;
		app.ghostController = {
			stopSecondChangeTimer: () => {},
			sendShioriEvent: async (_ev: string, refs?: unknown[]) => {
				if (_ev === "OnClose") {
					onCloseReason = refs?.[0];
				}
				app.sakuraPlayer.isPlaying = true;
				setTimeout(() => {
					app.sakuraPlayer.isPlaying = false;
				}, 80);
			},
		} as unknown as typeof app.ghostController;
		app.sakuraPlayer = {
			isPlaying: false,
		} as unknown as typeof app.sakuraPlayer;

		await app.closeApp("menu");
		assert.equal(onCloseReason, "menu");
		assert.ok(invoked.includes("close_ghost"));

		// 2. Repeated closeApp during wait triggers immediate force exit
		invoked.length = 0;
		const app2 = new NanaiAndroidMascotApp();
		app2.hideMenu = () => {};
		app2.modalManager = {
			hide: () => {},
		} as unknown as typeof app2.modalManager;
		app2.ghostController = {
			stopSecondChangeTimer: () => {},
			sendShioriEvent: async () => {
				app2.sakuraPlayer.isPlaying = true;
			},
		} as unknown as typeof app2.ghostController;
		app2.sakuraPlayer = {
			isPlaying: false,
		} as unknown as typeof app2.sakuraPlayer;

		const pendingClose = app2.closeApp("user");
		await new Promise((r) => setTimeout(r, 20));
		assert.equal(invoked.includes("close_ghost"), false);
		await app2.closeApp("user");
		await pendingClose;
		assert.ok(invoked.includes("close_ghost"));

		// 3. Plays SakuraScript returned by OnClose and waits until playback completes
		invoked.length = 0;
		const app3 = new NanaiAndroidMascotApp();
		const playedScripts: string[] = [];
		let playbackDoneBeforeExit = false;
		app3.hideMenu = () => {};
		app3.modalManager = {
			hide: () => {},
		} as unknown as typeof app3.modalManager;
		app3.sakuraPlayer = {
			isPlaying: false,
			stop: () => {
				app3.sakuraPlayer.isPlaying = false;
			},
		} as unknown as typeof app3.sakuraPlayer;
		app3.playSakuraScript = async (script: string) => {
			playedScripts.push(script);
			app3.sakuraPlayer.isPlaying = true;
			setTimeout(() => {
				playbackDoneBeforeExit = true;
				app3.sakuraPlayer.isPlaying = false;
			}, 60);
		};
		app3.ghostController = {
			stopSecondChangeTimer: () => {},
			sendShioriEvent: async (ev: string) => {
				if (ev === "OnClose") {
					return { status: 200, value: "\\0\\s[0]またね！\\w9\\-" };
				}
				return { status: 204, value: "" };
			},
		} as unknown as typeof app3.ghostController;

		await app3.closeApp("user");
		assert.deepEqual(playedScripts, ["\\0\\s[0]またね！\\w9\\-"]);
		assert.equal(playbackDoneBeforeExit, true);
		assert.ok(invoked.includes("close_ghost"));

		// 4. closeAll tries OnCloseAll first and falls back to OnClose on 204/empty
		invoked.length = 0;
		const app4 = new NanaiAndroidMascotApp();
		const sentEvents: Array<{ ev: string; reason: unknown }> = [];
		const playedFallbackScripts: string[] = [];
		app4.hideMenu = () => {};
		app4.modalManager = {
			hide: () => {},
		} as unknown as typeof app4.modalManager;
		app4.sakuraPlayer = {
			isPlaying: false,
		} as unknown as typeof app4.sakuraPlayer;
		app4.playSakuraScript = async (script: string) => {
			playedFallbackScripts.push(script);
		};
		app4.ghostController = {
			stopSecondChangeTimer: () => {},
			sendShioriEvent: async (ev: string, refs?: unknown[]) => {
				sentEvents.push({ ev, reason: refs?.[0] });
				if (ev === "OnCloseAll") {
					return { status: 204, value: "" };
				}
				return { status: 200, value: "\\0バイバイ\\-" };
			},
		} as unknown as typeof app4.ghostController;

		await app4.closeApp("menu", 10000, { closeAll: true });
		assert.deepEqual(sentEvents, [
			{ ev: "OnCloseAll", reason: "menu" },
			{ ev: "OnClose", reason: "menu" },
		]);
		assert.deepEqual(playedFallbackScripts, ["\\0バイバイ\\-"]);
		assert.ok(invoked.includes("close_ghost"));
	} finally {
		delete (globalThis as Record<string, unknown>).__TAURI_INTERNALS__;
	}
});
