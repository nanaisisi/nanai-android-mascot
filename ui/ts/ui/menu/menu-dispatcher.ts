/**
 * コンテキストメニューのアクション送出およびスコープ管理
 */
import { emit, invoke, isTauriAvailable } from "../../core/tauri-helper.js";

export class MenuDispatcher {
	currentScope: number;

	constructor() {
		const urlParams = new URLSearchParams(globalThis.location.search);
		this.currentScope = parseInt(urlParams.get("scope") || "0", 10);
		this.setScope(this.currentScope);
	}

	setScope(scope: number) {
		this.currentScope = scope;
		if (scope < 0) {
			document.body.classList.add("calendar-mode");
			document.body.classList.remove("subchar-mode");
		} else if (scope > 0) {
			document.body.classList.add("subchar-mode");
			document.body.classList.remove("calendar-mode");
		} else {
			document.body.classList.remove("subchar-mode");
			document.body.classList.remove("calendar-mode");
		}
	}

	async dispatchAction(action: string, payload: unknown = null) {
		if (!action) return;
		console.log(
			`Context Menu Action: ${action}`,
			payload || "",
			`Scope: ${this.currentScope}`,
		);

		let finalPayload = payload;
		if (finalPayload === null || finalPayload === undefined) {
			finalPayload = { scope: this.currentScope };
		} else if (
			typeof finalPayload === "object" &&
			!Array.isArray(finalPayload)
		) {
			finalPayload = { scope: this.currentScope, ...finalPayload };
		}

		const isEmbeddedIframe = Boolean(
			globalThis.parent && (globalThis.parent as unknown) !== globalThis,
		);
		if (isEmbeddedIframe) {
			try {
				globalThis.parent.postMessage(
					{
						type: "menu-action",
						action: action,
						payload: finalPayload,
						timestamp: Date.now(),
					},
					"*",
				);
			} catch (_e) {}
			return;
		}

		if (isTauriAvailable()) {
			let emitted = false;
			try {
				await emit("menu-action", { action, payload: finalPayload });
				emitted = true;
			} catch (_error) {
				// ウィンドウ非表示タイミング等で参照が解除された場合は安全に無視
			}

			if (
				!emitted &&
				(action === "close" ||
					action === "exit" ||
					action === "close-all" ||
					action === "exit-all")
			) {
				try {
					await invoke("exit_app");
				} catch (_e) {
					try {
						await invoke("close_ghost", { ghostId: "main" });
					} catch (_err) {}
				}
			}

			if (action !== "request-sync") {
				try {
					await invoke("hide_menu_window");
				} catch (_e) {}
			}
		}
	}
}
