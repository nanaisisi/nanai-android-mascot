import { beforeEach, describe, expect, it } from "vitest";
import {
	createMockAppEvents,
	createMockShioriController,
	type MockShioriController,
} from "./helpers.js";

describe("app-events mouse extended methods", () => {
	let mockController: MockShioriController;
	let mockAppEvents: ReturnType<typeof createMockAppEvents>;
	const dummyRect = { left: 0, top: 0, width: 200, height: 300 };

	beforeEach(() => {
		mockController = createMockShioriController();
		mockAppEvents = createMockAppEvents(mockController);
	});

	it("dispatches onGhostMouseEnter and onGhostMouseLeave for parts and windows", () => {
		mockAppEvents.onGhostMouseEnter(120, 85, dummyRect, 0, false);
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith(
			"OnMouseEnter",
			[120, 85, 0, 0, "head", 0, "mouse"],
		);

		mockAppEvents.onGhostMouseEnter(120, 85, dummyRect, 1, true);
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith(
			"OnMouseEnterAll",
			[120, 85, 0, 1, "head", 0, "mouse"],
		);

		mockAppEvents.onGhostMouseLeave(120, 85, dummyRect, 0, false);
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith(
			"OnMouseLeave",
			[120, 85, 0, 0, "head", 0, "mouse"],
		);

		mockAppEvents.onGhostMouseLeave(120, 85, dummyRect, 0, true);
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith(
			"OnMouseLeaveAll",
			[120, 85, 0, 0, "head", 0, "mouse"],
		);
	});

	it("dispatches onGhostMouseEx for OnMouseDownEx and OnMouseUpEx", () => {
		mockAppEvents.onGhostMouseEx(
			"down",
			120,
			85,
			dummyRect,
			"middle",
			"mouse",
			0,
		);
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith(
			"OnMouseDownEx",
			[120, 85, 0, 0, "head", "middle", "mouse"],
		);

		mockAppEvents.onGhostMouseEx(
			"up",
			120,
			85,
			dummyRect,
			"xbutton1",
			"touch",
			1,
		);
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith("OnMouseUpEx", [
			120,
			85,
			0,
			1,
			"head",
			"xbutton1",
			"touch",
		]);
	});

	it("dispatches onGhostMouseClickEx for single and double click", () => {
		mockAppEvents.onGhostMouseClickEx(
			120,
			85,
			dummyRect,
			"middle",
			"mouse",
			0,
			false,
		);
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith(
			"OnMouseClickEx",
			[120, 85, 0, 0, "head", "middle", "mouse"],
		);

		mockAppEvents.onGhostMouseClickEx(
			120,
			85,
			dummyRect,
			"xbutton2",
			"mouse",
			1,
			true,
		);
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith(
			"OnMouseDoubleClickEx",
			[120, 85, 0, 1, "head", "xbutton2", "mouse"],
		);
	});

	it("dispatches onGhostMultipleClick for standard and extended multiple clicks", () => {
		mockAppEvents.onGhostMultipleClick(
			120,
			85,
			dummyRect,
			4,
			0,
			"mouse",
			0,
			false,
		);
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith(
			"OnMouseMultipleClick",
			[120, 85, 0, 0, "head", 0, "mouse", 4],
		);

		mockAppEvents.onGhostMultipleClick(
			120,
			85,
			dummyRect,
			3,
			"middle",
			"touch",
			1,
			true,
		);
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith(
			"OnMouseMultipleClickEx",
			[120, 85, 0, 1, "head", "middle", "touch", 3],
		);
	});

	it("dispatches onGhostGesture with start/end coordinates and direction", () => {
		mockAppEvents.onGhostGesture(
			100,
			150,
			"bust",
			200,
			50,
			"head",
			"right_up",
			0,
		);
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith(
			"OnMouseGesture",
			[0, "200\x0150", "head", "100\x01150", "bust", "right_up", 45],
		);
	});

	it("suppresses events during timeCritical playback", () => {
		mockAppEvents.sakuraPlayer.timeCritical = true;
		mockAppEvents.sakuraPlayer.isPlaying = true;

		mockAppEvents.onGhostMouseEnter(120, 85, dummyRect, 0);
		mockAppEvents.onGhostMouseLeave(120, 85, dummyRect, 0);
		mockAppEvents.onGhostMouseEx("down", 120, 85, dummyRect);
		mockAppEvents.onGhostMouseClickEx(120, 85, dummyRect);
		mockAppEvents.onGhostMultipleClick(120, 85, dummyRect);
		mockAppEvents.onGhostGesture(10, 10, "", 20, 20, "", "up");

		expect(mockController.sendShioriEvent).not.toHaveBeenCalled();
	});

	it("falls back from OnMouseMultipleClick / Ex by parity on 204", async () => {
		mockController.sendShioriEvent.mockResolvedValue({ status: 204 });

		// Odd count (3): OnMouseMultipleClick -> OnMouseClick
		await mockAppEvents.onGhostMultipleClick(
			120,
			85,
			dummyRect,
			3,
			0,
			"mouse",
			0,
			false,
		);
		expect(mockController.sendShioriEvent.mock.calls.map((c) => c[0])).toEqual([
			"OnMouseMultipleClick",
			"OnMouseClick",
		]);

		// Even count (4): OnMouseMultipleClick -> OnMouseDoubleClick -> OnMouseClick
		mockController.sendShioriEvent.mockClear();
		await mockAppEvents.onGhostMultipleClick(
			120,
			85,
			dummyRect,
			4,
			0,
			"mouse",
			0,
			false,
		);
		expect(mockController.sendShioriEvent.mock.calls.map((c) => c[0])).toEqual([
			"OnMouseMultipleClick",
			"OnMouseDoubleClick",
			"OnMouseClick",
		]);

		// Odd count (3) Ex: OnMouseMultipleClickEx -> OnMouseClickEx
		mockController.sendShioriEvent.mockClear();
		await mockAppEvents.onGhostMultipleClick(
			120,
			85,
			dummyRect,
			3,
			"middle",
			"mouse",
			1,
			true,
		);
		expect(mockController.sendShioriEvent.mock.calls.map((c) => c[0])).toEqual([
			"OnMouseMultipleClickEx",
			"OnMouseClickEx",
		]);

		// Even count (4) Ex: OnMouseMultipleClickEx -> OnMouseDoubleClickEx -> OnMouseClickEx
		mockController.sendShioriEvent.mockClear();
		await mockAppEvents.onGhostMultipleClick(
			120,
			85,
			dummyRect,
			4,
			"middle",
			"mouse",
			1,
			true,
		);
		expect(mockController.sendShioriEvent.mock.calls.map((c) => c[0])).toEqual([
			"OnMouseMultipleClickEx",
			"OnMouseDoubleClickEx",
			"OnMouseClickEx",
		]);
	});

	it("falls back from middle OnMouseClickEx to legacy OnMouseClick (Ref5=2) on 204", async () => {
		mockController.sendShioriEvent.mockResolvedValue({ status: 204 });

		await mockAppEvents.onGhostMouseClickEx(
			120,
			85,
			dummyRect,
			"middle",
			"touch",
			0,
			false,
		);
		expect(mockController.sendShioriEvent.mock.calls).toEqual([
			["OnMouseClickEx", [120, 85, 0, 0, "head", "middle", "touch"]],
			["OnMouseClick", [120, 85, 0, 0, "head", 2, "touch"]],
		]);
	});

	it("dispatches Reference5 and Reference6 on wheel, hover, move, drag, and right-click", () => {
		mockAppEvents.onGhostWheel(120, 85, dummyRect, -120, 0, "mouse");
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith(
			"OnMouseWheel",
			[120, 85, -120, 0, "head", 0, "mouse"],
		);

		mockAppEvents.onGhostHover(120, 85, dummyRect, 0, "pen");
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith(
			"OnMouseHover",
			[120, 85, 0, 0, "head", 0, "pen"],
		);

		mockAppEvents.onGhostStroke(120, 85, dummyRect, 0, "touch");
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith("OnMouseMove", [
			120,
			85,
			0,
			0,
			"head",
			0,
			"touch",
		]);

		mockAppEvents.onGhostDragStart(120, 85, dummyRect, 0, 1, "mouse");
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith(
			"OnMouseDragStart",
			[120, 85, 0, 0, "head", 1, "mouse"],
		);

		mockAppEvents.onGhostDragEnd(120, 85, dummyRect, 0, 1, "mouse");
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith(
			"OnMouseDragEnd",
			[120, 85, 0, 0, "head", 1, "mouse"],
		);

		mockAppEvents.onGhostClick(120, 85, dummyRect, 0, "single", "mouse", 1);
		expect(mockController.sendShioriEvent).toHaveBeenCalledWith(
			"OnMouseClick",
			[120, 85, 0, 0, "head", 1, "mouse"],
		);
	});

	it("falls back touch up/down OnMouseGesture 204 to OnMouseWheel", async () => {
		mockController.sendShioriEvent.mockResolvedValue({ status: 204 });

		await mockAppEvents.onGhostGesture(
			100,
			150,
			"bust",
			100,
			80,
			"head",
			"up",
			0,
			90,
			"touch",
		);
		expect(mockController.sendShioriEvent).toHaveBeenNthCalledWith(
			1,
			"OnMouseGesture",
			[0, "100\x0180", "head", "100\x01150", "bust", "up", 90],
		);
		expect(mockController.sendShioriEvent).toHaveBeenNthCalledWith(
			2,
			"OnMouseWheel",
			[100, 80, 70, 0, "head", 0, "touch"],
		);
	});

	it("suppresses OnMouseDragStart and OnMouseDragEnd during passivemode", () => {
		(
			mockAppEvents.sakuraPlayer as { is_passivemode?: boolean }
		).is_passivemode = true;

		mockAppEvents.onGhostDragStart(120, 85, dummyRect, 0, 0, "mouse");
		mockAppEvents.onGhostDragEnd(120, 85, dummyRect, 0, 0, "mouse");

		expect(mockController.sendShioriEvent).not.toHaveBeenCalled();
	});
});
