import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";

vi.mock("../../ui/ts/core/tauri-helper.js", () => ({
	emit: vi.fn().mockResolvedValue(undefined),
	frontendLog: vi.fn(),
	invoke: vi.fn().mockResolvedValue(null),
	isNativeMultiWindow: () => false,
	isOverlayWindow: () => false,
	isSinglePageUi: () => true,
	isTauriAvailable: () => false,
}));

vi.mock("../../ui/ts/core/wasm/wasm-sakura.js", () => ({
	createSakuraPlayerWasm: vi.fn(() => ({})),
	freeSakuraPlayerWasm: vi.fn(),
	stepSakuraPlayerWasm: vi.fn(() => null),
}));

import { applyPositionProperties } from "../../ui/ts/core/actions/balloon-descript/layout/position.js";
import { updateBalloonMarkerTextElement } from "../../ui/ts/ghost/balloon-marker-dom.js";
import { SakuraScriptPlayer } from "../../ui/ts/ghost/sakura-script.js";
import { fromRustResponse } from "../../ui/ts/ghost/shiori/shiori-protocol.js";

describe("SHIORI Marker header support", () => {
	it("fromRustResponse exposes marker and headers.marker", () => {
		const parsed = fromRustResponse({
			status: "Ok",
			value: "\\hHello",
			marker: "Powered by YAYA",
		});
		assert.equal(parsed?.status, 200);
		assert.equal(parsed?.marker, "Powered by YAYA");
		assert.equal(parsed?.headers.marker, "Powered by YAYA");
	});

	it("SakuraScriptPlayer consumes pendingShioriMarker on loadScript and prioritizes it over tag marker", () => {
		const player = new SakuraScriptPlayer();

		// Tag marker works when no SHIORI Marker is active
		player.setTagBalloonMarker(0, "From Tag");
		assert.equal(player.getBalloonMarker(0), "From Tag");

		// SHIORI Marker takes precedence over tag marker
		player.setShioriMarker("From SHIORI");
		player.loadScript("\\0Hello");
		assert.equal(player.getBalloonMarker(0), "From SHIORI");

		// Next script without SHIORI Marker clears active SHIORI Marker and falls back to tag marker
		player.loadScript("\\0Next");
		assert.equal(player.getBalloonMarker(0), "From Tag");

		// Empty tag marker clears it
		player.setTagBalloonMarker(0, "");
		assert.equal(player.getBalloonMarker(0), "");
	});

	it("updateBalloonMarkerTextElement creates, updates, and removes .sstp-message", () => {
		const children: Array<{
			className: string;
			textContent: string;
			attributes: Record<string, string>;
			setAttribute: (k: string, v: string) => void;
			remove: () => void;
		}> = [];

		const mockBalloonEl = {
			querySelector(selector: string) {
				if (selector === ".sstp-message") {
					return children.find((c) => c.className === "sstp-message") ?? null;
				}
				return null;
			},
			appendChild(el: (typeof children)[number]) {
				children.push(el);
			},
		} as unknown as HTMLElement;

		const origDoc = globalThis.document;
		(globalThis as { document?: unknown }).document = {
			createElement: () => {
				const el = {
					className: "",
					textContent: "",
					attributes: {} as Record<string, string>,
					setAttribute(k: string, v: string) {
						this.attributes[k] = v;
					},
					remove() {
						const idx = children.indexOf(el);
						if (idx >= 0) children.splice(idx, 1);
					},
				};
				return el;
			},
		};

		try {
			updateBalloonMarkerTextElement(mockBalloonEl, "Marker A");
			assert.equal(children.length, 1);
			assert.equal(children[0].className, "sstp-message");
			assert.equal(children[0].textContent, "Marker A");

			updateBalloonMarkerTextElement(mockBalloonEl, "Marker B");
			assert.equal(children.length, 1);
			assert.equal(children[0].textContent, "Marker B");

			updateBalloonMarkerTextElement(mockBalloonEl, "");
			assert.equal(children.length, 0);
		} finally {
			(globalThis as { document?: unknown }).document = origDoc;
		}
	});

	it("applyPositionProperties maps negative sstpmessage.y without sstpmessage.yb to bottom offset", () => {
		const vars: Record<string, string> = {};
		const root = {
			style: {
				setProperty(k: string, v: string) {
					vars[k] = v;
				},
			},
		} as unknown as HTMLElement;

		applyPositionProperties(root, {
			"sstpmessage.x": "28",
			"sstpmessage.y": "-21",
		});

		assert.equal(vars["--balloon-sstpmessage-x"], "28px");
		assert.equal(vars["--balloon-sstpmessage-y"], "auto");
		assert.equal(vars["--balloon-sstpmessage-yb"], "21px");
	});
});
