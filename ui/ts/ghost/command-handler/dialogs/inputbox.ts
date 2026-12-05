/**
 * @file inputbox.ts
 * @brief \![open,inputbox] 等ハンドラ
 */

import { dispatchBalloonDialogCommand } from "./bridge.js";

export function openInputBox(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	params: string[],
	isPassword: boolean = false,
) {
	if (
		dispatchBalloonDialogCommand(
			handler,
			isPassword ? "openPasswordInput" : "openInputBox",
			isPassword
				? [params, handler.player?.currentScope]
				: [params, handler.player?.currentScope, false],
		)
	) {
		return;
	}
	if (isPassword && handler.app?.modalDialogController?.openPasswordInput) {
		return handler.app.modalDialogController.openPasswordInput(
			params,
			handler.player?.currentScope,
		);
	}
	if (handler.app?.modalDialogController?.openInputBox) {
		return handler.app.modalDialogController.openInputBox(
			params,
			handler.player?.currentScope,
			isPassword,
		);
	}

	const id = params[0] || "UserInput";
	let timeoutMs = 0;
	let defaultText = "";
	let placeholder = "";
	const references: string[] = [];

	for (let i = 1; i < params.length; i++) {
		const p = params[i] ?? "";
		if (typeof p !== "string") continue;
		if (p.startsWith("--timeout=")) {
			timeoutMs = Number.parseInt(p.replace("--timeout=", ""), 10) || 0;
		} else if (p.startsWith("--text=")) {
			defaultText = p.replace("--text=", "");
		} else if (p.startsWith("--placeholder=")) {
			placeholder = p.replace("--placeholder=", "");
		} else if (p.startsWith("--reference=")) {
			references.push(p.replace("--reference=", ""));
		} else if (i === 1 && !p.startsWith("--")) {
			timeoutMs = Number.parseInt(p, 10) || 0;
		} else if (i === 2 && !p.startsWith("--")) {
			defaultText = p;
		}
	}

	const balloon =
		handler.player?.currentScope === 1
			? handler.app?.elements?.keroBalloonText
			: handler.app?.elements?.balloonText;
	if (!balloon) return;

	const effectiveIsPassword =
		isPassword ||
		params.some(
			(p) =>
				typeof p === "string" &&
				(p === "--password" ||
					(p.startsWith("--option=") && p.toLowerCase().includes("password"))),
		);
	const form = document.createElement("div");
	form.className = effectiveIsPassword
		? "balloon-inputbox-form balloon-passwordinput-form"
		: "balloon-inputbox-form";
	form.style.marginTop = "0.5rem";
	form.style.display = "flex";
	form.style.gap = "4px";

	const input = document.createElement("input");
	input.type = effectiveIsPassword ? "password" : "text";
	if (effectiveIsPassword) {
		input.autocomplete = "off";
		input.spellcheck = false;
	}
	input.value = defaultText;
	input.placeholder = placeholder;
	input.style.flex = "1";
	input.style.padding = "2px 4px";

	const submitBtn = document.createElement("button");
	submitBtn.textContent = "OK";
	submitBtn.className = "balloon-choice-btn balloon-ok-btn";
	submitBtn.style.padding = "2px 8px";

	const cancelBtn = document.createElement("button");
	cancelBtn.textContent = "キャンセル";
	cancelBtn.className = "balloon-choice-btn balloon-cancel-btn";
	cancelBtn.style.padding = "2px 8px";

	let timer: ReturnType<typeof setTimeout> | null = null;

	const cancel = (reason: string = "cancel") => {
		if (timer) clearTimeout(timer);
		form.remove();
		handler.app.ghostController?.sendShioriEvent(`${id}Cancel`, [reason]);
		handler.app.ghostController?.sendShioriEvent("OnSystemDialogCancel", [
			id,
			reason,
		]);
	};

	const submit = () => {
		if (timer) clearTimeout(timer);
		const val = input.value;
		form.remove();
		handler.app.ghostController?.sendShioriEvent(id, [val, ...references]);
		handler.app.ghostController?.sendShioriEvent("OnUserInput", [
			id,
			val,
			...references,
		]);
		handler.app.ghostController?.sendShioriEvent("OnSystemDialog", [id, val]);
	};

	submitBtn.addEventListener("click", () => submit());
	cancelBtn.addEventListener("click", () => cancel());
	input.addEventListener("keydown", (e: KeyboardEvent) => {
		if (e.key === "Enter") {
			submit();
		} else if (e.key === "Escape") {
			cancel("escape");
		}
	});

	form.appendChild(input);
	form.appendChild(submitBtn);
	form.appendChild(cancelBtn);
	balloon.appendChild(form);
	setTimeout(() => input.focus?.(), 50);

	if (timeoutMs > 0) {
		timer = setTimeout(() => {
			cancel("timeout");
		}, timeoutMs);
	}
}

