import assert from "node:assert/strict";
import { test } from "vitest";
import type { NanaiAndroidMascotApp } from "../../ui/main.js";

const deferred = () => {
	let resolve: (value?: unknown) => void = () => {};
	const promise = new Promise((r) => {
		resolve = r;
	});
	return { promise, resolve };
};

const calls: string[] = [];
let showGate: ReturnType<typeof deferred> | undefined;
let hideGate: ReturnType<typeof deferred> | undefined;
globalThis.window = globalThis as unknown as Window & typeof globalThis;
globalThis.__TAURI_INTERNALS__ = {
	transformCallback: () => 0,
	invoke: async (cmd: string) => {
		calls.push(cmd);
		if (cmd === "show_loading_banner_window") await showGate?.promise;
		if (cmd === "hide_loading_banner_window") await hideGate?.promise;
		return null;
	},
};
globalThis.localStorage = {
	setItem() {},
	getItem: () => null,
} as unknown as Storage;
globalThis.document = {
	getElementById: () => null,
	querySelector: () => null,
} as unknown as Document;

const { GhostController } = await import("../../ui/ts/ghost/ghost.js");

function setup() {
	calls.length = 0;
	showGate = deferred();
	hideGate = deferred();
	const assets = deferred();
	const app = {
		surfaceManager: { loadSurfacesTxt: () => assets.promise },
		settings: { autoSwitchBalloonWithGhost: false },
	} as unknown as NanaiAndroidMascotApp;
	const gc = new GhostController(app);
	gc.ghosts = [{ name: "g", path: "ghost/g" }];
	gc.updateGhostCharacter = async () => {};
	gc.sendShioriEvent = async (event: string) => {
		calls.push(event);
	};
	gc.startSecondChangeTimer = () => {};
	return { gc, assets };
}

test("boot waits for assets and for banner to finish hiding", async () => {
	const { gc, assets } = setup();
	const starting = gc.selectGhost("g");
	assets.resolve();
	await new Promise((r) => setImmediate(r));
	assert.equal(calls.includes("OnBoot"), false);
	showGate?.resolve();
	await new Promise((r) => setImmediate(r));
	assert.equal(calls.includes("OnBoot"), false);
	assert.equal(calls.includes("hide_loading_banner_window"), true);
	hideGate?.resolve();
	await starting;
	assert.ok(
		calls.indexOf("hide_loading_banner_window") < calls.indexOf("OnBoot"),
	);
});

test("automatic startup waits until selected ghost is ready", async () => {
	for (const initialGhostName of ["g", undefined]) {
		const { gc } = setup();
		gc.app.initialGhostName = initialGhostName ?? null;
		gc.scanGhosts = async () => {
			gc.ghosts = [{ name: "g", path: "ghost/g" }];
			return gc.ghosts;
		};
		const gate = deferred();
		gc.selectGhost = async () => {
			await gate.promise;
		};
		let finished = false;
		const startup = gc.autoLoadGhost().then(() => {
			finished = true;
		});
		await new Promise((r) => setImmediate(r));
		assert.equal(finished, false);
		gate.resolve();
		await startup;
		assert.equal(finished, true);
	}
});

test("stale ghost load cannot hide the next ghost's banner or boot", async () => {
	const { gc, assets } = setup();
	const first = gc.selectGhost("g");
	const second = gc.selectGhost("g");
	showGate?.resolve();
	assets.resolve();
	hideGate?.resolve();
	await Promise.all([first, second]);
	assert.equal(calls.filter((c) => c === "OnBoot").length, 1);
});

test("scanAndLoadFirstGhost skips fallback when no ghosts are installed", async () => {
	const { gc } = setup();
	gc.ghosts = [];
	let selected: string | null = null;
	gc.selectGhost = async (name: string) => {
		selected = name;
	};
	await gc.scanAndLoadFirstGhost();
	assert.equal(selected, null);
});
