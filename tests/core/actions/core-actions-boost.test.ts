import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { BalloonThemeManager } from "../../../ui/ts/core/actions/balloon-theme.js";
import { ghostActions } from "../../../ui/ts/core/actions/ghost-actions.js";

describe("Ghost Actions and Balloon Theme Coverage Boost", () => {
	it("ghostActions covers uninstallCurrentGhost, installGhostFromMenu, and scale commands", async () => {
		let _shownBalloon = null;
		let selectedGhost = null;
		let _scannedGhosts = false;
		let scannedBalloons = false;

		const app = {
			...ghostActions,
			elements: {
				ghostDisplay: { style: {} },
			},
			showBalloon: (msg: string) => {
				_shownBalloon = msg;
			},
			hideBalloon: () => {},
			hideMenu: () => {},
			modalManager: {
				showNotification: () => {},
			},
			ghostController: {
				currentGhost: { name: "CurrentGhost" },
				ghosts: [{ name: "NextGhost" }],
				selectGhost: async (name: string) => {
					selectedGhost = name;
				},
				scanGhosts: async () => {
					_scannedGhosts = true;
				},
				sendShioriEvent: () => {},
			},
			scanBalloons: async () => {
				scannedBalloons = true;
			},
			availableBalloons: [{ name: "ImportedBalloon", dir_name: "imp_balloon" }],
			setBalloonTheme: async () => {},
			surfaceManager: {
				categories: [
					{
						category: "costume",
						parts: [{ part: "dress1" }, { part: "dress2" }],
					},
				],
				bindDressup: async () => {},
			},
		};

		// uninstallCurrentGhost success with next ghost
		globalThis.window = globalThis as unknown as Window & typeof globalThis;
		globalThis.document = {
			documentElement: {
				style: {
					removeProperty: () => {},
					setProperty: () => {},
				},
				setAttribute: () => {},
			},
			querySelector: () => ({ style: {} }),
		} as unknown as Document;
		globalThis.__TAURI_INTERNALS__ = {
			invoke: async (cmd: string, _args: unknown) => {
				if (cmd === "plugin:dialog|message") return "Ok";
				if (cmd === "uninstall_ghost") return true;
				if (cmd === "pick_and_install_ghost_archive")
					return { name: "ImportedBalloon" };
				if (cmd === "set_character_scale") return;
				if (cmd === "minimize_app") return;
				return null;
			},
		};

		await app.uninstallCurrentGhost();
		assert.equal(selectedGhost, "NextGhost");

		// installGhostFromMenu success
		await app.installGhostFromMenu.call(
			app as unknown as import("../../../ui/main.js").NanaiAndroidMascotApp,
		);
		assert.equal(scannedBalloons, true);

		// applyShellScaleAction and minimize
		await app.applyShellScaleAction("1.5");
		await app.minimizeApp();
	});

	it("BalloonThemeManager covers scanBalloons and manifest apply", async () => {
		let appliedProps: unknown = null;
		const app = {
			applyBalloonDescript: (props: unknown) => {
				appliedProps = props;
			},
			hideBalloon: () => {},
		};

		const docMock = {
			documentElement: {
				style: {
					removeProperty: () => {},
					setProperty: () => {},
				},
				setAttribute: () => {},
			},
			querySelector: () => ({ style: {} }),
		} as unknown as Document;
		globalThis.window = globalThis as unknown as Window & typeof globalThis;
		globalThis.document = docMock;

		globalThis.__TAURI_INTERNALS__ = {
			invoke: async (cmd: string, _args: unknown) => {
				if (cmd === "balloon_manifest") return { "origin.x": 10 };
				if (cmd === "scan_balloons") return [{ name: "B1", dir_name: "b1" }];
				return null;
			},
			transformCallback: (cb: unknown) => cb,
		};

		const btm = new BalloonThemeManager(app);
		await btm.scanBalloons();
		assert.equal(btm.availableBalloons.length, 1);

		await btm.setTheme("B1");
		assert.deepEqual(appliedProps, { "origin.x": 10 });
	});
});
