/**
 * @file ip-input.js
 * @brief ipinput の表示・制御処理
 */

import type {
	ActiveDialogBox,
	ModalDialogControllerContext,
} from "../../modal-dialog-ui.js";
import {
	applyBalloonInputStyle,
	attachFocusScroll,
	createBalloonButton,
	isImeComposing,
	parseBoxFlags,
} from "../input-helpers.js";

function clampOctet(raw: string): string {
	const num = Number.parseInt(raw, 10);
	if (Number.isNaN(num)) return "";
	return String(Math.min(255, Math.max(0, num)));
}

export function openIpInput(
	this: ModalDialogControllerContext,
	params: readonly unknown[] | string = [],
	scope?: number,
): HTMLDivElement | null {
	const flags = parseBoxFlags(params, "IpInput");
	const id = flags.id;
	let timeoutMs = flags.timeoutMs;
	const ipParts = ["", "", "", ""];
	const noClose = flags.noClose;
	const references = flags.references;

	if (flags.hasExplicitText) {
		const parts = flags.defaultText.split(".");
		for (let j = 0; j < 4; j++) {
			if (parts[j] !== undefined) ipParts[j] = clampOctet(parts[j].trim());
		}
	} else {
		const paramList = typeof params === "string" ? [params] : params;
		for (let i = 1; i < paramList.length; i++) {
			const p = paramList[i] ?? "";
			if (typeof p !== "string" || p.startsWith("--")) continue;
			if (i === 1 && timeoutMs === 0) {
				timeoutMs = Math.max(0, Number.parseInt(p, 10) || 0);
			} else if (i >= 2 && i <= 5) {
				ipParts[i - 2] = clampOctet(p.trim());
			}
		}
	}

	this.closeInputBox(id);
	const balloon = this.getBalloonContainer(scope);
	if (!balloon) return null;

	const form = document.createElement("div");
	form.className = "balloon-inputbox-form balloon-ipinput-form";
	form.style.marginTop = "0.5rem";
	form.style.display = "flex";
	form.style.alignItems = "center";
	form.style.gap = "0.15rem";

	const inputs: HTMLInputElement[] = [];
	for (let i = 0; i < 4; i++) {
		const field = document.createElement("input");
		field.type = "number";
		field.min = "0";
		field.max = "255";
		field.className = "balloon-input balloon-ip-octet";
		field.value = ipParts[i] || "";
		field.style.width = "2.5rem";
		field.style.textAlign = "center";
		applyBalloonInputStyle(field);
		field.style.padding = "0.2rem";

		attachFocusScroll(field, form);

		field.addEventListener("blur", () => {
			if (field.value !== "") {
				field.value = clampOctet(field.value);
			}
		});

		field.addEventListener("input", () => {
			if (field.value.length >= 3 && i < 3) {
				inputs[i + 1]?.focus?.();
			}
		});

		field.addEventListener("paste", (e: ClipboardEvent) => {
			const pasted = e.clipboardData?.getData("text")?.trim();
			if (pasted && /^\d{1,3}(\.\d{1,3}){1,3}$/.test(pasted)) {
				e.preventDefault();
				const octets = pasted.split(".");
				for (let j = 0; j < 4 && i + j < 4; j++) {
					inputs[i + j].value = clampOctet(octets[j] ?? "");
				}
				const lastIdx = Math.min(3, i + octets.length - 1);
				inputs[lastIdx]?.focus?.();
			}
		});

		field.addEventListener("keydown", (e) => {
			if (e.key === "." || e.key === "Decimal") {
				e.preventDefault();
				if (i < 3) inputs[i + 1]?.focus();
			} else if (e.key === "Backspace" && field.value === "" && i > 0) {
				inputs[i - 1]?.focus();
			} else if (e.key === "ArrowRight" && i < 3 && field.value.length > 0) {
				inputs[i + 1]?.focus();
			} else if (e.key === "ArrowLeft" && i > 0 && field.value === "") {
				inputs[i - 1]?.focus();
			}
		});

		inputs.push(field);
		form.appendChild(field);

		if (i < 3) {
			const dot = document.createElement("span");
			dot.textContent = ".";
			dot.style.fontWeight = "bold";
			form.appendChild(dot);
		}
	}

	const submitBtn = createBalloonButton("OK", "balloon-ok-btn");
	const cancelBtn = createBalloonButton("キャンセル", "balloon-cancel-btn");

	let timer: ReturnType<typeof setTimeout> | null = null;
	const boxKey = `inputbox:${id}`;

	const cleanup = (force = false) => {
		if (timer) {
			clearTimeout(timer);
			timer = null;
		}
		if (force || !noClose) {
			form.remove();
			this.activeBoxes.delete(boxKey);
			if (this.activeBoxes.get("inputbox")?.form === form) {
				this.activeBoxes.delete("inputbox");
			}
		}
	};

	const submit = async () => {
		const val = inputs
			.map((inp) => {
				const num = Number.parseInt(inp.value, 10);
				return Number.isNaN(num) ? 0 : Math.min(255, Math.max(0, num));
			})
			.join(",");
		cleanup();
		if (id.startsWith("On")) {
			await this.app?.ghostController?.sendShioriEvent?.(id, [
				val,
				"",
				...references,
			]);
		} else {
			await this.app?.ghostController?.sendShioriEvent?.("OnUserInput", [
				id,
				val,
				"",
				...references,
			]);
		}
	};

	const cancel = async (reason = "close") => {
		cleanup(true);
		await this.app?.ghostController?.sendShioriEvent?.("OnUserInputCancel", [
			id,
			reason,
			"",
			...references,
		]);
	};

	submitBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		submit();
	});

	cancelBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		cancel("close");
	});

	form.addEventListener("keydown", (e) => {
		if (e.key === "Enter" && !isImeComposing(e)) {
			e.stopPropagation();
			submit();
		} else if (e.key === "Escape") {
			e.stopPropagation();
			cancel("close");
		}
	});

	form.appendChild(submitBtn);
	form.appendChild(cancelBtn);
	balloon.appendChild(form);
	setTimeout(() => inputs[0]?.focus?.(), 50);

	if (timeoutMs > 0) {
		timer = setTimeout(() => {
			cancel("timeout");
		}, timeoutMs);
	}

	const boxEntry: ActiveDialogBox = {
		id,
		type: "ipinput",
		form,
		cleanup: () => cleanup(true),
	};
	this.activeBoxes.set(boxKey, boxEntry);
	this.activeBoxes.set("inputbox", boxEntry);
	return form;
}
