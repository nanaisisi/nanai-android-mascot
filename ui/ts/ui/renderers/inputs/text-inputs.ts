/**
 * @file text-inputs.js
 * @brief inputbox, passwordinput, textareabox の表示・制御処理
 */

import type {
	ActiveDialogBox,
	ModalDialogControllerContext,
} from "../modal-dialog-ui.js";
import {
	applyBalloonInputStyle,
	attachFocusScroll,
	createBalloonButton,
	isImeComposing,
} from "./input-helpers.js";

export function openInputBox(
	this: ModalDialogControllerContext,
	params: readonly unknown[] | string = [],
	scope?: number,
	isPassword = false,
): HTMLDivElement | null {
	const opts = this.parseBoxOptions(params);
	const effectiveIsPassword = Boolean(isPassword || opts.isPassword);
	this.closeInputBox(opts.id);
	const balloon = this.getBalloonContainer(scope);
	if (!balloon) return null;

	const form = document.createElement("div");
	form.className = effectiveIsPassword
		? "balloon-inputbox-form balloon-passwordinput-form"
		: "balloon-inputbox-form";
	form.style.marginTop = "0.5rem";
	form.style.display = "flex";
	form.style.gap = "0.25rem";

	const input = document.createElement("input");
	input.type = effectiveIsPassword ? "password" : "text";
	input.className = "balloon-input";
	input.value = opts.defaultText;
	input.placeholder = opts.placeholder;
	if (opts.limit > 0) input.maxLength = opts.limit;
	if (effectiveIsPassword) {
		input.autocomplete = "off";
		input.spellcheck = false;
		input.setAttribute?.("autocapitalize", "off");
		input.setAttribute?.("autocorrect", "off");
	}
	input.style.flex = "1";
	applyBalloonInputStyle(input);
	attachFocusScroll(input, form);

	let toggleBtn: HTMLButtonElement | null = null;
	if (effectiveIsPassword) {
		toggleBtn = createBalloonButton("表示", "balloon-password-toggle-btn");
		toggleBtn.type = "button";
		toggleBtn.setAttribute?.("aria-label", "パスワードを表示");
		toggleBtn.setAttribute?.("aria-pressed", "false");
	}
	const submitBtn = createBalloonButton("OK", "balloon-ok-btn");
	const cancelBtn = createBalloonButton("キャンセル", "balloon-cancel-btn");

	let timer: ReturnType<typeof setTimeout> | null = null;
	const boxKey = `inputbox:${opts.id}`;
	let dataListEl: HTMLDataListElement | null = null;

	const resetPasswordMask = () => {
		if (!effectiveIsPassword) return;
		input.type = "password";
		if (toggleBtn) {
			toggleBtn.textContent = "表示";
			toggleBtn.setAttribute?.("aria-label", "パスワードを表示");
			toggleBtn.setAttribute?.("aria-pressed", "false");
		}
	};

	const cleanup = (force = false) => {
		if (timer) {
			clearTimeout(timer);
			timer = null;
		}
		if (dataListEl) {
			dataListEl.remove?.();
			dataListEl = null;
		}
		resetPasswordMask();
		if (force || !opts.noClose) {
			form.remove();
			this.activeBoxes.delete(boxKey);
			if (this.activeBoxes.get("inputbox")?.form === form) {
				this.activeBoxes.delete("inputbox");
			}
		} else if (!opts.noClear) {
			input.value = "";
		}
	};

	const playResponseScript = async (res: unknown) => {
		const obj = res as
			| { value?: unknown; headers?: { value?: unknown } }
			| string
			| null
			| undefined;
		const rawScript =
			typeof obj === "string"
				? obj
				: typeof obj?.value === "string"
					? obj.value
					: typeof obj?.headers?.value === "string"
						? obj.headers.value
						: "";
		if (rawScript.trim().length > 0) {
			const playable = this.app as unknown as {
				playSakuraScript?: (script: string) => unknown;
			};
			await Promise.resolve(playable?.playSakuraScript?.(rawScript));
		}
	};

	const submit = async () => {
		const val = input.value;
		cleanup();
		const res = opts.id.startsWith("On")
			? await this.app?.ghostController?.sendShioriEvent?.(opts.id, [
					val,
					"",
					...opts.references,
				])
			: await this.app?.ghostController?.sendShioriEvent?.("OnUserInput", [
					opts.id,
					val,
					"",
					...opts.references,
				]);
		await playResponseScript(res);
	};

	const cancel = async (reason = "close") => {
		cleanup(true);
		const res = await this.app?.ghostController?.sendShioriEvent?.(
			"OnUserInputCancel",
			[opts.id, reason, "", ...opts.references],
		);
		await playResponseScript(res);
	};

	if (toggleBtn) {
		toggleBtn.addEventListener("click", (e) => {
			e.stopPropagation();
			const showing = input.type === "text";
			input.type = showing ? "password" : "text";
			toggleBtn.textContent = showing ? "表示" : "隠す";
			toggleBtn.setAttribute?.(
				"aria-label",
				showing ? "パスワードを表示" : "パスワードを隠す",
			);
			toggleBtn.setAttribute?.("aria-pressed", showing ? "false" : "true");
			input.focus?.();
		});
	}

	submitBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		submit();
	});

	cancelBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		cancel("close");
	});

	input.addEventListener("keydown", (e) => {
		if (e.key === "Enter" && !isImeComposing(e)) {
			e.stopPropagation();
			submit();
		} else if (e.key === "Escape") {
			e.stopPropagation();
			cancel("close");
		}
	});

	form.appendChild(input);
	form.appendChild(submitBtn);
	if (toggleBtn) form.appendChild(toggleBtn);
	form.appendChild(cancelBtn);
	balloon.appendChild(form);
	setTimeout(() => input.focus?.(), 50);

	if (!effectiveIsPassword) {
		this.attachAutocomplete(input, "inputbox", opts.id, form).then((dl) => {
			dataListEl = dl;
		});
	}

	if (opts.timeoutMs > 0) {
		timer = setTimeout(() => {
			cancel("timeout");
		}, opts.timeoutMs);
	}

	const boxEntry: ActiveDialogBox = {
		id: opts.id,
		type: effectiveIsPassword ? "passwordinput" : "inputbox",
		form,
		cleanup: () => cleanup(true),
	};
	this.activeBoxes.set(boxKey, boxEntry);
	this.activeBoxes.set("inputbox", boxEntry);
	return form;
}

