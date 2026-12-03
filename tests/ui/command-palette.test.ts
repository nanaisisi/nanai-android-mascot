import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	buildCommandPaletteItems,
	closeCommandPalette,
	filterCommandPaletteItems,
	showCommandPalette,
} from "../../ui/ts/ui/command-palette.js";

class MockNode {
	tagName: string;
	id = "";
	className = "";
	value = "";
	open = false;
	returnValue = "";
	attributes: Record<string, string> = {};
	children: MockNode[] = [];
	listeners: Record<string, Array<(e: unknown) => void>> = {};
	classSet = new Set<string>();
	private _textContent = "";

	constructor(tagName: string) {
		this.tagName = tagName.toUpperCase();
	}

	get textContent(): string {
		if (this.children.length === 0) return this._textContent;
		return this._textContent + this.children.map((c) => c.textContent).join("");
	}

	set textContent(v: string) {
		this._textContent = v;
		this.children = [];
	}

	set innerHTML(_v: string) {
		// createCommandPaletteDialog の構造をモック
		this.children = [];
		const closeBtn = new MockNode("button");
		closeBtn.className = "command-palette-close-btn";
		const input = new MockNode("input");
		input.id = "command-palette-input";
		const listbox = new MockNode("ul");
		listbox.id = "command-palette-listbox";
		this.children.push(closeBtn, input, listbox);
	}

	classList = {
		add: (cls: string) => {
			this.classSet.add(cls);
		},
		toggle: (cls: string, force?: boolean) => {
			if (force === undefined) {
				if (this.classSet.has(cls)) this.classSet.delete(cls);
				else this.classSet.add(cls);
			} else if (force) {
				this.classSet.add(cls);
			} else {
				this.classSet.delete(cls);
			}
		},
		contains: (cls: string) => this.classSet.has(cls),
	};

	setAttribute(name: string, val: string) {
		this.attributes[name] = val;
		if (name === "id") this.id = val;
		if (name === "open") this.open = true;
	}

	getAttribute(name: string): string | null {
		return this.attributes[name] ?? null;
	}

	appendChild(child: MockNode) {
		if (child.tagName === "#FRAGMENT") {
			for (const grand of child.children) {
				this.children.push(grand);
			}
			return child;
		}
		this.children.push(child);
		return child;
	}

	addEventListener(
		type: string,
		cb: (e: unknown) => void,
		opts?: { signal?: AbortSignal },
	) {
		if (opts?.signal?.aborted) return;
		this.listeners[type] = this.listeners[type] ?? [];
		this.listeners[type].push(cb);
		opts?.signal?.addEventListener("abort", () => {
			this.listeners[type] = (this.listeners[type] ?? []).filter(
				(fn) => fn !== cb,
			);
		});
	}

	dispatchEvent(ev: Record<string, unknown>) {
		const type = ev.type as string;
		for (const cb of [...(this.listeners[type] ?? [])]) {
			cb(ev);
		}
	}

	querySelector(selector: string): MockNode | null {
		if (selector.startsWith("#")) {
			return this.findById(selector.slice(1));
		}
		if (selector.startsWith(".")) {
			return this.findByClass(selector.slice(1));
		}
		return null;
	}

	querySelectorAll(selector: string): MockNode[] {
		if (selector === '[role="option"]') {
			return this.children.filter((c) => c.getAttribute("role") === "option");
		}
		return [];
	}

	findById(id: string): MockNode | null {
		if (this.id === id) return this;
		for (const c of this.children) {
			const found = c.findById(id);
			if (found) return found;
		}
		return null;
	}

	findByClass(cls: string): MockNode | null {
		if (this.className.split(/\s+/).includes(cls)) return this;
		for (const c of this.children) {
			const found = c.findByClass(cls);
			if (found) return found;
		}
		return null;
	}

	focus() {}
	scrollIntoView() {}

	showModal() {
		this.open = true;
		this.attributes.open = "";
	}

	close(returnValue?: string) {
		if (returnValue !== undefined) {
			this.returnValue = returnValue;
		}
		this.open = false;
		delete this.attributes.open;
		this.dispatchEvent({ type: "close" });
	}
}

