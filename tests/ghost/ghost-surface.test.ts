import assert from "node:assert/strict";
import { test } from "vitest";

interface SurfaceInvokeCall {
	cmd: string;
	args: {
		surfaceId?: unknown;
		payload?: { src?: unknown };
	};
}

const calls: SurfaceInvokeCall[] = [];
let loadDelay: (args?: { surfaceId: unknown }) => Promise<void> =
	async () => {};
globalThis.window = globalThis as unknown as Window & typeof globalThis;
globalThis.document = {
	getElementById: () => null,
	querySelector: () => null,
} as unknown as Document;
globalThis.__TAURI_INTERNALS__ = {
	transformCallback: () => 0,
	invoke: async (
		cmd: string,
		args: { surfaceId?: unknown; payload?: { src?: unknown } },
	) => {
		calls.push({ cmd, args });
		if (cmd === "load_surface_image") {
			await loadDelay({ surfaceId: args.surfaceId });
			return `data:image/png;base64,${args.surfaceId}`;
		}
		if (cmd === "load_surface_pna") throw new Error("no pna");
		return null;
	},
};

const { ghostSurfaceMethods } = await import(
	"../../ui/ts/surface/ghost-surface.js"
);

function makeController() {
	const gc = Object.create(ghostSurfaceMethods);
	const chromaCalls: { src: unknown; pna: unknown }[] = [];
	gc.currentGhost = { name: "g", path: "ghost/g" };
	gc.currentShell = "master";
	gc.currentSurfaces = new Map();
	gc.app = {
		surfaceManager: {
			resolveSurfaceNumber: (id: unknown) => id,
			setSurfaceId() {},
			processChromaKey: async (src: unknown, pna: unknown) => {
				chromaCalls.push({ src, pna });
				return src;
			},
			composeSurfaceElements: async (
				_id: unknown,
				src: unknown,
				resolve: (arg0: unknown) => unknown,
				_scope: unknown,
				layers?: Array<{ file: string; x: number; y: number }>,
			) => {
				for (const layer of layers || []) {
					await resolve(layer.file);
				}
				return layers ? `${src}+frame` : src;
			},
		},
	};
	gc._chromaCalls = chromaCalls;
	return gc;
}

const count = (cmd: string) => calls.filter((c) => c.cmd === cmd).length;
const emitted = () =>
	calls
		.filter((c) => c.cmd === "plugin:event|emit")
		.map(
			(c) =>
				(c.args as { payload?: { payload?: { src?: unknown } } }).payload
					?.payload?.src ??
				(c.args as { payload?: { src?: unknown } }).payload?.src,
		)
		.filter(Boolean);

test("repeated surface updates reuse loaded image data", async () => {
	calls.length = 0;
	const gc = makeController();
	await gc.updateSurface(0, 0);
	await gc.updateSurface(0, 0);
	assert.equal(count("load_surface_image"), 1);
	assert.ok(count("load_surface_pna") >= 1);
});

test("animation frames do not re-show the character window", async () => {
	calls.length = 0;
	const gc = makeController();
	await gc.updateSurface(0, 0, [{ file: "surface1.png", x: 0, y: 0 }]);
	assert.equal(count("show_subchar_window"), 0);
});

test("animation frame layer also runs chroma-key processing", async () => {
	calls.length = 0;
	const gc = makeController();
	await gc.updateSurface(0, 0, [{ file: "surface1.png", x: 0, y: 0 }]);
	assert.ok(
		gc._chromaCalls.some(
			(c: { src: string }) => c.src === "data:image/png;base64,1",
		),
	);
});

test("a slower older surface update does not overwrite a newer one", async () => {
	calls.length = 0;
	const gc = makeController();
	let release: (value?: unknown) => void = () => {};
	const gate = new Promise((r) => {
		release = r;
	});
	loadDelay = async (args) => {
		if (args?.surfaceId === "5") await gate;
	};
	const older = gc.updateSurface(5, 0);
	await gc.updateSurface(6, 0);
	release();
	await older;
	loadDelay = async () => {};
	assert.equal(gc.currentSurfaces.get(0), "data:image/png;base64,6");
	assert.deepEqual(emitted(), ["data:image/png;base64,6"]);
});

test("android overlay renders scope 0 inline and delegates scope 1 to subchar window", async () => {
	calls.length = 0;
	const origLocation = globalThis.location;
	const origDoc = globalThis.document;
	const mkEl = (display = "") => ({
		style: { display, visibility: "", opacity: "", width: "", height: "" },
		innerHTML: "",
		querySelector: () => null,
	});
	const els: Record<string, ReturnType<typeof mkEl>> = {
		"sakura-slot": mkEl("none"),
		"ghost-display": mkEl("none"),
		"sakura-placeholder": mkEl(""),
		"kero-slot": mkEl("flex"),
		"kero-display": mkEl("flex"),
		"kero-placeholder": mkEl(""),
	};
	Object.defineProperty(globalThis, "location", {
		configurable: true,
		value: { search: "?overlay=1" } as Location,
	});
	globalThis.document = {
		getElementById: (id: string) => els[id] ?? null,
		querySelector: () => null,
		querySelectorAll: () => [],
	} as unknown as Document;

	try {
		const gc = makeController();
		await gc.updateSurface(0, 0);
		assert.equal(els["sakura-slot"].style.display, "flex");
		assert.equal(els["ghost-display"].style.display, "flex");
		assert.equal(els["ghost-display"].style.visibility, "visible");
		assert.equal(count("show_subchar_window"), 0);

		await gc.updateSurface(10, 1);
		assert.equal(els["kero-slot"].style.display, "none");
		assert.equal(els["kero-display"].style.display, "none");
		assert.equal(count("show_subchar_window"), 1);
	} finally {
		globalThis.document = origDoc;
		if (origLocation === undefined) {
			delete (globalThis as { location?: Location }).location;
		} else {
			Object.defineProperty(globalThis, "location", {
				configurable: true,
				value: origLocation,
			});
		}
	}
});

