/**
 * @file slider-input.js
 * @brief sliderinput の表示・制御処理
 */

import type {
	ActiveDialogBox,
	ModalDialogControllerContext,
} from "../../modal-dialog-ui.js";
import {
	attachFocusScroll,
	createBalloonButton,
	isImeComposing,
	parseBoxFlags,
} from "../input-helpers.js";

export function openSliderInput(
	this: ModalDialogControllerContext,
	params: readonly unknown[] | string = [],
	scope?: number,
): HTMLDivElement | null {
	const flags = parseBoxFlags(params, "SliderInput");
	const id = flags.id;
	let timeoutMs = flags.timeoutMs;
	let currentVal = 0;
	let minVal = 0;
	let maxVal = 100;
	const noClose = flags.noClose;
	const references = flags.references;

	if (flags.hasExplicitText) {
		const parts = flags.defaultText.split(",");
		if (parts[0] !== undefined) currentVal = Number.parseInt(parts[0], 10);
		if (parts[1] !== undefined) minVal = Number.parseInt(parts[1], 10);
		if (parts[2] !== undefined) maxVal = Number.parseInt(parts[2], 10);
	} else {
		const paramList = typeof params === "string" ? [params] : params;
		for (let i = 1; i < paramList.length; i++) {
			const p = paramList[i] ?? "";
			if (typeof p !== "string" || p.startsWith("--") || p === "") continue;
			if (i === 1 && timeoutMs === 0)
				timeoutMs = Math.max(0, Number.parseInt(p, 10) || 0);
			else if (i === 2) currentVal = Number.parseInt(p, 10) || 0;
			else if (i === 3) minVal = Number.parseInt(p, 10) || 0;
			else if (i === 4) maxVal = Number.parseInt(p, 10) || 100;
		}
	}

	if (Number.isNaN(minVal)) minVal = 0;
	if (Number.isNaN(maxVal)) maxVal = 100;
	if (minVal > maxVal) [minVal, maxVal] = [maxVal, minVal];
	if (Number.isNaN(currentVal)) currentVal = minVal;
	currentVal = Math.min(maxVal, Math.max(minVal, currentVal));

	this.closeInputBox(id);
	const balloon = this.getBalloonContainer(scope);
	if (!balloon) return null;

	const form = document.createElement("div");
	form.className = "balloon-inputbox-form balloon-sliderinput-form";
	form.style.marginTop = "0.5rem";
	form.style.display = "flex";
	form.style.alignItems = "center";
	form.style.gap = "0.5rem";

	const slider = document.createElement("input");
	slider.type = "range";
	slider.min = String(minVal);
	slider.max = String(maxVal);
	slider.value = String(currentVal);
	slider.style.flex = "1";
	attachFocusScroll(slider, form);

	const valDisplay = document.createElement("span");
	valDisplay.textContent = String(slider.value);
	valDisplay.style.fontSize = "0.8rem";
	valDisplay.style.minWidth = "2rem";

	slider.addEventListener("input", () => {
		valDisplay.textContent = String(slider.value);
	});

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
		const val = String(slider.value);
		cleanup();
		const info = `${minVal},${maxVal}`;
		if (id.startsWith("On")) {
			await this.app?.ghostController?.sendShioriEvent?.(id, [
				val,
				info,
				...references,
			]);
		} else {
			await this.app?.ghostController?.sendShioriEvent?.("OnUserInput", [
				id,
				val,
				info,
				...references,
			]);
		}
	};

	const cancel = async (reason = "close") => {
		cleanup(true);
		const info = `${minVal},${maxVal}`;
		await this.app?.ghostController?.sendShioriEvent?.("OnUserInputCancel", [
			id,
			reason,
			info,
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

	slider.addEventListener("keydown", (e) => {
		if (e.key === "Enter" && !isImeComposing(e)) {
			e.stopPropagation();
			submit();
		} else if (e.key === "Escape") {
			e.stopPropagation();
			cancel("close");
		}
	});

	form.appendChild(slider);
	form.appendChild(valDisplay);
	form.appendChild(submitBtn);
	form.appendChild(cancelBtn);
	balloon.appendChild(form);
	setTimeout(() => slider.focus?.(), 50);

	if (timeoutMs > 0) {
		timer = setTimeout(() => {
			cancel("timeout");
		}, timeoutMs);
	}

	const boxEntry: ActiveDialogBox = {
		id,
		type: "sliderinput",
		form,
		cleanup: () => cleanup(true),
	};
	this.activeBoxes.set(boxKey, boxEntry);
	this.activeBoxes.set("inputbox", boxEntry);
	return form;
}