export function openPasswordInput(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	params: string[],
) {
	return openInputBox(handler, params, true);
}

export function openTextAreaBox(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	params: string[],
) {
	if (
		dispatchBalloonDialogCommand(handler, "openTextAreaBox", [
			params,
			handler.player?.currentScope,
		])
	) {
		return;
	}
	if (handler.app?.modalDialogController?.openTextAreaBox) {
		return handler.app.modalDialogController.openTextAreaBox(
			params,
			handler.player?.currentScope,
		);
	}
	return openInputBox(handler, params);
}

export function openSliderInput(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	params: string[],
) {
	if (
		dispatchBalloonDialogCommand(handler, "openSliderInput", [
			params,
			handler.player?.currentScope,
		])
	) {
		return;
	}
	if (handler.app?.modalDialogController?.openSliderInput) {
		return handler.app.modalDialogController.openSliderInput(
			params,
			handler.player?.currentScope,
		);
	}
	return openInputBox(handler, params);
}

export function openIpInput(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	params: string[],
) {
	if (
		dispatchBalloonDialogCommand(handler, "openIpInput", [
			params,
			handler.player?.currentScope,
		])
	) {
		return;
	}
	if (handler.app?.modalDialogController?.openIpInput) {
		return handler.app.modalDialogController.openIpInput(
			params,
			handler.player?.currentScope,
		);
	}
	return openInputBox(handler, params);
}

export function openDateInput(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	params: string[],
) {
	if (
		dispatchBalloonDialogCommand(handler, "openDateInput", [
			params,
			handler.player?.currentScope,
		])
	) {
		return;
	}
	if (handler.app?.modalDialogController?.openDateInput) {
		return handler.app.modalDialogController.openDateInput(
			params,
			handler.player?.currentScope,
		);
	}
	return openInputBox(handler, params);
}

export function openTimeInput(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	params: string[],
) {
	if (
		dispatchBalloonDialogCommand(handler, "openTimeInput", [
			params,
			handler.player?.currentScope,
		])
	) {
		return;
	}
	if (handler.app?.modalDialogController?.openTimeInput) {
		return handler.app.modalDialogController.openTimeInput(
			params,
			handler.player?.currentScope,
		);
	}
	return openInputBox(handler, params);
}

export function closeInputBox(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	paramsOrNotify: unknown = false,
) {
	let notifyCancel = false;
	let id: string | undefined;
	if (Array.isArray(paramsOrNotify)) {
		id = paramsOrNotify[0];
	} else {
		notifyCancel = Boolean(paramsOrNotify);
	}
	if (
		dispatchBalloonDialogCommand(
			handler,
			"closeInputBox",
			[id, handler.player?.currentScope, notifyCancel],
			{ ensureVisible: false },
		)
	) {
		return;
	}
	if (handler.app?.modalDialogController?.closeInputBox) {
		return handler.app.modalDialogController.closeInputBox(
			id,
			handler.player?.currentScope,
			notifyCancel,
		);
	}
	const forms = document.querySelectorAll?.(".balloon-inputbox-form") || [];
	for (const f of Array.from(forms)) {
		(f as Element).remove?.();
	}
}

export function closeTextAreaBox(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	paramsOrNotify: unknown = false,
) {
	const id = Array.isArray(paramsOrNotify) ? paramsOrNotify[0] : undefined;
	if (
		dispatchBalloonDialogCommand(
			handler,
			"closeTextAreaBox",
			[id, handler.player?.currentScope],
			{ ensureVisible: false },
		)
	) {
		return;
	}
	if (handler.app?.modalDialogController?.closeTextAreaBox) {
		return handler.app.modalDialogController.closeTextAreaBox(
			id,
			handler.player?.currentScope,
		);
	}
	closeInputBox(handler, paramsOrNotify);
}

export function closeDialog(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	paramsOrNotify: unknown = false,
) {
	const id = Array.isArray(paramsOrNotify) ? paramsOrNotify[0] : undefined;
	if (
		dispatchBalloonDialogCommand(
			handler,
			"closeDialog",
			[id, Boolean(paramsOrNotify)],
			{ ensureVisible: false },
		)
	) {
		return;
	}
	if (handler.app?.modalDialogController?.closeDialog) {
		return handler.app.modalDialogController.closeDialog(
			id,
			Boolean(paramsOrNotify),
		);
	}
	closeInputBox(handler, paramsOrNotify);
}
