import { waitForBalloonDialogDispatch } from "../dialogs/bridge.js";
import {
	closeCommunicateBox,
	openCommunicateBox,
} from "../dialogs/communicatebox.js";
import { handleOpenDialogCommand } from "../dialogs/dialog.js";
import {
	closeDialog,
	closeInputBox,
	closeTextAreaBox,
	openDateInput,
	openInputBox,
	openIpInput,
	openPasswordInput,
	openSliderInput,
	openTextAreaBox,
	openTimeInput,
} from "../dialogs/inputbox.js";
import { closeTeachBox, openTeachBox } from "../dialogs/teachbox.js";
import { registerCommandHandler } from "../registry.js";

export function registerDialogCommandHandlers() {
	const registerDialogHandler = (
		key: string,
		fn: (
			handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
			args: string[],
		) => unknown,
	) => {
		registerCommandHandler(key, async (handler, args) => {
			await fn(handler, args);
			await waitForBalloonDialogDispatch(handler.player?.currentScope ?? 0);
		});
	};

	registerDialogHandler("open:inputbox", (handler, args) => {
		openInputBox(handler, args.slice(2));
	});

	registerDialogHandler("open:passwordinput", (handler, args) => {
		openPasswordInput(handler, args.slice(2));
	});

	registerDialogHandler("open:textarea", (handler, args) => {
		openTextAreaBox(handler, args.slice(2));
	});
	registerDialogHandler("open:textareabox", (handler, args) => {
		openTextAreaBox(handler, args.slice(2));
	});

	registerDialogHandler("open:slider", (handler, args) => {
		openSliderInput(handler, args.slice(2));
	});
	registerDialogHandler("open:sliderinput", (handler, args) => {
		openSliderInput(handler, args.slice(2));
	});

	registerDialogHandler("open:ipinput", (handler, args) => {
		openIpInput(handler, args.slice(2));
	});

	registerDialogHandler("open:date", (handler, args) => {
		openDateInput(handler, args.slice(2));
	});
	registerDialogHandler("open:dateinput", (handler, args) => {
		openDateInput(handler, args.slice(2));
	});

	registerDialogHandler("open:time", (handler, args) => {
		openTimeInput(handler, args.slice(2));
	});
	registerDialogHandler("open:timeinput", (handler, args) => {
		openTimeInput(handler, args.slice(2));
	});

	registerDialogHandler("open:teachbox", (handler, args) => {
		openTeachBox(handler, args.slice(2));
	});

	registerDialogHandler("open:communicatebox", (handler, args) => {
		openCommunicateBox(handler, args.slice(2));
	});

	registerDialogHandler("close:inputbox", (handler, args) => {
		closeInputBox(handler, args.slice(2));
	});
	registerDialogHandler("close:passwordinput", (handler, args) => {
		closeInputBox(handler, args.slice(2));
	});
	registerDialogHandler("close:slider", (handler, args) => {
		closeInputBox(handler, args.slice(2));
	});
	registerDialogHandler("close:sliderinput", (handler, args) => {
		closeInputBox(handler, args.slice(2));
	});
	registerDialogHandler("close:date", (handler, args) => {
		closeInputBox(handler, args.slice(2));
	});
	registerDialogHandler("close:dateinput", (handler, args) => {
		closeInputBox(handler, args.slice(2));
	});
	registerDialogHandler("close:time", (handler, args) => {
		closeInputBox(handler, args.slice(2));
	});
	registerDialogHandler("close:timeinput", (handler, args) => {
		closeInputBox(handler, args.slice(2));
	});
	registerDialogHandler("close:ipinput", (handler, args) => {
		closeInputBox(handler, args.slice(2));
	});

	registerDialogHandler("close:textarea", (handler, args) => {
		closeTextAreaBox(handler, args.slice(2));
	});
	registerDialogHandler("close:textareabox", (handler, args) => {
		closeTextAreaBox(handler, args.slice(2));
	});

	registerDialogHandler("close:dialog", (handler, args) => {
		closeDialog(handler, args.slice(2));
	});

	registerDialogHandler("close:teachbox", (handler, _args) => {
		closeTeachBox(handler);
	});

	registerDialogHandler("close:communicatebox", (handler, _args) => {
		closeCommunicateBox(handler, true);
	});

	registerDialogHandler("open:dialog", async (handler, args) => {
		await handleOpenDialogCommand(handler, args);
	});
}
