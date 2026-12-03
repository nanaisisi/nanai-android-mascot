/**
 * @file teachbox.ts
 * @brief \![open,teachbox] および \![close,teachbox] ハンドラ
 */

import { dispatchBalloonDialogCommand } from "./bridge.js";

export function openTeachBox(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
	params: string[] = [],
	options: { notifyStart?: boolean } = {},
) {
	const { notifyStart = true } = options;
	if (
		dispatchBalloonDialogCommand(handler, "openTeachBox", [
			params,
			handler.player?.currentScope,
			{ notifyStart: false },
		])
	) {
		if (notifyStart) {
			handler.app.ghostController
				?.sendShioriEvent("OnTeachStart")
				.catch(() => {});
		}
		return;
	}
	handler.closeTeachBox();
	if (handler.teachForm) return;

	if (notifyStart) {
		handler.app.ghostController
			?.sendShioriEvent("OnTeachStart")
			.catch(() => {});
	}

	let defaultText = "";
	for (const p of params.slice(1)) {
		if (typeof p === "string" && p.startsWith("--text=")) {
			defaultText = p.replace("--text=", "");
		}
	}

	const balloon =
		handler.player.currentScope === 1
			? handler.app.elements.keroBalloonText
			: handler.app.elements.balloonText;
	if (!balloon) return;

	const form = document.createElement("div");
	form.className = "balloon-inputbox-form";
	form.style.marginTop = "0.5rem";
	form.style.display = "flex";
	form.style.gap = "0.25rem";

	const input = document.createElement("input");
	input.type = "text";
	input.className = "balloon-input";
	input.value = defaultText;
	input.placeholder = "教えて";
	input.style.flex = "1";
	input.style.fontSize = "0.8rem";
	input.style.padding = "0.2rem 0.4rem";
	input.style.borderRadius = "0.25rem";
	input.style.border = "1px solid var(--balloon-border-color, #888)";
	input.style.background = "var(--balloon-bg, #fff)";
	input.style.color = "var(--balloon-text-color, #000)";

	const submitBtn = document.createElement("button");
	submitBtn.textContent = "OK";
	submitBtn.className = "balloon-choice-btn balloon-ok-btn";
	submitBtn.style.marginTop = "0";

	const cancelBtn = document.createElement("button");
	cancelBtn.textContent = "キャンセル";
	cancelBtn.className = "balloon-choice-btn balloon-cancel-btn";
	cancelBtn.style.marginTop = "0";

	handler.teachForm = form;

	const cleanup = () => {
		form.remove();
		handler.teachForm = null;
	};

	const submit = async () => {
		const val = input.value;
		cleanup();
		handler.app.ghostController?.sendTeachInput?.(val);
	};

	const cancel = async () => {
		cleanup();
		await handler.app.ghostController?.sendShioriEvent("OnTeachInputCancel", [
			"",
			"cancel",
		]);
		handler.app.ghostController?.clearTeachHistory?.();
	};

	submitBtn.addEventListener("click", (e: MouseEvent) => {
		e.stopPropagation();
		submit();
	});

	cancelBtn.addEventListener("click", (e: MouseEvent) => {
		e.stopPropagation();
		cancel();
	});

	input.addEventListener("keydown", (e: KeyboardEvent) => {
		if (e.key === "Enter") {
			e.stopPropagation();
			submit();
		} else if (e.key === "Escape") {
			e.stopPropagation();
			cancel();
		}
	});

	form.appendChild(input);
	form.appendChild(submitBtn);
	form.appendChild(cancelBtn);
	balloon.appendChild(form);
	setTimeout(() => input.focus(), 50);
}

export function closeTeachBox(
	handler: import("../../sakura-command-handler.js").SakuraCommandHandler,
) {
	if (
		dispatchBalloonDialogCommand(handler, "closeTeachBox", [], {
			ensureVisible: false,
		})
	) {
		return;
	}
	if (handler.teachForm) {
		handler.teachForm.remove();
		handler.teachForm = null;
	}
}
