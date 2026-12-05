/**
 * @file input-helpers.js
 * @brief inputbox autocomplete および parseBoxOptions ヘルパー処理
 */

import type {
	BoxOptions,
	ModalDialogControllerContext,
} from "../modal-dialog-ui.js";

export function isImeComposing(e: KeyboardEvent): boolean {
	return Boolean(
		e.isComposing || (e as unknown as { keyCode?: number }).keyCode === 229,
	);
}

export function attachFocusScroll(
	inputEl: HTMLElement,
	form: HTMLElement,
): void {
	inputEl.addEventListener("focus", () => {
		try {
			form.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
		} catch {}
	});
}

export function applyBalloonInputStyle(
	inputEl: HTMLElement,
	options: { background?: string; color?: string } = {},
): void {
	inputEl.style.fontSize = "0.8rem";
	inputEl.style.padding = "0.2rem 0.4rem";
	inputEl.style.borderRadius = "0.25rem";
	inputEl.style.border = "1px solid var(--balloon-border-color, #888)";
	inputEl.style.background = options.background ?? "var(--balloon-bg, #fff)";
	inputEl.style.color = options.color ?? "var(--balloon-text-color, #000)";
}

export function createBalloonButton(
	text: string,
	extraClass = "",
): HTMLButtonElement {
	const btn = document.createElement("button");
	btn.textContent = text;
	btn.className = extraClass
		? `balloon-choice-btn ${extraClass}`
		: "balloon-choice-btn";
	btn.style.marginTop = "0";
	return btn;
}

export async function attachAutocomplete(
	this: ModalDialogControllerContext,
	inputEl: HTMLElement | null | undefined,
	boxType: string,
	id = "",
	parentForm: HTMLElement | null = null,
): Promise<HTMLDataListElement | null> {
	if (!this.app?.ghostController?.sendShioriEvent || !inputEl) return null;
	try {
		const res = (await this.app.ghostController.sendShioriEvent(
			"inputbox.autocomplete",
			boxType === "inputbox" ? [boxType, id] : [boxType],
		)) as string | { value?: string; response?: string } | null | undefined;
		const rawVal =
			typeof res === "string"
				? res
				: typeof res?.value === "string"
					? res.value
					: typeof res?.response === "string"
						? res.response
						: "";
		if (!rawVal) return null;

		const byteOne = String.fromCharCode(1);
		const items = rawVal
			.replaceAll("\\1", byteOne)
			.replaceAll("\\u", byteOne)
			.split(byteOne)
			.map((s) => s.trim())
			.filter(Boolean);

		if (items.length === 0) return null;

		const listId = `dl-${boxType}-${++this.autocompleteCounter}`;
		const dataList = document.createElement("datalist");
		dataList.id = listId;

		for (const item of items) {
			const opt = document.createElement("option");
			opt.value = item;
			dataList.appendChild(opt);
		}

		inputEl.setAttribute("list", listId);
		if (parentForm) {
			parentForm.appendChild(dataList);
		} else {
			inputEl.parentElement?.appendChild(dataList);
		}
		return dataList;
	} catch {
		return null;
	}
}

export interface ParsedBoxFlags {
	id: string;
	timeoutMs: number;
	defaultText: string;
	hasExplicitText: boolean;
	placeholder: string;
	limit: number;
	noClose: boolean;
	noClear: boolean;
	isPassword: boolean;
	references: string[];
	positional: string[];
}

export function parseBoxFlags(
	params: readonly unknown[] | string,
	defaultId = "UserInput",
): ParsedBoxFlags {
	const paramList = typeof params === "string" ? [params] : params;
	const rawId = paramList[0];
	const id =
		typeof rawId === "string" && rawId ? rawId : String(rawId || defaultId);
	let timeoutMs = 0;
	let defaultText = "";
	let hasExplicitText = false;
	let placeholder = "";
	let limit = 0;
	let noClose = false;
	let noClear = false;
	let isPassword = false;
	const references: string[] = [];
	const positional: string[] = [];

	for (let i = 1; i < paramList.length; i++) {
		const p = paramList[i] ?? "";
		if (typeof p !== "string") continue;

		if (p.startsWith("--timeout=")) {
			timeoutMs = Math.max(
				0,
				Number.parseInt(p.replace("--timeout=", ""), 10) || 0,
			);
		} else if (p.startsWith("--text=")) {
			defaultText = p.replace("--text=", "");
			hasExplicitText = true;
		} else if (p.startsWith("--placeholder=")) {
			placeholder = p.replace("--placeholder=", "");
		} else if (p.startsWith("--limit=")) {
			limit = Math.max(0, Number.parseInt(p.replace("--limit=", ""), 10) || 0);
		} else if (p.startsWith("--reference=")) {
			references.push(p.replace("--reference=", ""));
		} else if (p === "--noclose") {
			noClose = true;
		} else if (p === "--noclear") {
			noClear = true;
		} else if (p === "--password") {
			isPassword = true;
		} else if (p.startsWith("--option=")) {
			const rawOptions = p
				.replace("--option=", "")
				.toLowerCase()
				.split(/[,|;]/);
			for (const opt of rawOptions) {
				const trimmed = opt.trim();
				if (trimmed === "noclose" || trimmed.includes("noclose"))
					noClose = true;
				if (trimmed === "noclear" || trimmed.includes("noclear"))
					noClear = true;
				if (trimmed === "password" || trimmed.includes("password"))
					isPassword = true;
			}
		} else if (!p.startsWith("--")) {
			positional.push(p);
		}
	}

	return {
		id,
		timeoutMs,
		defaultText,
		hasExplicitText,
		placeholder,
		limit,
		noClose,
		noClear,
		isPassword,
		references,
		positional,
	};
}

export function parseBoxOptions(
	params: readonly unknown[] | string,
): BoxOptions {
	const flags = parseBoxFlags(params, "UserInput");
	let timeoutMs = flags.timeoutMs;
	let defaultText = flags.defaultText;
	const paramList = typeof params === "string" ? [params] : params;

	for (let i = 1; i < paramList.length; i++) {
		const p = paramList[i] ?? "";
		if (typeof p !== "string" || p.startsWith("--")) continue;
		if (i === 1 && timeoutMs === 0) {
			timeoutMs = Math.max(0, Number.parseInt(p, 10) || 0);
		} else if (i === 2 && !flags.hasExplicitText) {
			defaultText = p;
		}
	}

	return {
		id: flags.id,
		timeoutMs,
		defaultText,
		placeholder: flags.placeholder,
		limit: flags.limit,
		noClose: flags.noClose,
		noClear: flags.noClear,
		isPassword: flags.isPassword,
		references: flags.references,
	};
}
