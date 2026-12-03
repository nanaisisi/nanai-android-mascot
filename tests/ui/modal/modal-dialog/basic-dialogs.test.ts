import assert from "node:assert/strict";
import { test, vi } from "vitest";
import type { ModalDialogApp } from "../../../../ui/ts/ui/renderers/modal-dialog-ui.js";
import {
	type MockBalloonContainer,
	type MockDialogElement,
	resetCreatedElements,
	setupMockDom,
} from "./helpers.js";

setupMockDom();

const { ModalDialogController } = await import(
	"../../../../ui/ts/ui/renderers/modal-dialog-controller.js"
);

test("ModalDialogController covers inputbox, teachbox, communicatebox, and choices", async () => {
	vi.useFakeTimers();
	resetCreatedElements();

	const events: { ev: string; args?: unknown[]; val?: string }[] = [];
	const balloonText: MockBalloonContainer = {
		appendChild(child: MockDialogElement) {
			this.child = child;
		},
	};
	const keroBalloonText: MockBalloonContainer = {
		appendChild(child: MockDialogElement) {
			this.child = child;
		},
	};
	const mockApp = {
		ghostController: {
			sendShioriEvent: async (ev: string, args: unknown[] = []) => {
				events.push({ ev, args });
			},
			sendTeachInput: (val: string) => {
				events.push({ ev: "TeachInput", val });
			},
			clearTeachHistory: () => {
				events.push({ ev: "clearTeachHistory" });
			},
		},
		elements: {
			balloonText: balloonText as unknown as HTMLElement,
			keroBalloonText: keroBalloonText as unknown as HTMLElement,
		},
	} as unknown as ModalDialogApp;

	const controller = new ModalDialogController({ app: mockApp });

	// 1. inputbox - open, submit via OK button
	events.length = 0;
	controller.openInputBox([
		"OnMyInput",
		"--text=hello",
		"--placeholder=type here",
		"--limit=20",
		"--reference=ref1",
		"--option=noclose,noclear",
	]);
	assert.ok(balloonText.child);
	const inputForm = balloonText.child;
	const inputEl = inputForm.children.find(
		(c) => c.tagName === "INPUT",
	) as MockDialogElement;
	assert.equal(inputEl.value, "hello");
	assert.equal(inputEl.placeholder, "type here");
	assert.equal(inputEl.maxLength, 20);

	const okBtn = inputForm.children.find(
		(c) => c.tagName === "BUTTON",
	) as MockDialogElement;
	okBtn.click();
	await vi.runAllTimersAsync();
	assert.ok(
		events.some((e) => e.ev === "OnMyInput" && e.args?.[0] === "hello"),
	);

	// 2. inputbox - Enter key with default UserInput and timeout
	events.length = 0;
	controller.openInputBox(["MyId", "5000", "defaultVal"]);
	const inputForm2 = balloonText.child as MockDialogElement;
	const inputEl2 = inputForm2.children.find(
		(c) => c.tagName === "INPUT",
	) as MockDialogElement;
	inputEl2.value = "typedVal";
	inputEl2._listeners?.keydown?.({ key: "Enter", stopPropagation() {} });
	await vi.runAllTimersAsync();
	assert.ok(
		events.some((e) => e.ev === "OnUserInput" && e.args?.[1] === "typedVal"),
	);

	// 3. inputbox - Escape key cancels
	events.length = 0;
	controller.openInputBox(["MyId2", "--timeout=1000"]);
	const inputForm3 = balloonText.child as MockDialogElement;
	const inputEl3 = inputForm3.children.find(
		(c) => c.tagName === "INPUT",
	) as MockDialogElement;
	inputEl3._listeners?.keydown?.({ key: "Escape", stopPropagation() {} });
	await vi.runAllTimersAsync();
	assert.ok(events.some((e) => e.ev === "OnUserInputCancel"));

	// 4. inputbox - Timeout triggers cancel
	events.length = 0;
	controller.openInputBox(["MyId3", "--timeout=300"]);
	await vi.advanceTimersByTimeAsync(350);
	assert.ok(events.some((e) => e.ev === "OnUserInputCancel"));

	// 5. inputbox - closeInputBox explicitly
	controller.openInputBox(["MyId4"]);
	assert.equal(controller.activeBoxes.has("inputbox:MyId4"), true);
	controller.closeInputBox("MyId4");
	assert.equal(controller.activeBoxes.has("inputbox:MyId4"), false);

	// 6. teachbox - open, submit, and escape cancel
	events.length = 0;
	controller.openTeachBox(["teachbox", "--text=learnThis"], {
		notifyStart: true,
		scope: 1,
	});
	assert.ok(events.some((e) => e.ev === "OnTeachStart"));
	assert.ok(keroBalloonText.child);

	const teachForm = keroBalloonText.child;
	const teachBtn = teachForm.children.find(
		(c) => c.tagName === "BUTTON",
	) as MockDialogElement;
	teachBtn.click();
	await vi.runAllTimersAsync();
	assert.ok(events.some((e) => e.ev === "TeachInput" && e.val === "learnThis"));

	// teachbox escape
	events.length = 0;
	controller.openTeachBox([], { notifyStart: false });
	const teachForm2 = balloonText.child as MockDialogElement;
	const teachInput2 = teachForm2.children.find(
		(c) => c.tagName === "INPUT",
	) as MockDialogElement;
	teachInput2._listeners?.keydown?.({ key: "Escape", stopPropagation() {} });
	await vi.runAllTimersAsync();
	assert.ok(events.some((e) => e.ev === "OnTeachInputCancel"));
	assert.ok(events.some((e) => e.ev === "clearTeachHistory"));

	controller.closeTeachBox();

	// 7. communicatebox - open, submit via OK, Escape cancel, and timeout
	events.length = 0;
	controller.openCommunicateBox([
		"helloGhost",
		"--placeholder=Ask me",
		"--limit=50",
		"--reference=extra",
	]);
	const commForm = balloonText.child as MockDialogElement;
	const commBtn = commForm.children.find(
		(c) => c.tagName === "BUTTON",
	) as MockDialogElement;
	commBtn.click();
	await vi.runAllTimersAsync();
	assert.ok(
		events.some((e) => e.ev === "OnCommunicate" && e.args?.[0] === "user"),
	);

	// communicatebox timeout & cancel
	events.length = 0;
	controller.openCommunicateBox(["--timeout=200"]);
	await vi.advanceTimersByTimeAsync(250);
	assert.ok(events.some((e) => e.ev === "OnCommunicateInputCancel"));

	// communicatebox closeCommunicateBox with notifyCancel=true
	events.length = 0;
	controller.openCommunicateBox([]);
	controller.closeCommunicateBox(true);
	assert.ok(events.some((e) => e.ev === "OnCommunicateInputCancel"));

	// 8. Choices & choice timeout
	events.length = 0;
	let customSelected: { id: string; text: string } | null = null;
	const choiceBtn = controller.createChoiceButton({
		id: "c1",
		text: "Option 1",
		onSelect: (id: string, text: string) => {
			customSelected = { id, text };
		},
	});
	choiceBtn.click();
	assert.deepEqual(customSelected, { id: "c1", text: "Option 1" });

	// Choice button fallback to app.ghostController
	const choiceBtn2 = controller.createChoiceButton({
		id: "c2",
		text: "Option 2",
	});
	choiceBtn2.click();
	assert.ok(
		events.some((e) => e.ev === "OnChoiceSelect" && e.args?.[0] === "c2"),
	);

	// Choice timeout
	events.length = 0;
	controller.setChoiceTimeout(400);
	await vi.advanceTimersByTimeAsync(450);
	assert.ok(events.some((e) => e.ev === "OnChoiceTimeout"));

	// closeAll
	controller.openInputBox(["b1"]);
	controller.openTeachBox([]);
	controller.openCommunicateBox([]);
	controller.setChoiceTimeout(500);
	controller.closeAll();
	assert.equal(controller.activeBoxes.size, 0);
	assert.equal(controller.choiceTimeoutTimer, null);

	vi.useRealTimers();
});
