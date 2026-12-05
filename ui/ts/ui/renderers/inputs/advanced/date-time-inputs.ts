/**
 * @file date-time-inputs.js
 * @brief dateinput, timeinput の表示・制御処理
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

function clampIntString(raw: string, min: number, max: number): string | null {
	const num = Number.parseInt(raw, 10);
	if (Number.isNaN(num)) return null;
	return String(Math.min(max, Math.max(min, num)));
}

export function openDateInput(
	this: ModalDialogControllerContext,
	params: readonly unknown[] | string = [],
	scope?: number,
): HTMLDivElement | null {
	const flags = parseBoxFlags(params, "DateInput");
	const id = flags.id;
	let timeoutMs = flags.timeoutMs;
	let year = "";
	let month = "";
	let day = "";
	const noClose = flags.noClose;
	const references = flags.references;

	if (flags.hasExplicitText) {
		const parts = flags.defaultText.split(",");
		if (parts[0] !== undefined) year = parts[0].trim();
		if (parts[1] !== undefined) month = parts[1].trim();
		if (parts[2] !== undefined) day = parts[2].trim();
	} else {
		const paramList = typeof params === "string" ? [params] : params;
		for (let i = 1; i < paramList.length; i++) {
			const p = paramList[i] ?? "";
			if (typeof p !== "string" || p.startsWith("--") || p === "") continue;
			if (i === 1 && timeoutMs === 0)
				timeoutMs = Math.max(0, Number.parseInt(p, 10) || 0);
			else if (i === 2) year = p.trim();
			else if (i === 3) month = p.trim();
			else if (i === 4) day = p.trim();
		}
	}

	this.closeInputBox(id);
	const balloon = this.getBalloonContainer(scope);
	if (!balloon) return null;

	const form = document.createElement("div");
	form.className = "balloon-inputbox-form balloon-dateinput-form";
	form.style.marginTop = "0.5rem";
	form.style.display = "flex";
	form.style.alignItems = "center";
	form.style.gap = "0.25rem";

	const input = document.createElement("input");
	input.type = "date";
	input.className = "balloon-input";
	input.style.flex = "1";
	applyBalloonInputStyle(input);

	if (year && month && day) {
		const validY = clampIntString(year, 1, 9999);
		const validM = clampIntString(month, 1, 12);
		const validD = clampIntString(day, 1, 31);
		if (validY && validM && validD) {
			input.value = `${validY.padStart(4, "0")}-${validM.padStart(2, "0")}-${validD.padStart(2, "0")}`;
		}
	}

	attachFocusScroll(input, form);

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
		let formattedVal = "";
		if (input.value) {
			const parts = input.value.split("-");
			if (parts.length === 3) {
				formattedVal = `${Number.parseInt(parts[0], 10)},${Number.parseInt(parts[1], 10)},${Number.parseInt(parts[2], 10)}`;
			} else {
				formattedVal = input.value;
			}
		} else if (year || month || day) {
			formattedVal = `${year},${month},${day}`;
		}
		cleanup();
		if (id.startsWith("On")) {
			await this.app?.ghostController?.sendShioriEvent?.(id, [
				formattedVal,
				"",
				...references,
			]);
		} else {
			await this.app?.ghostController?.sendShioriEvent?.("OnUserInput", [
				id,
				formattedVal,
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
	form.appendChild(cancelBtn);
	balloon.appendChild(form);
	setTimeout(() => input.focus?.(), 50);

	if (timeoutMs > 0) {
		timer = setTimeout(() => {
			cancel("timeout");
		}, timeoutMs);
	}

	const boxEntry: ActiveDialogBox = {
		id,
		type: "dateinput",
		form,
		cleanup: () => cleanup(true),
	};
	this.activeBoxes.set(boxKey, boxEntry);
	this.activeBoxes.set("inputbox", boxEntry);
	return form;
}

export function openTimeInput(
	this: ModalDialogControllerContext,
	params: readonly unknown[] | string = [],
	scope?: number,
): HTMLDivElement | null {
	const flags = parseBoxFlags(params, "TimeInput");
	const id = flags.id;
	let timeoutMs = flags.timeoutMs;
	let hour = "";
	let min = "";
	let sec = "";
	const noClose = flags.noClose;
	const references = flags.references;

	if (flags.hasExplicitText) {
		const parts = flags.defaultText.split(",");
		if (parts[0] !== undefined) hour = parts[0].trim();
		if (parts[1] !== undefined) min = parts[1].trim();
		if (parts[2] !== undefined) sec = parts[2].trim();
	} else {
		const paramList = typeof params === "string" ? [params] : params;
		for (let i = 1; i < paramList.length; i++) {
			const p = paramList[i] ?? "";
			if (typeof p !== "string" || p.startsWith("--") || p === "") continue;
			if (i === 1 && timeoutMs === 0)
				timeoutMs = Math.max(0, Number.parseInt(p, 10) || 0);
			else if (i === 2) hour = p.trim();
			else if (i === 3) min = p.trim();
			else if (i === 4) sec = p.trim();
		}
	}

	this.closeInputBox(id);
	const balloon = this.getBalloonContainer(scope);
	if (!balloon) return null;

	const form = document.createElement("div");
	form.className = "balloon-inputbox-form balloon-timeinput-form";
	form.style.marginTop = "0.5rem";
	form.style.display = "flex";
	form.style.alignItems = "center";
	form.style.gap = "0.25rem";

	const input = document.createElement("input");
	input.type = "time";
	input.step = "1";
	input.className = "balloon-input";
	input.style.flex = "1";
	applyBalloonInputStyle(input);

	if (hour !== "" && min !== "") {
		const validH = clampIntString(hour, 0, 23);
		const validM = clampIntString(min, 0, 59);
		const validS = clampIntString(sec || "0", 0, 59);
		if (validH !== null && validM !== null && validS !== null) {
			input.value = `${validH.padStart(2, "0")}:${validM.padStart(2, "0")}:${validS.padStart(2, "0")}`;
		}
	}

	attachFocusScroll(input, form);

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
		let formattedVal = "";
		if (input.value) {
			const parts = input.value.split(":");
			const h = Number.parseInt(parts[0], 10) || 0;
			const m = Number.parseInt(parts[1], 10) || 0;
			const s = Number.parseInt(parts[2] || "0", 10) || 0;
			formattedVal = `${h},${m},${s}`;
		} else if (hour !== "" || min !== "" || sec !== "") {
			formattedVal = `${hour || 0},${min || 0},${sec || 0}`;
		}
		cleanup();
		if (id.startsWith("On")) {
			await this.app?.ghostController?.sendShioriEvent?.(id, [
				formattedVal,
				"",
				...references,
			]);
		} else {
			await this.app?.ghostController?.sendShioriEvent?.("OnUserInput", [
				id,
				formattedVal,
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
	form.appendChild(cancelBtn);
	balloon.appendChild(form);
	setTimeout(() => input.focus?.(), 50);

	if (timeoutMs > 0) {
		timer = setTimeout(() => {
			cancel("timeout");
		}, timeoutMs);
	}

	const boxEntry: ActiveDialogBox = {
		id,
		type: "timeinput",
		form,
		cleanup: () => cleanup(true),
	};
	this.activeBoxes.set(boxKey, boxEntry);
	this.activeBoxes.set("inputbox", boxEntry);
	return form;
}