function setupMockDom() {
	const body = new MockNode("body");
	(globalThis as unknown as { HTMLDialogElement: unknown }).HTMLDialogElement =
		{
			prototype: { closedBy: "any" },
		};
	(
		globalThis as unknown as { requestAnimationFrame: unknown }
	).requestAnimationFrame = (cb: () => void) => cb();
	(globalThis as unknown as { document: unknown }).document = {
		body,
		createElement: (tag: string) => new MockNode(tag),
		createDocumentFragment: () => new MockNode("#fragment"),
		createTextNode: (text: string) => {
			const node = new MockNode("#text");
			node.textContent = text;
			return node;
		},
		getElementById: (id: string) => body.findById(id),
	};
	return body;
}

describe("Command Palette", () => {
	beforeEach(() => {
		setupMockDom();
	});

	afterEach(() => {
		closeCommandPalette();
		vi.restoreAllMocks();
	});

	it("builds static and dynamic commands respecting dev mode", () => {
		const nonDevItems = buildCommandPaletteItems({
			isDevMode: false,
			ghostController: {
				currentGhost: { name: "Emily" },
				ghosts: [{ name: "Emily" }, { name: "Tarou" }],
			},
			availableBalloons: [{ name: "Default", dir_name: "default" }],
		});

		expect(nonDevItems.some((item) => item.action === "settings")).toBe(true);
		expect(nonDevItems.some((item) => item.action === "dev-palette")).toBe(
			false,
		);
		expect(
			nonDevItems.some(
				(item) =>
					item.action === "switch-ghost" &&
					(item.payload as { name?: string })?.name === "Tarou",
			),
		).toBe(true);
		expect(
			nonDevItems.some(
				(item) =>
					item.action === "set-balloon-theme" &&
					(item.payload as { theme?: string })?.theme === "default",
			),
		).toBe(true);

		const devItems = buildCommandPaletteItems({ isDevMode: true });
		expect(devItems.some((item) => item.action === "dev-palette")).toBe(true);
		expect(devItems.some((item) => item.action === "script-log")).toBe(true);
	});

	it("filters and ranks commands by multi-token query", () => {
		const items = buildCommandPaletteItems({ isDevMode: true });
		const filtered = filterCommandPaletteItems(items, "設定");
		expect(filtered.length).toBeGreaterThan(0);
		expect(filtered[0]?.action).toBe("settings");

		const multiToken = filterCommandPaletteItems(items, "balloon reset");
		expect(
			multiToken.some((item) => item.action === "reset-balloon-position"),
		).toBe(true);
		expect(multiToken.some((item) => item.action === "settings")).toBe(false);
	});

	it("opens native dialog, navigates with arrows, and executes on Enter (IME-safe)", () => {
		const handleMenuAction = vi.fn();
		showCommandPalette({ handleMenuAction, isDevMode: false });

		const dialog = document.getElementById(
			"nanai-command-palette",
		) as unknown as MockNode;
		expect(dialog).toBeTruthy();
		expect(dialog.open).toBe(true);

		const input = document.getElementById(
			"command-palette-input",
		) as unknown as MockNode;
		const listbox = document.getElementById(
			"command-palette-listbox",
		) as unknown as MockNode;
		expect(listbox.querySelectorAll('[role="option"]').length).toBeGreaterThan(
			0,
		);

		input.value = "設定";
		input.dispatchEvent({ type: "input" });

		const options = listbox.querySelectorAll('[role="option"]');
		expect(options.length).toBeGreaterThan(0);
		expect(options[0]?.getAttribute("aria-selected")).toBe("true");

		if (options.length > 1) {
			input.dispatchEvent({
				type: "keydown",
				key: "ArrowDown",
				preventDefault: () => {},
			});
			expect(options[1]?.getAttribute("aria-selected")).toBe("true");
			input.dispatchEvent({
				type: "keydown",
				key: "ArrowUp",
				preventDefault: () => {},
			});
			expect(options[0]?.getAttribute("aria-selected")).toBe("true");
		}

		// IME 変換中の Enter は無視されること
		input.dispatchEvent({
			type: "keydown",
			key: "Enter",
			isComposing: true,
			preventDefault: () => {},
		});
		expect(handleMenuAction).not.toHaveBeenCalled();

		// keyCode 229 も無視されること
		input.dispatchEvent({
			type: "keydown",
			key: "Enter",
			keyCode: 229,
			preventDefault: () => {},
		});
		expect(handleMenuAction).not.toHaveBeenCalled();

		// 通常の Enter で実行・クローズされること
		input.dispatchEvent({
			type: "keydown",
			key: "Enter",
			isComposing: false,
			keyCode: 13,
			preventDefault: () => {},
		});
		expect(handleMenuAction).toHaveBeenCalledWith("settings", undefined);
		expect(dialog.open).toBe(false);
	});
});