export function openPasswordInput(
	this: ModalDialogControllerContext,
	params: readonly unknown[] | string = [],
	scope?: number,
): HTMLDivElement | null {
	return this.openInputBox(params, scope, true);
}

export function closeInputBox(
	this: ModalDialogControllerContext,
	id?: string,
	_currentScope?: number,
	notifyCancel?: boolean,
) {
	const emitCancel = (boxId: string) => {
		if (!notifyCancel) return;
		this.app?.ghostController?.sendShioriEvent?.("OnUserInputCancel", [
			boxId,
			"close",
			"",
		]);
	};

	if (!id || id === "__SYSTEM_ALL_INPUT__") {
		const closedIds = new Set<string>();
		for (const [key, box] of Array.from(this.activeBoxes.entries())) {
			if (
				key === "inputbox" ||
				key.startsWith("inputbox:") ||
				box.type === "inputbox" ||
				box.type === "passwordinput" ||
				box.type === "sliderinput" ||
				box.type === "dateinput" ||
				box.type === "timeinput" ||
				box.type === "ipinput"
			) {
				if (box.id) closedIds.add(box.id);
				box.cleanup();
				this.activeBoxes.delete(key);
			}
		}
		for (const closedId of closedIds) {
			emitCancel(closedId);
		}
		return;
	}

	const targetKey = `inputbox:${id}`;
	const existing = this.activeBoxes.get(targetKey);
	if (existing) {
		existing.cleanup();
		this.activeBoxes.delete(targetKey);
		emitCancel(existing.id || id);
	} else {
		const fallback = this.activeBoxes.get("inputbox");
		if (fallback && fallback.id === id) {
			fallback.cleanup();
			this.activeBoxes.delete("inputbox");
			emitCancel(fallback.id || id);
		}
	}
}

