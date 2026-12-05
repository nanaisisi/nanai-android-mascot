import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseBoxOptions } from "../../../../ui/ts/ui/renderers/inputs/input-helpers.js";
import { ModalDialogController } from "../../../../ui/ts/ui/renderers/modal-dialog-controller.js";
import {
	asMockElement,
	createMockElement,
	type MockDialogElement,
	resetCreatedElements,
	setupMockDom,
} from "./helpers.js";

describe("Input Box Hardening & Edge Cases", () => {
	let app: Record<string, unknown>;
	let controller: ModalDialogController;
	let sentEvents: Array<{ name: string; args: unknown[] }>;
	let autocompleteResponse: unknown;

	beforeEach(() => {
		setupMockDom();
		resetCreatedElements();
		sentEvents = [];
		autocompleteResponse = null;
		const mockBalloon = createMockElement("div");

		app = {
			elements: {
				balloonText: mockBalloon,
				keroBalloonText: createMockElement("div"),
			},
			ghostController: {
				sendShioriEvent: async (name: string, args: unknown[] = []) => {
					sentEvents.push({ name, args });
					if (name === "inputbox.autocomplete") {
						return autocompleteResponse;
					}
					return null;
				},
				sendTeachInput: (val: string) => {
					sentEvents.push({ name: "sendTeachInput", args: [val] });
				},
				clearTeachHistory: () => {
					sentEvents.push({ name: "clearTeachHistory", args: [] });
				},
			},
		};

		controller = new ModalDialogController({ app });
	});

	it("parseBoxOptions handles string params and clamps negative timeout/limit", () => {
		const fromStr = parseBoxOptions("SingleId");
		expect(fromStr.id).toBe("SingleId");

		const clamped = parseBoxOptions(["BoxId", "--timeout=-500", "--limit=-10"]);
		expect(clamped.timeoutMs).toBe(0);
		expect(clamped.limit).toBe(0);
	});

	it("attachAutocomplete ignores plain object responses without string value/response", async () => {
		vi.useFakeTimers();
		autocompleteResponse = { status: 204 };
		const form = asMockElement(controller.openInputBox(["AutoObjTest"]));
		await vi.runAllTimersAsync();
		const datalist = form.children.find((c) => c.tagName === "DATALIST");
		expect(datalist).toBeUndefined();
		vi.useRealTimers();
	});

	it("guards Enter submit during IME composition across input boxes", async () => {
		// inputbox
		const form = asMockElement(
			controller.openInputBox(["ImeBox", "--text=あ"]),
		);
		const input = form.children.find(
			(c) => c.tagName === "INPUT",
		) as MockDialogElement;
		input._listeners?.keydown?.({
			key: "Enter",
			isComposing: true,
			stopPropagation() {},
		});
		input._listeners?.keydown?.({
			key: "Enter",
			keyCode: 229,
			stopPropagation() {},
		});
		expect(sentEvents.some((e) => e.name === "OnUserInput")).toBe(false);

		// textareabox
		const taForm = asMockElement(controller.openTextAreaBox(["ImeArea"]));
		const ta = taForm.children.find(
			(c) => c.tagName === "TEXTAREA",
		) as MockDialogElement;
		ta._listeners?.keydown?.({
			key: "Enter",
			ctrlKey: true,
			isComposing: true,
			stopPropagation() {},
		});
		expect(sentEvents.some((e) => e.name === "OnTextAreaInput")).toBe(false);

		// teachbox
		const teachForm = asMockElement(
			controller.openTeachBox([], { notifyStart: false }),
		);
		const teachInput = teachForm.children.find(
			(c) => c.tagName === "INPUT",
		) as MockDialogElement;
		teachInput._listeners?.keydown?.({
			key: "Enter",
			isComposing: true,
			stopPropagation() {},
		});
		expect(sentEvents.some((e) => e.name === "sendTeachInput")).toBe(false);

		// communicatebox
		const commForm = asMockElement(controller.openCommunicateBox(["hi"]));
		const commInput = commForm.children.find(
			(c) => c.tagName === "INPUT",
		) as MockDialogElement;
		commInput._listeners?.keydown?.({
			key: "Enter",
			isComposing: true,
			stopPropagation() {},
		});
		expect(sentEvents.some((e) => e.name === "OnCommunicate")).toBe(false);
	});

	it("supports Cancel button click on inputbox, textareabox, teachbox, and communicatebox", async () => {
		const form = asMockElement(controller.openInputBox(["CancelInput"]));
		const cancelBtn = form.children.filter((c) => c.tagName === "BUTTON")[1];
		cancelBtn.click();
		expect(
			sentEvents.some(
				(e) =>
					e.name === "OnUserInputCancel" &&
					e.args[0] === "CancelInput" &&
					e.args[1] === "close",
			),
		).toBe(true);

		sentEvents.length = 0;
		const taForm = asMockElement(controller.openTextAreaBox(["CancelArea"]));
		const btnRow = taForm.children.find(
			(c) => c.tagName === "DIV",
		) as MockDialogElement;
		const taCancelBtn = btnRow.children.filter(
			(c) => c.tagName === "BUTTON",
		)[1];
		taCancelBtn.click();
		expect(
			sentEvents.some(
				(e) =>
					e.name === "OnTextAreaInputCancel" &&
					e.args[0] === "CancelArea" &&
					e.args[1] === "close",
			),
		).toBe(true);

		sentEvents.length = 0;
		const teachForm = asMockElement(
			controller.openTeachBox([], { notifyStart: false }),
		);
		const teachCancelBtn = teachForm.children.filter(
			(c) => c.tagName === "BUTTON",
		)[1];
		teachCancelBtn.click();
		expect(sentEvents.some((e) => e.name === "OnTeachInputCancel")).toBe(true);

		sentEvents.length = 0;
		const commForm = asMockElement(controller.openCommunicateBox([]));
		const commCancelBtn = commForm.children.filter(
			(c) => c.tagName === "BUTTON",
		)[1];
		commCancelBtn.click();
		expect(sentEvents.some((e) => e.name === "OnCommunicateInputCancel")).toBe(
			true,
		);
	});

	it("closeInputBox and closeTextAreaBox send cancel events when notifyCancel is true", () => {
		controller.openInputBox(["CloseNotifyInput"]);
		controller.closeInputBox("CloseNotifyInput", 0, true);
		expect(
			sentEvents.some(
				(e) =>
					e.name === "OnUserInputCancel" &&
					e.args[0] === "CloseNotifyInput" &&
					e.args[1] === "close",
			),
		).toBe(true);

		sentEvents.length = 0;
		controller.openTextAreaBox(["CloseNotifyArea"]);
		controller.closeTextAreaBox("CloseNotifyArea", 0, true);
		expect(
			sentEvents.some(
				(e) =>
					e.name === "OnTextAreaInputCancel" &&
					e.args[0] === "CloseNotifyArea" &&
					e.args[1] === "close",
			),
		).toBe(true);
	});

	it("sliderinput normalizes inverted min/max and clamps out-of-range default", () => {
		const form = asMockElement(
			controller.openSliderInput(["SliderNorm", "--text=250,100,10"]),
		);
		const slider = form.children.find(
			(c) => c.tagName === "INPUT",
		) as MockDialogElement;
		expect(slider.min).toBe("10");
		expect(slider.max).toBe("100");
		expect(slider.value).toBe("100");
	});

	it("dateinput and timeinput clamp out-of-range initial values", () => {
		const dateForm = asMockElement(
			controller.openDateInput(["DateClamp", "--text=2026,15,40"]),
		);
		const dateInput = dateForm.children.find(
			(c) => c.tagName === "INPUT",
		) as MockDialogElement;
		expect(dateInput.value).toBe("2026-12-31");

		const timeForm = asMockElement(
			controller.openTimeInput(["TimeClamp", "--text=29,75,90"]),
		);
		const timeInput = timeForm.children.find(
			(c) => c.tagName === "INPUT",
		) as MockDialogElement;
		expect(timeInput.value).toBe("23:59:59");
	});

	it("ipinput supports blur clamping, 3-digit auto-advance, and paste", () => {
		const form = asMockElement(controller.openIpInput(["IpEnhance"]));
		const octets = form.children.filter((c) => c.tagName === "INPUT");

		octets[0].value = "999";
		octets[0]._listeners?.blur?.();
		expect(octets[0].value).toBe("255");

		let focusedIdx = -1;
		octets[1].focus = () => {
			focusedIdx = 1;
		};
		octets[0].value = "192";
		octets[0]._listeners?.input?.();
		expect(focusedIdx).toBe(1);

		let prevented = false;
		octets[0]._listeners?.paste?.({
			clipboardData: {
				getData: () => "10.20.300.40",
			},
			preventDefault() {
				prevented = true;
			},
		});
		expect(prevented).toBe(true);
		expect(octets.map((o) => o.value)).toEqual(["10", "20", "255", "40"]);
	});

	it("openTeachBox and openCommunicateBox parse options and positional text accurately", () => {
		const teachForm = asMockElement(
			controller.openTeachBox(
				[
					"teachbox",
					"--text=TeachVal",
					"--placeholder=Hint",
					"--limit=12",
					"--option=noclose,noclear",
				],
				{ notifyStart: false },
			),
		);
		const teachInput = teachForm.children.find(
			(c) => c.tagName === "INPUT",
		) as MockDialogElement;
		expect(teachInput.value).toBe("TeachVal");
		expect(teachInput.placeholder).toBe("Hint");
		expect(teachInput.maxLength).toBe(12);

		// noclose + noclear preserves value after submit
		teachForm.children.find((c) => c.tagName === "BUTTON")?.click();
		expect(controller.activeBoxes.has("teachbox")).toBe(true);
		expect(teachInput.value).toBe("TeachVal");

		const commForm = asMockElement(
			controller.openCommunicateBox(["helloWorld", "--timeout=150"]),
		);
		const commInput = commForm.children.find(
			(c) => c.tagName === "INPUT",
		) as MockDialogElement;
		expect(commInput.value).toBe("helloWorld");
	});

	it("openPasswordInput enforces security attributes, toggles visibility, resets mask on noclose submit, and skips autocomplete", async () => {
		const form = asMockElement(
			controller.openPasswordInput(["pwSecret", "--option=noclose"]),
		);
		expect(form.className).toContain("balloon-passwordinput-form");

		const input = form.children.find(
			(c) => c.tagName === "INPUT",
		) as MockDialogElement;
		expect(input.type).toBe("password");
		expect(input.autocomplete).toBe("off");
		expect(input.spellcheck).toBe(false);
		expect(input.getAttribute("autocapitalize")).toBe("off");
		expect(input.getAttribute("autocorrect")).toBe("off");

		const toggleBtn = form.children.find((c) =>
			c.className.includes("balloon-password-toggle-btn"),
		) as MockDialogElement;
		expect(toggleBtn).toBeTruthy();
		expect(toggleBtn.textContent).toBe("表示");
		expect(toggleBtn.getAttribute("aria-pressed")).toBe("false");

		toggleBtn.click();
		expect(input.type).toBe("text");
		expect(toggleBtn.textContent).toBe("隠す");
		expect(toggleBtn.getAttribute("aria-pressed")).toBe("true");

		input.value = "hunter2";
		const okBtn = form.children.find((c) =>
			c.className.includes("balloon-ok-btn"),
		) as MockDialogElement;
		okBtn.click();

		// noclose keeps the form open, clears the secret, and resets mask to password
		expect(input.value).toBe("");
		expect(input.type).toBe("password");
		expect(toggleBtn.textContent).toBe("表示");
		expect(toggleBtn.getAttribute("aria-pressed")).toBe("false");

		const autocompleteCall = sentEvents.find(
			(e) => e.name === "inputbox.autocomplete",
		);
		expect(autocompleteCall).toBeUndefined();

		const submitCall = sentEvents.find((e) => e.name === "OnUserInput");
		expect(submitCall?.args).toEqual(["pwSecret", "hunter2", ""]);
	});

	it("openInputBox honors --option=password and closes via closeInputBox", () => {
		const form = asMockElement(
			controller.openInputBox(["pwOpt", "0", "", "--option=password"]),
		);
		expect(form.className).toContain("balloon-passwordinput-form");
		const input = form.children.find(
			(c) => c.tagName === "INPUT",
		) as MockDialogElement;
		expect(input.type).toBe("password");
		expect(controller.activeBoxes.get("inputbox:pwOpt")?.type).toBe(
			"passwordinput",
		);

		controller.closeInputBox("pwOpt", undefined, true);
		expect(controller.activeBoxes.has("inputbox:pwOpt")).toBe(false);
		const cancelCall = sentEvents.find((e) => e.name === "OnUserInputCancel");
		expect(cancelCall?.args).toEqual(["pwOpt", "close", ""]);
	});
});
