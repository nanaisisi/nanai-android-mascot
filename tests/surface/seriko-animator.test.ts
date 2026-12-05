import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SerikoAnimator } from "../../ui/ts/surface/seriko-animator.js";

describe("SerikoAnimator", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("plays runonce animation frames sequentially and clears on surface -1", () => {
		const animator = new SerikoAnimator();
		const frames: Array<{
			sid: number | string;
			scopeId: number;
			layers: unknown[];
		}> = [];
		animator.setFrameCallback((sid, scopeId, layers) => {
			frames.push({ sid, scopeId, layers });
		});

		animator.startScope(80, 0, [
			{
				id: 50,
				interval: "runonce",
				patterns: [
					{ surface: "5081", wait: 100, type: "replace", x: 10, y: 230 },
					{ surface: "5082", wait: 100, type: "replace", x: 10, y: 230 },
					{ surface: "-1", wait: 100, type: "base", x: 0, y: 0 },
				],
			},
		]);

		expect(frames).toHaveLength(1);
		expect(frames[0].layers).toEqual([
			{ file: "surface5081.png", x: 10, y: 230, type: "replace" },
		]);

		vi.advanceTimersByTime(100);
		expect(frames).toHaveLength(2);
		expect(frames[1].layers).toEqual([
			{ file: "surface5082.png", x: 10, y: 230, type: "replace" },
		]);

		vi.advanceTimersByTime(100);
		expect(frames).toHaveLength(3);
		expect(frames[2].layers).toEqual([]);

		// Does not repeat after completion
		vi.advanceTimersByTime(500);
		expect(frames).toHaveLength(3);
		animator.stopAll();
	});

	it("stops pending timers when stopScope is called", () => {
		const animator = new SerikoAnimator();
		const frames: unknown[] = [];
		animator.setFrameCallback((_sid, _scope, layers) => {
			frames.push(layers);
		});

		animator.startScope(80, 0, [
			{
				id: 50,
				interval: "always",
				patterns: [
					{ surface: "5081", wait: 100, type: "replace", x: 10, y: 230 },
					{ surface: "5082", wait: 100, type: "replace", x: 10, y: 230 },
				],
			},
		]);

		expect(frames).toHaveLength(1);
		animator.stopScope(0);
		vi.advanceTimersByTime(1000);
		expect(frames).toHaveLength(1);
	});

	it("waits for async frame rendering before scheduling the next pattern", async () => {
		const animator = new SerikoAnimator();
		const frames: unknown[] = [];
		let resolveFirst!: () => void;
		let callCount = 0;

		animator.setFrameCallback((_sid, _scope, layers) => {
			frames.push(layers);
			callCount += 1;
			if (callCount === 1) {
				return new Promise<void>((resolve) => {
					resolveFirst = resolve;
				});
			}
		});

		animator.startScope(80, 0, [
			{
				id: 50,
				interval: "runonce",
				patterns: [
					{ surface: "5081", wait: 100, type: "replace", x: 10, y: 230 },
					{ surface: "5082", wait: 100, type: "replace", x: 10, y: 230 },
				],
			},
		]);

		expect(frames).toHaveLength(1);
		// Even after 200ms, frame 2 must not start until frame 1 finishes rendering
		await vi.advanceTimersByTimeAsync(200);
		expect(frames).toHaveLength(1);

		resolveFirst();
		await Promise.resolve();
		await Promise.resolve();
		expect(frames).toHaveLength(1);

		await vi.advanceTimersByTimeAsync(100);
		expect(frames).toHaveLength(2);
		animator.stopAll();
	});
});
