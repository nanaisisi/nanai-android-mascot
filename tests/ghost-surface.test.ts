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
	"../ui/ts/surface/ghost-surface.js"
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
	assert.equal(count("load_surface_pna"), 1);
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
