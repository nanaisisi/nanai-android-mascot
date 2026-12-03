import { describe, expect, it, vi } from "vitest";
import { setupMethods } from "../../ui/ts/core/events/setup.js";

describe("N-character balloon tap/click closing in single-page UI", () => {
	it("closes scope 0, 1, and dynamic scope >= 2 balloons on click and skips interactive/justDragged targets", async () => {
		const docListeners: Record<string, Array<(e: unknown) => void>> = {};
		const originalDocument = globalThis.document;
		const originalAddEventListener = globalThis.addEventListener;

		(globalThis as unknown as { addEventListener: unknown }).addEventListener =
			() => {};
		(globalThis as unknown as { document: unknown }).document = {
			addEventListener(type: string, cb: (e: unknown) => void) {
				docListeners[type] = docListeners[type] ?? [];
				docListeners[type].push(cb);
			},
			getElementById() {
				return null;
			},
			querySelectorAll() {
				return [];
			},
		};

		try {
			const hideBalloonCalls: Array<{ scopeId?: number; reason?: string }> = [];
			const keroListeners: Record<string, (e: unknown) => void> = {};

			const keroBalloon = {
				id: "kero-balloon-display",
				className: "balloon-display",
				dataset: {} as Record<string, string>,
				closest(sel: string) {
					return sel.includes("kero-balloon-display") ||
						sel.includes(".balloon-display")
						? keroBalloon
						: null;
				},
				addEventListener(type: string, cb: (e: unknown) => void) {
					keroListeners[type] = cb;
				},
			};

			const mockApp = {
				...setupMethods,
				elements: {
					balloonDisplay: null,
					keroBalloonDisplay: keroBalloon,
				},
				sakuraPlayer: { isPlaying: false, skip: vi.fn() },
				hideBalloon(scopeId?: number, reason?: string) {
					hideBalloonCalls.push({ scopeId, reason });
				},
				hideMenu() {},
				hideQuickActionsPanel() {},
				modalManager: { hide() {} },
			};

			await mockApp.setupEventListeners();

			// scope 1 direct listener
			keroListeners.click({ target: keroBalloon });
			expect(hideBalloonCalls).toEqual([{ scopeId: 1, reason: "close" }]);

			// scope 2 dynamic balloon via document delegation
			const char2Balloon = {
				id: "char-balloon-display-2",
				className: "balloon-display char-balloon-2",
				dataset: {} as Record<string, string>,
				closest(sel: string) {
					return sel.includes(".balloon-display") ||
						sel.includes("char-balloon-display-")
						? char2Balloon
						: null;
				},
			};
			const char2Text = {
				closest(sel: string) {
					if (sel.includes(".balloon-display")) return char2Balloon;
					return null;
				},
			};
			for (const cb of docListeners.click ?? []) {
				cb({ target: char2Text });
			}
			expect(hideBalloonCalls).toEqual([
				{ scopeId: 1, reason: "close" },
				{ scopeId: 2, reason: "close" },
			]);

			// interactive child should not close
			const choiceBtn = {
				closest(sel: string) {
					if (sel.includes(".balloon-choice-btn")) return choiceBtn;
					if (sel.includes(".balloon-display")) return char2Balloon;
					return null;
				},
			};
			for (const cb of docListeners.click ?? []) {
				cb({ target: choiceBtn });
			}
			expect(hideBalloonCalls).toHaveLength(2);

			// justDragged balloon should not close
			char2Balloon.dataset.justDragged = "1";
			for (const cb of docListeners.click ?? []) {
				cb({ target: char2Text });
			}
			expect(hideBalloonCalls).toHaveLength(2);
		} finally {
			(globalThis as unknown as { document: unknown }).document =
				originalDocument;
			(
				globalThis as unknown as { addEventListener: unknown }
			).addEventListener = originalAddEventListener;
		}
	});
});
