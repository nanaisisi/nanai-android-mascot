import assert from "node:assert/strict";
import { beforeEach, describe, test } from "vitest";
import { InlineSubmenuController } from "../../../ui/ts/ui/menu/context-menu-inline-submenu.js";
import {
	SubmenuStore,
	submenuStore,
} from "../../../ui/ts/ui/menu/submenu-store.js";

describe("SubmenuStore", () => {
	beforeEach(() => {
		submenuStore.reset();
	});

	test("initializes with empty defaults and updates partial patches", () => {
		const store = new SubmenuStore();
		const initial = store.getState();

		assert.deepEqual(initial.ghosts, []);
		assert.equal(initial.currentGhostName, null);
		assert.deepEqual(initial.shells, []);
		assert.equal(initial.currentShellName, null);
		assert.equal(initial.dressupScope, 0);
		assert.equal(store.getDressup(), null);
		assert.deepEqual(initial.balloons, []);
		assert.equal(initial.currentBalloonTheme, null);
		assert.deepEqual(initial.recentGhosts, []);
		assert.deepEqual(initial.plugins, []);
		assert.equal(initial.hasSyncedShells, false);
		assert.equal(initial.hasSyncedBalloons, false);

		store.update({
			ghosts: [{ name: "Nanai" }],
			currentGhostName: "Nanai",
			recentGhosts: ["Nanai"],
			plugins: [{ name: "SamplePlugin" }],
			currentBalloonTheme: "ivory",
		});

		const updated = store.getState();
		assert.deepEqual(updated.ghosts, [{ name: "Nanai" }]);
		assert.equal(updated.currentGhostName, "Nanai");
		assert.deepEqual(updated.recentGhosts, ["Nanai"]);
		assert.deepEqual(updated.plugins, [{ name: "SamplePlugin" }]);
		assert.equal(updated.currentBalloonTheme, "ivory");
		assert.equal(updated.hasSyncedShells, false);
		assert.equal(updated.hasSyncedBalloons, false);
	});

	test("tracks shells, balloons sync flags, and dressup per scope", () => {
		const store = new SubmenuStore();

		store.update({
			dressupScope: 0,
			dressup: { sakura: { categories: [{ category: "Hat", parts: [] }] } },
		});
		store.update({
			dressupScope: 1,
			dressup: { kero: { categories: [{ category: "Scarf", parts: [] }] } },
		});

		assert.equal(store.getDressup(0)?.sakura?.categories?.length, 1);
		assert.equal(store.getDressup(1)?.kero?.categories?.length, 1);
		assert.equal(store.getDressup()?.kero?.categories?.length, 1);

		store.update({ dressupScope: 0 });
		assert.equal(store.getDressup()?.sakura?.categories?.length, 1);

		store.update({ shells: [], currentShellName: "master" });
		assert.equal(store.getState().hasSyncedShells, true);
		assert.equal(store.getState().currentShellName, "master");

		store.update({ balloons: [{ dir_name: "nam", name: "NAM" }] });
		assert.equal(store.getState().hasSyncedBalloons, true);
		assert.equal(store.getState().balloons.length, 1);
	});

	test("needsSync reports missing data per menuType and scope", () => {
		const store = new SubmenuStore();

		assert.equal(store.needsSync("ghost"), true);
		assert.equal(store.needsSync("call-ghost"), true);
		assert.equal(store.needsSync("shell"), true);
		assert.equal(store.needsSync("dressup"), true);
		assert.equal(store.needsSync("balloon"), true);
		assert.equal(store.needsSync("recent"), true);
		assert.equal(store.needsSync("ghost-history"), true);
		assert.equal(store.needsSync("plugin"), true);
		assert.equal(store.needsSync("plugins"), true);
		assert.equal(store.needsSync("unknown"), false);

		store.update({
			ghosts: [{ name: "Nanai" }],
			shells: [{ name: "master" }],
			dressupScope: 0,
			dressup: { sakura: { categories: [] } },
			balloons: [{ dir_name: "nam", name: "NAM" }],
			recentGhosts: ["Nanai"],
			plugins: ["PluginA"],
		});

		assert.equal(store.needsSync("ghost"), false);
		assert.equal(store.needsSync("call-ghost"), false);
		assert.equal(store.needsSync("shell"), false);
		assert.equal(store.needsSync("dressup"), false);
		assert.equal(store.needsSync("balloon"), false);
		assert.equal(store.needsSync("recent"), false);
		assert.equal(store.needsSync("plugin"), false);

		// Switching to unsynced dressup scope requires sync again
		store.update({ dressupScope: 1 });
		assert.equal(store.needsSync("dressup"), true);
	});

	test("subscribe notifies on update and reset, and unsubscribe stops notifications", () => {
		const store = new SubmenuStore();
		const snapshots: Array<string | null> = [];

		const unsubscribe = store.subscribe((state) => {
			snapshots.push(state.currentGhostName);
		});

		store.update({ currentGhostName: "G1" });
		store.update({ currentGhostName: "G2" });
		unsubscribe();
		store.update({ currentGhostName: "G3" });

		assert.deepEqual(snapshots, ["G1", "G2"]);

		const resetSnapshots: number[] = [];
		store.subscribe((state) => {
			resetSnapshots.push(state.ghosts.length);
		});
		store.update({ ghosts: [{ name: "G1" }] });
		store.reset();
		assert.deepEqual(resetSnapshots, [1, 0]);
	});

	test("InlineSubmenuController shares state via default submenuStore", () => {
		const actions: Array<{ action: string; payload?: unknown }> = [];
		const controller = new InlineSubmenuController({
			dispatchAction: async (action, payload) => {
				actions.push({ action, payload });
			},
		});

		submenuStore.update({
			ghosts: [{ name: "SharedGhost" }],
			currentGhostName: "SharedGhost",
		});

		assert.equal(submenuStore.needsSync("ghost"), false);

		controller.updateData({
			shells: [{ name: "master", display_name: "Master" }],
			currentShellName: "master",
		});

		assert.equal(submenuStore.getState().shells.length, 1);
		assert.equal(submenuStore.getState().currentShellName, "master");
		assert.equal(submenuStore.getState().hasSyncedShells, true);
		assert.equal(actions.length, 0);
	});
});