test("SurfaceManager defaults undefined scope >= 2 to -1 and composeSurfaceElements renders element-only surfaces without base PNG", async () => {
	const { SurfaceManager } = await import(
		"../../ui/ts/surface/surface-manager.js"
	);
	const { surfaceRenderMethods } = await import(
		"../../ui/ts/surface/surface-render.js"
	);
	const sm = new SurfaceManager(null as never);
	assert.equal(sm.currentSurfaceIdFor(0), 0);
	assert.equal(sm.currentSurfaceIdFor(1), 10);
	assert.equal(sm.currentSurfaceIdFor(2), -1);
	assert.equal(sm.currentSurfaceIdFor(3), -1);

	const origDoc = globalThis.document;
	const origImage = globalThis.Image;
	const drawImageCalls: Array<{ x: number; y: number }> = [];

	class MockImage {
		naturalWidth = 180;
		naturalHeight = 320;
		width = 180;
		height = 320;
		onload: (() => void) | null = null;
		onerror: (() => void) | null = null;
		set src(_v: string) {
			this.onload?.();
		}
	}

	globalThis.Image = MockImage as unknown as typeof Image;
	globalThis.document = {
		createElement: () => ({
			width: 0,
			height: 0,
			getContext: () => ({
				drawImage: (_img: unknown, x: number, y: number) => {
					drawImageCalls.push({ x, y });
				},
			}),
			toDataURL: () => "data:image/png;base64,ELEMENT_COMPOSED",
		}),
	} as unknown as Document;

	try {
		const ctx = {
			baseCanvasCache: new Map(),
			elements: {
				"201": [
					{ file: "surface0200.png", x: 0, y: 0, type: "overlay" },
					{ file: "element0201.png", x: 94, y: 83, type: "overlay" },
				],
			},
			baseWidth: 200,
			baseHeight: 400,
		};
		const composed = await surfaceRenderMethods.composeSurfaceElements.call(
			ctx as never,
			201,
			"",
			async (file: string) => `data:image/png;base64,${file}`,
			2,
			null,
		);
		assert.equal(composed, "data:image/png;base64,ELEMENT_COMPOSED");
		assert.deepEqual(drawImageCalls, [
			{ x: 0, y: 0 },
			{ x: 94, y: 83 },
		]);
	} finally {
		globalThis.document = origDoc;
		globalThis.Image = origImage;
	}
});

test("high-numbered surfaces on scope 0 are not rerouted to scope 2 or other characters", async () => {
	calls.length = 0;
	const gc = makeController();
	gc.app.wasmBridge = {
		resolveScopeForSurface: (id: number) =>
			id < 100 ? 0 : Math.floor(id / 100),
	};

	await gc.updateSurface(201, 0);

	assert.equal(gc.currentSurfaces.get(0), "data:image/png;base64,201");
	assert.equal(gc.currentSurfaces.has(2), false);
	const emittedEvents = calls
		.filter((c) => c.cmd === "plugin:event|emit")
		.map((c) => (c.args as { event?: string }).event);
	assert.ok(emittedEvents.includes("update-subchar-image-0"));
	assert.ok(!emittedEvents.includes("update-subchar-image-2"));
});

test("surface -1 in multi-window clears currentSurfaces and emits empty image to subchar window", async () => {
	calls.length = 0;
	const gc = makeController();
	await gc.updateSurface(200, 2);
	assert.ok(gc.currentSurfaces.has(2));

	calls.length = 0;
	await gc.updateSurface(-1, 2);
	assert.equal(gc.currentSurfaces.has(2), false);
	const hideEmit = calls.find(
		(c) =>
			c.cmd === "plugin:event|emit" &&
			(c.args as { event?: string }).event === "update-subchar-image-2",
	);
	assert.ok(hideEmit);
	assert.equal(
		(hideEmit.args as { payload?: { src?: string } }).payload?.src,
		"",
	);
	assert.deepEqual(
		(hideEmit.args as { payload?: { collisions?: unknown[] } }).payload
			?.collisions,
		[],
	);
	const hideWinCall = calls.find((c) => c.cmd === "hide_subchar_window");
	assert.ok(hideWinCall);
	assert.equal((hideWinCall.args as { scopeId?: number }).scopeId, 2);
	assert.equal((hideWinCall.args as { scope_id?: number }).scope_id, 2);
});

test("multi-window surface update notifies OnSurfaceChange and updates currentSurface", async () => {
	calls.length = 0;
	const gc = makeController() as ReturnType<typeof makeController> & {
		notifySurfaceChange?: (...args: unknown[]) => Promise<void>;
	};
	const notified: unknown[][] = [];
	gc.notifySurfaceChange = async (...args: unknown[]) => {
		notified.push(args);
	};

	await gc.updateSurface(200, 2);
	assert.equal(gc.currentGhost.currentSurface, 200);
	assert.equal(notified.length, 1);
	assert.equal(notified[0][0], 2);
});

test("show_subchar_window passes both scopeId and scope_id for scope >= 2", async () => {
	calls.length = 0;
	const gc = makeController();
	await gc.updateSurface(700, 4);

	const showCall = calls.find((c) => c.cmd === "show_subchar_window");
	assert.ok(showCall);
	const args = showCall.args as { scopeId?: number; scope_id?: number };
	assert.equal(args.scopeId, 4);
	assert.equal(args.scope_id, 4);
});
