import assert from "node:assert/strict";
import { test } from "vitest";

const {
	bindOptionKey,
	bindGroupsForScope,
	bindOptionForScope,
	dressupKey,
	bindMenuData,
	dressupMenuPayload,
	seedDressupDefaults,
	bindAnimationIds,
	patternSurfaceFile,
} = await import("../../../ui/ts/core/events/bind-menu.js");
const { ghostActions } = await import(
	"../../../ui/ts/core/actions/ghost-actions.js"
);

test("bind-menu functions cover options, grouping, payload, seeding, and surface formatting", () => {
	// 1. bindOptionKey
	assert.equal(bindOptionKey(0), "sakura.bindoption.group");
	assert.equal(bindOptionKey(1), "kero.bindoption.group");

	// 2. bindGroupsForScope & bindOptionForScope
	const manifest = {
		sakura_bind_groups: [
			{ number: 1, category: "Hat", part: "Ribbon", default: true },
		],
		kero_bind_groups: [],
		descript: {
			properties: {
				"sakura.bindoption.group": "Hat,multiple",
			},
		},
	};

	assert.equal(bindGroupsForScope(manifest, 0).length, 1);
	assert.equal(bindGroupsForScope(manifest, 1).length, 0);

	const option = bindOptionForScope(manifest, 0);
	assert.ok(option);
	assert.equal(option.category, "Hat");
	assert.equal(option.options[0], "multiple");

	// 3. dressupKey & bindMenuData
	const key = dressupKey(0, "Hat", "Ribbon");
	assert.equal(key, "0__Hat__Ribbon");

	const stateMap = new Map();
	stateMap.set(key, true);

	const menuData = bindMenuData(manifest, 0, stateMap);
	assert.equal(menuData.categories[0].category, "Hat");
	assert.equal(menuData.categories[0].parts[0].on, true);

	// 4. dressupMenuPayload
	const payload = dressupMenuPayload(manifest, { dressupState: stateMap });
	assert.ok(payload);
	assert.equal(payload.sakura.categories.length, 1);

	// Test null dressupMenuPayload
	assert.equal(dressupMenuPayload(null), null);
	assert.equal(
		dressupMenuPayload({ sakura_bind_groups: [], kero_bind_groups: [] }),
		null,
	);

	// 5. seedDressupDefaults
	const newStateMap = new Map();
	const seeded = seedDressupDefaults(manifest, newStateMap);
	assert.equal(seeded, 1);
	assert.equal(newStateMap.get("0__Hat__Ribbon"), true);

	// 6. bindAnimationIds & patternSurfaceFile
	const animIds = bindAnimationIds(10, [20]);
	assert.deepEqual(animIds, [20, 10]);

	assert.equal(patternSurfaceFile("100"), "surface100.png");
	assert.equal(patternSurfaceFile("-1"), null);
	assert.equal(patternSurfaceFile(null), null);

	// 7. bindMenuData scopes bindoption.group strictly to its target category
	const multiCatManifest = {
		sakura_bind_groups: [
			{ number: 1, category: "Hat", part: "Ribbon", default: true },
			{ number: 2, category: "Glasses", part: "Round", default: false },
		],
		descript: {
			properties: {
				"sakura.bindoption.group": "Hat,mustselect",
			},
		},
	};
	const multiMenu = bindMenuData(multiCatManifest, 0);
	assert.equal(multiMenu.categories.length, 2);
	assert.deepEqual(multiMenu.categories[0].options, ["mustselect"]);
	assert.deepEqual(multiMenu.categories[1].options, []);
});

test("handleDressupToggle preserves mustselect active part, sequences switch, and syncs menu state", async () => {
	const state = new Map<string, boolean>([["0__Hat__Ribbon", true]]);
	const calls: string[] = [];
	const mockApp = {
		...ghostActions,
		surfaceManager: {
			dressupState: state,
			shellManifest: {
				sakura_bind_groups: [
					{ number: 1, category: "Hat", part: "Ribbon", default: true },
					{ number: 2, category: "Hat", part: "Cap", default: false },
				],
				descript: {
					properties: {
						"sakura.bindoption.group": "Hat,mustselect",
					},
				},
			},
			async bindDressup(
				category: string,
				part: string,
				statusVal: string,
				scopeId: number,
			) {
				calls.push(`${scopeId}:${category}:${part}=${statusVal}`);
				state.set(dressupKey(scopeId, category, part), statusVal === "1");
			},
		},
		async syncMenuState() {
			calls.push("syncMenuState");
		},
	};

	// Clicking an already active part in mustselect category must not turn it off
	await mockApp.handleDressupToggle({
		category: "Hat",
		part: "Ribbon",
		scope: 0,
	});
	assert.deepEqual(calls, []);
	assert.equal(state.get("0__Hat__Ribbon"), true);

	// Switching to another part in mustselect turns off the previous part first and syncs menu
	await mockApp.handleDressupToggle({
		category: "Hat",
		part: "Cap",
		scope: 0,
	});
	assert.deepEqual(calls, ["0:Hat:Ribbon=0", "0:Hat:Cap=1", "syncMenuState"]);
	assert.equal(state.get("0__Hat__Ribbon"), false);
	assert.equal(state.get("0__Hat__Cap"), true);
});
