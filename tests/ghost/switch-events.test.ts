import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { setBalloonThemeImpl } from "../../ui/ts/core/actions/balloon-theme/balloon-theme-apply.js";
import { GhostController } from "../../ui/ts/ghost/ghost.js";
import {
	type GhostShioriContext,
	ghostShioriMethods,
} from "../../ui/ts/ghost/ghost-shiori.js";

function setupWindowTauriMock(
	invokeImpl: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>,
) {
	const g = globalThis as Record<string, unknown>;
	g.window = globalThis;
	g.__TAURI_INTERNALS__ = {
		invoke: invokeImpl,
		transformCallback: () => 0,
		unregisterCallback: () => {},
	};
}

function clearWindowTauriMock() {
	const g = globalThis as Record<string, unknown>;
	delete g.__TAURI_INTERNALS__;
}

describe("Switch events (OnGhostChanging, OnGhostChanged, OnShellChanging, OnShellChanged, OnBalloonChange)", () => {
	it("sends OnGhostChanging with UKADOC refs, plays script, and falls back to OnClose on 204", async () => {
		const calls: Array<{ ev: string; refs?: unknown[] }> = [];
		const played: string[] = [];

		const app = {
			sakuraPlayer: { isPlaying: false },
			playSakuraScript: async (script: string) => {
				played.push(script);
			},
			modalManager: { hide: () => {} },
			hideMenu: () => {},
		};
		const gc = new GhostController(
			app as unknown as ConstructorParameters<typeof GhostController>[0],
		);
		gc.currentGhost = {
			name: "Alpha",
			sakura_name: "あるふぁ",
			path: "/ghosts/alpha",
		};
		gc.ghosts = [
			gc.currentGhost,
			{
				name: "Beta",
				sakura_name: "べーた",
				path: "/ghosts/beta",
			},
		];
		gc.sendShioriEvent = async (ev: string, refs?: unknown[]) => {
			calls.push({ ev, refs });
			if (ev === "OnGhostChanging") {
				return { status: 204, value: "" };
			}
			if (ev === "OnClose") {
				return { status: 200, value: "\\0さようなら\\-" };
			}
			return { status: 204, value: "" };
		};

		await (
			gc as unknown as {
				waitForGhostChangingEvent: (nextGhost: {
					name: string;
					sakura_name?: string;
					path?: string;
				}) => Promise<void>;
			}
		).waitForGhostChangingEvent({
			name: "Beta",
			sakura_name: "べーた",
			path: "/ghosts/beta",
		});

		assert.deepEqual(calls, [
			{
				ev: "OnGhostChanging",
				refs: ["べーた", "manual", "Beta", "/ghosts/beta"],
			},
			{
				ev: "OnClose",
				refs: ["manual"],
			},
		]);
		assert.deepEqual(played, ["\\0さようなら\\-"]);
		assert.equal(gc._lastGhostChangingScript, "\\0さようなら\\-");
	});

	it("sends OnGhostChanged with UKADOC refs (prev sakura, changing script, prev ghost/path, new shell) and falls back to OnBoot on 204", async () => {
		const calls: Array<{ ev: string; refs?: unknown[] }> = [];
		const played: string[] = [];

		setupWindowTauriMock(async () => null);

		try {
			const ctx = {
				_previousGhostName: "Alpha",
				_previousGhostInfo: {
					name: "Alpha",
					sakuraName: "あるふぁ",
					path: "/ghosts/alpha",
				},
				_lastGhostChangingScript: "\\0またね\\-",
				currentShell: "summer",
				app: {
					playSakuraScript: (script: string) => {
						played.push(script);
					},
				},
				sendShioriEvent: async (ev: string, refs?: unknown[]) => {
					calls.push({ ev, refs });
					if (ev === "OnGhostChanged") {
						return { status: 204, value: "" };
					}
					if (ev === "OnBoot") {
						return { status: 200, value: "\\0こんにちは\\e" };
					}
					return { status: 204, value: "" };
				},
				startSecondChangeTimer: () => {},
				stopSecondChangeTimer: () => {},
			} as unknown as GhostShioriContext;

			await ghostShioriMethods.initializeGhostSHIORI.call(
				ctx,
				{ name: "Beta", path: "/ghosts/beta" },
				null,
				() => true,
			);

			assert.deepEqual(calls[0], {
				ev: "OnGhostChanged",
				refs: [
					"あるふぁ",
					"\\0またね\\-",
					"Alpha",
					"/ghosts/alpha",
					"",
					"",
					"",
					"summer",
				],
			});
			assert.equal(calls[1]?.ev, "OnBoot");
			assert.deepEqual(played, ["\\0こんにちは\\e"]);
			assert.equal(ctx._lastGhostChangingScript, "");
		} finally {
			clearWindowTauriMock();
		}
	});

	it("sends OnShellChanging before shell swap and plays OnShellChanged response script", async () => {
		const played: string[] = [];
		const events: Array<{ ev: string; refs?: unknown[] }> = [];

		const gc = new GhostController({
			surfaceManager: {
				loadSurfacesTxt: async () => {},
			},
			playSakuraScript: async (script: string) => {
				played.push(script);
			},
		} as unknown as ConstructorParameters<typeof GhostController>[0]);

		gc.currentGhost = { name: "TestGhost", path: "/ghosts/test" };
		gc.currentShell = "master";
		gc.loadSurfaceAsset = async () => "";
		gc.updateSurface = async () => {};
		gc.sendShioriEvent = async (ev: string, refs?: unknown[]) => {
			events.push({ ev, refs });
			if (ev === "OnShellChanging") {
				return { status: 200, value: "\\0着替えるよ\\e" };
			}
			if (ev === "OnShellChanged") {
				return { status: 200, value: "\\0着替えたよ\\e" };
			}
			return { status: 204, value: "" };
		};

		await gc.selectShell("winter");

		assert.deepEqual(events, [
			{
				ev: "OnShellChanging",
				refs: ["winter", "master", "/ghosts/test/shell/winter"],
			},
			{
				ev: "OnShellChanged",
				refs: ["winter", "TestGhost", "/ghosts/test/shell/winter"],
			},
		]);
		assert.deepEqual(played, ["\\0着替えるよ\\e", "\\0着替えたよ\\e"]);
	});

	it("sends OnBalloonChange with Reference0 (name) and Reference1 (path) and plays script", async () => {
		const sent: Array<{ ev: string; refs?: unknown[] }> = [];
		const played: string[] = [];

		setupWindowTauriMock(async (cmd: string) => {
			if (cmd === "get_balloon_identity") {
				return { name: "Nam Balloon", path: "/balloons/nam" };
			}
			return null;
		});

		try {
			const manager = {
				currentTheme: "default",
				clearValidRectCache: () => {},
				resetDescript: () => {},
				computeValidRect: () => {},
				app: {
					currentBalloonTheme: "default",
					playSakuraScript: (script: string) => {
						played.push(script);
					},
					ghostController: {
						sendSelfInfoNotify: async () => null,
						sendShioriEvent: async (ev: string, refs?: unknown[]) => {
							sent.push({ ev, refs });
							return { status: 200, value: "\\0バルーン変更\\e" };
						},
					},
				},
			} as unknown as Parameters<typeof setBalloonThemeImpl>[0];

			await setBalloonThemeImpl(manager, "nam");
			await new Promise((resolve) => setTimeout(resolve, 20));

			assert.deepEqual(sent, [
				{
					ev: "OnBalloonChange",
					refs: ["Nam Balloon", "/balloons/nam"],
				},
			]);
			assert.deepEqual(played, ["\\0バルーン変更\\e"]);
		} finally {
			clearWindowTauriMock();
		}
	});
});
