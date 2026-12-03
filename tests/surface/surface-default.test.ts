import { describe, expect, it } from "vitest";
import { SurfaceManager } from "../../ui/ts/surface/surface-manager.js";

describe("SurfaceManager.resolveDefaultSurfaceId", () => {
	it("prefers shell seriko.default_surfaces over ghost descript and surfacetable", () => {
		const sm = new SurfaceManager();
		sm.shellManifest = {
			name: "master",
			directory: "",
			surfaces: [],
			seriko: {
				default_surfaces: { 2: 201 },
			},
			surface_table: {
				groups: [
					{
						name: "char2_group",
						scope: 2,
						entries: [{ surface_id: 200, name: "char2_default" }],
					},
				],
			},
		} as never;

		const ghost = {
			char_seriko_defaultsurfaces: { 2: 200 },
		};

		expect(sm.resolveDefaultSurfaceId(2, ghost)).toBe(201);
	});

	it("uses ghost char_seriko_defaultsurfaces when shell seriko is absent", () => {
		const sm = new SurfaceManager();
		sm.shellManifest = {
			name: "master",
			directory: "",
			surfaces: [],
		} as never;

		const ghost = {
			char_seriko_defaultsurfaces: { 2: 200 },
		};

		expect(sm.resolveDefaultSurfaceId(2, ghost)).toBe(200);
		expect(sm.resolveDefaultSurfaceId(0, ghost)).toBe(0);
		expect(sm.resolveDefaultSurfaceId(1, ghost)).toBe(10);
	});

	it("falls back to surfacetable scope entry for scope >= 2 and never uses scopeId * 10", () => {
		const sm = new SurfaceManager();
		sm.shellManifest = {
			name: "master",
			directory: "",
			surfaces: [],
			surface_table: {
				groups: [
					{
						name: "char0_group",
						scope: 0,
						entries: [{ surface_id: 20, name: "char0_alt" }],
					},
					{
						name: "char2_group",
						scope: 2,
						entries: [{ surface_id: 200, name: "char2_default" }],
					},
				],
			},
		} as never;

		expect(sm.resolveDefaultSurfaceId(2, null)).toBe(200);
		expect(sm.resolveDefaultSurfaceId(3, null)).toBe(-1);
	});
});
