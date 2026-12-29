import assert from "node:assert/strict";
import { afterEach, describe, it, vi } from "vitest";
import {
	applyAlignmentProperties,
	type BalloonAlignmentStateInstance,
	setScriptBalloonAlign,
	setScriptBalloonMoveLock,
} from "../../ui/ts/core/actions/balloon-descript/layout/alignment.js";
import {
	type DragDropArchiveContext,
	handleDroppedPaths,
	resolveNarOutputPath,
} from "../../ui/ts/core/actions/drag-drop-archive.js";
import { SakuraScriptPlayer } from "../../ui/ts/ghost/sakura-script.js";

function createFakeRoot() {
	const map = new Map<string, string>();
	return {
		style: {
			setProperty(k: string, v: string) {
				map.set(k, v);
			},
			removeProperty(k: string) {
				map.delete(k);
			},
			getPropertyValue(k: string) {
				return map.get(k) ?? "";
			},
		},
	} as unknown as HTMLElement;
}

describe("SSP 2.9.53-54 updates, balloon pacing, and D&D archive extract/pack", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it("paces balloon text character-by-character, skips waits in \\_q, and honors balloonwait", () => {
		vi.useFakeTimers();
		const balloonText = {
			textContent: "",
			innerHTML: "",
			appendChild(node: { textContent?: string | null }) {
				const t = node.textContent || "";
				this.textContent += t;
				this.innerHTML += t;
			},
		};
		const balloonDisplay = { style: { display: "none" } };
		const mockApp = {
			elements: { balloonText, balloonDisplay },
			currentBalloonTheme: "default",
			settings: { balloonTypeSpeed: 20, fastForwardEnabled: true },
		};

		const player = new SakuraScriptPlayer("", mockApp);
		// Feed synthetic steps directly via mock WASM player
		const steps = [
			{ action: "ScopeChange", data: { scope: 0 } },
			{ action: "SurfaceChange", data: { scope: 0, surface_id: 0 } },
			{ action: "TextAppend", data: { scope: 0, text: "ABC" } },
			{ action: "QuickToggle" },
			{ action: "TextAppend", data: { scope: 0, text: "FAST" } },
			{ action: "Wait", data: { duration_ms: 500 } },
			{ action: "QuickToggle" },
			{ action: "Halt" },
		];
		let idx = 0;
		(player as unknown as { playerInstance: unknown }).playerInstance = {
			step: () => steps[idx++] ?? { action: "Halt" },
			free: () => {},
		};

		player.play();
		// Advance 0ms: ScopeChange + SurfaceChange run immediately (0ms delay), then 'A' renders
		vi.advanceTimersByTime(0);
		assert.equal(balloonText.textContent, "A");

		// 20ms later: 'B'
		vi.advanceTimersByTime(20);
		assert.equal(balloonText.textContent, "AB");

		// 20ms later: 'C', then QuickToggle + 'FAST' + skipped Wait(500) + QuickToggle + Halt all drain cleanly
		vi.advanceTimersByTime(20);
		assert.equal(balloonText.textContent, "ABCFAST");
		assert.equal(player.isPlaying, false);

		// balloonwait multiplier
		player.setBalloonWait("0.5");
		assert.equal(player.getEffectiveCharIntervalMs(), 10);
		player.setBalloonWait("0");
		assert.equal(player.getEffectiveCharIntervalMs(), 0);
		player.setBalloonWait("default");
		assert.equal(player.getEffectiveCharIntervalMs(), 20);
	});

	it("toggles \\f[bold/italic/strike/outline,toggle] accurately per SSP 2.9.53", () => {
		const player = new SakuraScriptPlayer();
		assert.equal(player.getScopeFontStyle(0).bold, false);

		player.applyFontTag(0, "bold", ["toggle"]);
		player.applyFontTag(0, "italic", ["toggle"]);
		player.applyFontTag(0, "strike", ["toggle"]);
		player.applyFontTag(0, "outline", ["toggle"]);
		const on = player.getScopeFontStyle(0);
		assert.equal(on.bold, true);
		assert.equal(on.italic, true);
		assert.equal(on.strike, true);
		assert.equal(on.outline, true);

		player.applyFontTag(0, "bold", ["toggle"]);
		player.applyFontTag(0, "outline", ["toggle"]);
		const toggled = player.getScopeFontStyle(0);
		assert.equal(toggled.bold, false);
		assert.equal(toggled.italic, true);
		assert.equal(toggled.strike, true);
		assert.equal(toggled.outline, false);

		player.applyFontTag(0, "default", []);
		assert.equal(player.getScopeFontStyle(0).italic, false);
		assert.equal(player.getScopeFontStyle(0).strike, false);
	});

	it("separates \\![set,balloonalign] and \\![lock,balloonmove] from shell descript.txt per SSP 2.9.53", () => {
		const root = createFakeRoot();
		const state: BalloonAlignmentStateInstance = { scopeId: 0 };

		applyAlignmentProperties(
			root,
			{ "sakura.balloon.alignment": "left", "balloon.dontmove": "1" },
			state,
		);
		assert.equal(state.balloonAlignment, "left");
		assert.equal(state.balloonDontMove, true);

		// Tag overrides alignment and persists across shell switch
		setScriptBalloonAlign(root, state, "overhead");
		assert.equal(state.balloonAlignment, "overhead");

		applyAlignmentProperties(
			root,
			{ "sakura.balloon.alignment": "right", "balloon.dontmove": "1" },
			state,
		);
		assert.equal(state.balloonAlignment, "overhead");

		// Calling \![set,balloonalign] with no arg restores current shell descript.txt
		setScriptBalloonAlign(root, state, undefined);
		assert.equal(state.balloonAlignment, "right");

		// \![unlock,balloonmove] does NOT unlock descript.txt balloon.dontmove=1
		setScriptBalloonMoveLock(root, state, true);
		setScriptBalloonMoveLock(root, state, false);
		assert.equal(state.balloonDontMove, true);

		// Switching to a shell without balloon.dontmove clears descript lock cleanly
		applyAlignmentProperties(root, {}, state);
		assert.equal(state.balloonDontMove, false);
		assert.equal(state.balloonAlignment, undefined);
	});

	it("handles D&D archive extraction (.nar/.zip) and directory NAR packing (凍結) with SHIORI events", async () => {
		const invoked: Array<{ cmd: string; args: Record<string, unknown> }> = [];
		const shioriEvents: Array<{ event: string; args?: unknown[] }> = [];
		const prevWindow = (globalThis as { window?: unknown }).window;
		const prevInternals = (globalThis as { __TAURI_INTERNALS__?: unknown })
			.__TAURI_INTERNALS__;

		(globalThis as { window?: unknown }).window = globalThis;
		(globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {
			invoke: async (cmd: string, args: Record<string, unknown>) => {
				invoked.push({ cmd, args });
				if (cmd === "classify_dropped_paths") {
					return [
						{
							path: "C:\\tmp\\demo.nar",
							name: "demo.nar",
							is_dir: false,
							is_archive: true,
							has_install_txt: false,
							install_type: null,
							install_name: null,
							default_nar_output_path: null,
						},
						{
							path: "C:\\tmp\\my_ghost",
							name: "my_ghost",
							is_dir: true,
							is_archive: false,
							has_install_txt: true,
							install_type: "ghost",
							install_name: "MyGhost",
							default_nar_output_path: "C:\\tmp\\my_ghost.nar",
						},
						{
							path: "C:\\tmp\\plain_dir",
							name: "plain_dir",
							is_dir: true,
							is_archive: false,
							has_install_txt: false,
							install_type: null,
							install_name: null,
							default_nar_output_path: "C:\\tmp\\plain_dir.nar",
						},
					];
				}
				if (cmd === "install_ghost_archive") {
					return {
						name: "DemoGhost",
						path: "C:\\ghosts\\demo",
						install_kind: "ghost",
					};
				}
				if (cmd === "create_nar_archive") {
					return 5;
				}
				return null;
			},
			transformCallback: (cb: unknown) => cb,
		};

		try {
			const ctx: DragDropArchiveContext = {
				settings: { dropMakeNar: false, narLocationOpt: "same" },
				ghostController: {
					ghosts: [{ name: "DemoGhost", path: "C:\\ghosts\\demo" }],
					scanGhosts: async () => {},
					selectGhost: async () => {},
					sendShioriEvent: async (event: string, args?: unknown[]) => {
						shioriEvents.push({ event, args });
						return null;
					},
				},
				scanBalloons: async () => {},
				showBalloon: () => {},
				hideBalloon: () => {},
			};

			const res = await handleDroppedPaths(
				["C:\\tmp\\demo.nar", "C:\\tmp\\my_ghost", "C:\\tmp\\plain_dir"],
				ctx,
			);

			assert.deepEqual(res.installedArchives, ["C:\\tmp\\demo.nar"]);
			assert.deepEqual(res.createdNars, ["C:\\tmp\\my_ghost.nar"]);
			assert.deepEqual(res.notifiedDirectories, ["C:\\tmp\\plain_dir"]);

			assert.ok(
				invoked.some(
					(i) =>
						i.cmd === "install_ghost_archive" &&
						i.args.archivePath === "C:\\tmp\\demo.nar",
				),
			);
			assert.ok(
				invoked.some(
					(i) =>
						i.cmd === "create_nar_archive" &&
						i.args.folderPath === "C:\\tmp\\my_ghost" &&
						i.args.outputNarPath === "C:\\tmp\\my_ghost.nar",
				),
			);
			assert.ok(shioriEvents.some((e) => e.event === "OnInstallBegin"));
			assert.ok(shioriEvents.some((e) => e.event === "OnInstallComplete"));
			assert.ok(shioriEvents.some((e) => e.event === "OnNarCreating"));
			assert.ok(shioriEvents.some((e) => e.event === "OnNarCreated"));
			assert.ok(shioriEvents.some((e) => e.event === "OnDirectoryDrop"));

			assert.equal(
				resolveNarOutputPath(
					{
						path: "C:\\work\\sample",
						name: "sample",
						is_dir: true,
						is_archive: false,
						has_install_txt: true,
					},
					{ narLocationOpt: "custom", narCustomDirPath: "D:\\nars" },
				),
				"D:\\nars\\sample.nar",
			);
		} finally {
			if (prevInternals === undefined) {
				delete (globalThis as { __TAURI_INTERNALS__?: unknown })
					.__TAURI_INTERNALS__;
			} else {
				(globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ =
					prevInternals;
			}
			if (prevWindow === undefined) {
				delete (globalThis as { window?: unknown }).window;
			} else {
				(globalThis as { window?: unknown }).window = prevWindow;
			}
		}
	});
});
