/**
 * @file modal-dialog-communication.js
 * @brief teachbox および communicatebox の管理
 */

import {
	applyBalloonInputStyle,
	attachFocusScroll,
	createBalloonButton,
	isImeComposing,
	parseBoxFlags,
} from "./inputs/input-helpers.js";
import type { ModalDialogControllerContext } from "./modal-dialog-ui.js";

function parseCommunicationBoxParams(
	params: readonly unknown[],
	defaultId: string,
	leadingToken: string,
) {
	const normalized = params[0] === leadingToken ? params.slice(1) : [...params];
	const flags = parseBoxFlags([defaultId, ...normalized], defaultId);
	let defaultText = flags.defaultText;
	if (
		!flags.hasExplicitText &&
		normalized[0] &&
		typeof normalized[0] === "string" &&
		!normalized[0].startsWith("--")
	) {
		defaultText = normalized[0];
	}
	return {
		...flags,
		defaultText,
	};
}

export interface TeachBoxOptions {
	notifyStart?: boolean;
	scope?: number;
	title?: string;
}

export function openTeachBox(
	this: ModalDialogControllerContext,
	params: readonly unknown[] = [],
	options: TeachBoxOptions = {},
): HTMLDivElement | null {
	const { notifyStart = true, scope } = options;
	this.closeTeachBox(false);

	if (notifyStart) {
		this.app?.ghostController
			?.sendShioriEvent?.("OnTeachStart")
			?.catch?.(() => {});
	}

	const opts = parseCommunicationBoxParams(params, "Teach", "teachbox");
	const defaultText = opts.defaultText;

	const balloon = this.getBalloonContainer(scope);
	if (!balloon) return null;

	const form = document.createElement("div");
	form.className = "balloon-inputbox-form balloon-teachbox-form";
	form.style.marginTop = "0.5rem";
	form.style.display = "flex";
	form.style.gap = "0.25rem";

	const input = document.createElement("input");
	input.type = "text";
	input.className = "balloon-input";
	input.value = defaultText;
	input.placeholder = opts.placeholder || "教えて";
	if (opts.limit > 0) input.maxLength = opts.limit;
	input.style.flex = "1";
	applyBalloonInputStyle(input);
	attachFocusScroll(input, form);

	const submitBtn = createBalloonButton("OK", "balloon-ok-btn");
	const cancelBtn = createBalloonButton("キャンセル", "balloon-cancel-btn");

	let timer: ReturnType<typeof setTimeout> | null = null;
	let dataListEl: HTMLDataListElement | null = null;
	const cleanup = (force = false) => {
		if (timer) {
			clearTimeout(timer);
			timer = null;
		}
		if (dataListEl) {
			dataListEl.remove?.();
			dataListEl = null;
		}
		if (force || !opts.noClose) {
			form.remove();
			this.activeBoxes.delete("teachbox");
		} else if (!opts.noClear) {
			input.value = "";
		}
	};

	const submit = async () => {
		const val = input.value;
		cleanup();
		this.app?.ghostController?.sendTeachInput?.(val);
	};

	const cancel = async (reason = "cancel") => {
		cleanup(true);
		await this.app?.ghostController?.sendShioriEvent?.("OnTeachInputCancel", [
			"",
			reason,
			...opts.references,
		]);
		this.app?.ghostController?.clearTeachHistory?.();
	};

	submitBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		submit();
	});

	cancelBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		cancel("cancel");
	});

	input.addEventListener("keydown", (e) => {
		if (e.key === "Enter" && !isImeComposing(e)) {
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
	setTimeout(() => input.focus?.(), 50);

	this.attachAutocomplete(input, "teachbox", "", form).then((dl) => {
		dataListEl = dl;
	});

	if (opts.timeoutMs > 0) {
		timer = setTimeout(() => {
			cancel("timeout");
		}, opts.timeoutMs);
	}

	this.activeBoxes.set("teachbox", {
		type: "teachbox",
		form,
		cleanup: (force = true) => {
			cleanup(force);
		},
	});
	return form;
}

export function closeTeachBox(
	this: ModalDialogControllerContext,
	notifyCancel = false,
) {
	const existing = this.activeBoxes.get("teachbox");
	if (existing) {
		try {
			existing.cleanup();
		} catch {}
		this.activeBoxes.delete("teachbox");
		if (notifyCancel) {
			this.app?.ghostController?.sendShioriEvent?.("OnTeachInputCancel", [
				"",
				"close",
			]);
			this.app?.ghostController?.clearTeachHistory?.();
		}
	}
}

export function openCommunicateBox(
	this: ModalDialogControllerContext,
	params: readonly unknown[] = [],
	scope?: number,
): HTMLDivElement | null {
	this.closeCommunicateBox(false);
	const opts = parseCommunicationBoxParams(
		params,
		"Communicate",
		"communicatebox",
	);
	const balloon = this.getBalloonContainer(scope);
	if (!balloon) return null;

	const form = document.createElement("div");
	form.className = "balloon-inputbox-form balloon-communicatebox-form";
	form.style.marginTop = "0.5rem";
	form.style.display = "flex";
	form.style.gap = "0.25rem";

	const input = document.createElement("input");
	input.type = "text";
	input.className = "balloon-input";
	input.value = opts.defaultText;
	input.placeholder = opts.placeholder || "話しかける...";
	if (opts.limit > 0) input.maxLength = opts.limit;
	input.style.flex = "1";
	applyBalloonInputStyle(input, {
		background:
			"var(--communicatebox-background-color, var(--balloon-bg, #fff))",
		color: "var(--communicatebox-font-color, var(--balloon-text-color, #000))",
	});
	attachFocusScroll(input, form);

	const submitBtn = createBalloonButton("送信", "balloon-ok-btn");
	const cancelBtn = createBalloonButton("キャンセル", "balloon-cancel-btn");

	let timer: ReturnType<typeof setTimeout> | null = null;
	let dataListEl: HTMLDataListElement | null = null;
	const cleanup = (force = false) => {
		if (timer) {
			clearTimeout(timer);
			timer = null;
		}
		if (dataListEl) {
			dataListEl.remove?.();
			dataListEl = null;
		}
		if (force || !opts.noClose) {
			form.remove();
			this.activeBoxes.delete("communicatebox");
		} else if (!opts.noClear) {
			input.value = "";
		}
	};

	const submit = async () => {
		const val = input.value;
		cleanup();
		await this.app?.ghostController?.sendShioriEvent?.("OnCommunicate", [
			"user",
			val,
			...opts.references,
		]);
	};

	const cancel = async (reason = "cancel") => {
		if (timer) {
			clearTimeout(timer);
			timer = null;
		}
		cleanup(true);
		await this.app?.ghostController?.sendShioriEvent?.(
			"OnCommunicateInputCancel",
			["", reason, ...opts.references],
		);
	};

	submitBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		submit();
	});

	cancelBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		cancel("cancel");
	});

	input.addEventListener("keydown", (e) => {
		if (e.key === "Enter" && !isImeComposing(e)) {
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
	setTimeout(() => input.focus?.(), 50);

	this.attachAutocomplete(input, "communicatebox", "", form).then((dl) => {
		dataListEl = dl;
	});

	if (opts.timeoutMs > 0) {
		timer = setTimeout(() => {
			cancel("timeout");
		}, opts.timeoutMs);
	}

	this.activeBoxes.set("communicatebox", {
		type: "communicatebox",
		form,
		cleanup: () => cleanup(true),
	});
	return form;
}

export function closeCommunicateBox(
	this: ModalDialogControllerContext,
	notifyCancel = false,
) {
	const existing = this.activeBoxes.get("communicatebox");
	if (existing) {
		try {
			existing.cleanup(true);
		} catch {}
		this.activeBoxes.delete("communicatebox");
		if (notifyCancel) {
			this.app?.ghostController?.sendShioriEvent?.("OnCommunicateInputCancel", [
				"",
				"close",
			]);
		}
	}
}