export function openTextAreaBox(
	this: ModalDialogControllerContext,
	params: readonly unknown[] | string = [],
	scope?: number,
): HTMLDivElement | null {
	const opts = this.parseBoxOptions(params);
	this.closeTextAreaBox(opts.id);
	const balloon = this.getBalloonContainer(scope);
	if (!balloon) return null;

	const form = document.createElement("div");
	form.className = "balloon-inputbox-form balloon-textareabox-form";
	form.style.marginTop = "0.5rem";
	form.style.display = "flex";
	form.style.flexDirection = "column";
	form.style.gap = "0.25rem";

	const textarea = document.createElement("textarea");
	textarea.className = "balloon-input balloon-textarea";
	textarea.value = opts.defaultText
		.replace(/\\(1|u|n)/g, "\n")
		.replaceAll("\u0001", "\n");
	textarea.placeholder = opts.placeholder
		.replace(/\\(1|u|n)/g, "\n")
		.replaceAll("\u0001", "\n");
	if (opts.limit > 0) textarea.maxLength = opts.limit;
	textarea.rows = 3;
	textarea.style.width = "100%";
	textarea.style.boxSizing = "border-box";
	applyBalloonInputStyle(textarea);
	attachFocusScroll(textarea, form);

	const btnRow = document.createElement("div");
	btnRow.style.display = "flex";
	btnRow.style.justifyContent = "flex-end";
	btnRow.style.gap = "0.25rem";

	const submitBtn = createBalloonButton("OK", "balloon-ok-btn");
	const cancelBtn = createBalloonButton("キャンセル", "balloon-cancel-btn");

	let timer: ReturnType<typeof setTimeout> | null = null;
	const boxKey = `textareabox:${opts.id}`;

	const cleanup = (force = false) => {
		if (timer) {
			clearTimeout(timer);
			timer = null;
		}
		if (force || !opts.noClose) {
			form.remove();
			this.activeBoxes.delete(boxKey);
			if (this.activeBoxes.get("textareabox")?.form === form) {
				this.activeBoxes.delete("textareabox");
			}
		} else if (!opts.noClear) {
			textarea.value = "";
		}
	};

	const playResponseScript = async (res: unknown) => {
		const obj = res as
			| { value?: unknown; headers?: { value?: unknown } }
			| string
			| null
			| undefined;
		const rawScript =
			typeof obj === "string"
				? obj
				: typeof obj?.value === "string"
					? obj.value
					: typeof obj?.headers?.value === "string"
						? obj.headers.value
						: "";
		if (rawScript.trim().length > 0) {
			const playable = this.app as unknown as {
				playSakuraScript?: (script: string) => unknown;
			};
			await Promise.resolve(playable?.playSakuraScript?.(rawScript));
		}
	};

	const submit = async () => {
		const val = textarea.value.replace(/\r?\n/g, "\u0001");
		cleanup();
		const res = opts.id.startsWith("On")
			? await this.app?.ghostController?.sendShioriEvent?.(opts.id, [
					val,
					"",
					...opts.references,
				])
			: await this.app?.ghostController?.sendShioriEvent?.("OnTextAreaInput", [
					opts.id,
					val,
					"",
					...opts.references,
				]);
		await playResponseScript(res);
	};

	const cancel = async (reason = "close") => {
		const currentVal = textarea.value.replace(/\r?\n/g, "\u0001");
		cleanup(true);
		await this.app?.ghostController?.sendShioriEvent?.(
			"OnTextAreaInputCancel",
			[opts.id, reason, currentVal, ...opts.references],
		);
	};

	submitBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		submit();
	});

	cancelBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		cancel("close");
	});

	textarea.addEventListener("keydown", (e) => {
		if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !isImeComposing(e)) {
			e.stopPropagation();
			submit();
		} else if (e.key === "Escape") {
			e.stopPropagation();
			cancel("close");
		}
	});

	btnRow.appendChild(submitBtn);
	btnRow.appendChild(cancelBtn);
	form.appendChild(textarea);
	form.appendChild(btnRow);
	balloon.appendChild(form);
	setTimeout(() => textarea.focus?.(), 50);

	if (opts.timeoutMs > 0) {
		timer = setTimeout(() => {
			cancel("timeout");
		}, opts.timeoutMs);
	}

	const boxEntry: ActiveDialogBox = {
		id: opts.id,
		type: "textareabox",
		form,
		cleanup: () => cleanup(true),
	};
	this.activeBoxes.set(boxKey, boxEntry);
	this.activeBoxes.set("textareabox", boxEntry);
	return form;
}

export function closeTextAreaBox(
	this: ModalDialogControllerContext,
	id?: string,
	_currentScope?: number,
	notifyCancel?: boolean,
) {
	const emitCancel = (boxId: string) => {
		if (!notifyCancel) return;
		this.app?.ghostController?.sendShioriEvent?.("OnTextAreaInputCancel", [
			boxId,
			"close",
			"",
		]);
	};

	if (!id || id === "__SYSTEM_ALL_INPUT__") {
		const closedIds = new Set<string>();
		for (const [key, box] of Array.from(this.activeBoxes.entries())) {
			if (
				key === "textareabox" ||
				key.startsWith("textareabox:") ||
				box.type === "textareabox"
			) {
				if (box.id) closedIds.add(box.id);
				box.cleanup();
				this.activeBoxes.delete(key);
			}
		}
		for (const closedId of closedIds) {
			emitCancel(closedId);
		}
		return;
	}

	const targetKey = `textareabox:${id}`;
	const existing = this.activeBoxes.get(targetKey);
	if (existing) {
		existing.cleanup();
		this.activeBoxes.delete(targetKey);
		emitCancel(existing.id || id);
	} else {
		const fallback = this.activeBoxes.get("textareabox");
		if (fallback && fallback.id === id) {
			fallback.cleanup();
			this.activeBoxes.delete("textareabox");
			emitCancel(fallback.id || id);
		}
	}
}
