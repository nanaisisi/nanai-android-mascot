import assert from "node:assert/strict";
import { describe, test } from "vitest";

describe("ghost-surface-dom collision overlay", () => {
	test("renderCollisionOverlayForScope uses scope 1 img natural dimensions instead of scope 0 baseHeight", async () => {
		const { renderCollisionOverlayForScope } = await import(
			"../../ui/ts/surface/ghost-surface/ghost-surface-dom.js"
		);
		const origDoc = globalThis.document;
		const canvas = {
			className: "collision-overlay-canvas",
			width: 0,
			height: 0,
			style: {} as Record<string, string>,
		};
		const container = {
			clientWidth: 255,
			clientHeight: 161,
			querySelector: (sel: string) => {
				if (sel === ".collision-overlay-canvas") return canvas;
				if (sel === "img") return { naturalWidth: 255, naturalHeight: 161 };
				return null;
			},
			appendChild: () => {},
		};
		globalThis.document = {
			getElementById: (id: string) =>
				id === "kero-display" ? container : null,
			querySelector: () => null,
		} as unknown as Document;

		let renderedSize: { w: number; h: number } | null = null;
		try {
			renderCollisionOverlayForScope(
				{
					app: {
						showCollisionArea: true,
						surfaceManager: {
							baseWidth: 253,
							baseHeight: 385,
							currentSurfaceIds: { 1: 10 },
							renderCollisionOverlayCanvas: (c: {
								width: number;
								height: number;
							}) => {
								renderedSize = { w: c.width, h: c.height };
							},
						},
					},
				} as unknown as Parameters<typeof renderCollisionOverlayForScope>[0],
				1,
				10,
				container as unknown as HTMLElement,
			);
			assert.deepEqual(renderedSize, { w: 255, h: 161 });
		} finally {
			globalThis.document = origDoc;
		}
	});
});
