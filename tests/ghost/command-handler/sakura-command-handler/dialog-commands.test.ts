import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { SakuraCommandHandler } from "../../../../ui/ts/ghost/sakura-command-handler.js";
import {
	createMockApp,
	createMockPlayer,
	type MockCommandEvent,
	setupMockDom,
} from "./helpers.js";

setupMockDom();

describe("SakuraCommandHandler - Dialog Commands", () => {
	it("handles open and close commands for extended modal dialogs", async () => {
		const eventsSent: MockCommandEvent[] = [];
		const mockApp = createMockApp(eventsSent);
		const player = createMockPlayer(mockApp);
		const handler = new SakuraCommandHandler(player);

		// 12. open passwordinput, textareabox, sliderinput & close dialogs
		await handler.runCommand([
			"open",
			"passwordinput",
			"PassID",
			"--timeout=100",
			"--text=secret",
		]);
		assert.ok(eventsSent.some((e) => e.ev === "openPasswordInput"));

		await handler.runCommand([
			"open",
			"textareabox",
			"TextAreaID",
			"--timeout=100",
			"--text=multiline",
		]);
		assert.ok(eventsSent.some((e) => e.ev === "openTextAreaBox"));

		await handler.runCommand([
			"open",
			"sliderinput",
			"SliderID",
			"--timeout=100",
			"--min=0",
			"--max=100",
			"--default=50",
		]);
		assert.ok(eventsSent.some((e) => e.ev === "openSliderInput"));

		// Targeted close commands
		await handler.runCommand(["close", "inputbox", "PassID"]);
		assert.ok(
			eventsSent.some((e) => e.ev === "closeInputBox" && e.id === "PassID"),
		);

		await handler.runCommand(["close", "textareabox", "TextAreaID"]);
		assert.ok(
			eventsSent.some(
				(e) => e.ev === "closeTextAreaBox" && e.id === "TextAreaID",
			),
		);

		await handler.runCommand(["close", "dialog", "SliderID"]);
		assert.ok(
			eventsSent.some((e) => e.ev === "closeDialog" && e.id === "SliderID"),
		);
	});

	it("delegates inputbox, sliderinput, teachbox, communicatebox, and system dialog to balloon window in multi-window mode", async () => {
		const origWindow = globalThis.window;
		const origDoc = globalThis.document;
		const origTauri = (globalThis as { __TAURI_INTERNALS__?: unknown })
			.__TAURI_INTERNALS__;
		const origLocation = globalThis.location;

		const tauriCalls: Array<{ cmd: string; args: Record<string, unknown> }> =
			[];
		const shioriEvents: Array<{ ev: string; args: unknown[] }> = [];

		globalThis.window = globalThis as unknown as Window & typeof globalThis;
		Object.defineProperty(globalThis, "location", {
			configurable: true,
			value: { search: "", protocol: "http:", hostname: "localhost" },
		});
		globalThis.document = {
			getElementById: () => null,
			querySelectorAll: () => [],
		} as unknown as Document;
		(globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {
			invoke: async (cmd: string, args?: unknown) => {
				tauriCalls.push({ cmd, args: (args ?? {}) as Record<string, unknown> });
				return null;
			},
			transformCallback: () => 0,
		};

		try {
			const { SakuraCommandHandler } = await import(
				"../../../../ui/ts/ghost/sakura-command-handler.js"
			);
			const handler = new SakuraCommandHandler({
				app: {
					elements: {},
					ghostController: {
						sendShioriEvent: async (ev: string, args: unknown[] = []) => {
							shioriEvents.push({ ev, args });
						},
					},
				},
				currentScope: 0,
			} as never);

			await handler.runCommand(["open", "inputbox", "OnUser", "5000", "def"]);
			await handler.runCommand(["open", "sliderinput", "Slider1", "--min=0"]);
			await handler.runCommand(["open", "teachbox", "--text=hello"]);
			await handler.runCommand(["open", "communicatebox", "initial"]);
			await handler.runCommand(["open", "dialog", "color"]);
			await handler.runCommand(["close", "inputbox", "OnUser"]);

			const inputboxOpenMethods = tauriCalls
				.filter((c) => c.cmd === "show_inputbox_window")
				.map(
					(c) => (c.args.payload as { method?: string } | undefined)?.method,
				);
			const inputboxCloseMethods = tauriCalls
				.filter(
					(c) =>
						c.cmd === "plugin:event|emit" &&
						c.args.event === "inputbox-command",
				)
				.map(
					(c) => (c.args.payload as { method?: string } | undefined)?.method,
				);
			const balloonDialogMethods = tauriCalls
				.filter(
					(c) =>
						c.cmd === "plugin:event|emit" &&
						c.args.event === "balloon-dialog-command-0",
				)
				.map(
					(c) => (c.args.payload as { method?: string } | undefined)?.method,
				);

			assert.deepEqual(inputboxOpenMethods, [
				"openInputBox",
				"openSliderInput",
				"openTeachBox",
				"openCommunicateBox",
			]);
			assert.deepEqual(inputboxCloseMethods, ["closeInputBox"]);
			assert.ok(tauriCalls.some((c) => c.cmd === "show_balloon_window"));
			assert.deepEqual(balloonDialogMethods, ["openSystemDialog"]);
			assert.ok(shioriEvents.some((e) => e.ev === "OnTeachStart"));
		} finally {
			globalThis.window = origWindow;
			globalThis.document = origDoc;
			(globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ =
				origTauri;
			Object.defineProperty(globalThis, "location", {
				configurable: true,
				value: origLocation,
			});
		}
	});
});
