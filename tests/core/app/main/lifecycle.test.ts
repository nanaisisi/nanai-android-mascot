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
