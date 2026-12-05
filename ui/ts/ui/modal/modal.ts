import { invoke, isTauriAvailable } from "../../core/tauri-helper.js";
import { applyI18nToDom } from "../../i18n/index.js";
import type {
	AppModalTarget,
	ModalManagerHost,
} from "../templates/modal-types.js";
import { setupCalendarListeners } from "./modal-calendar-handlers.js";
import { ModalGhostHandlers } from "./modal-ghost-handlers.js";
import { setupLicenseModalListeners } from "./modal-license.js";
import { ModalSettingsHandlers } from "./modal-settings-handlers.js";
import { modalTemplates } from "./modal-templates.js";

export type { AppModalTarget, ModalManagerHost };

/**
 * Nanai Android Mascot - モーダル & UIダイアログ管理
 */
export class ModalManager implements ModalManagerHost {
	app: AppModalTarget | null;
	overlay: HTMLElement | null;
	content: HTMLElement | null;
	closeBtn: HTMLElement | null;
	ghostHandlers: ModalGhostHandlers;
	settingsHandlers: ModalSettingsHandlers;

	constructor(app?: AppModalTarget | null) {
		this.app = app ?? null;
		this.overlay = document.getElementById("modal-overlay");
		this.content = document.getElementById("modal-content");
		this.closeBtn = document.getElementById("modal-close");

		this.ghostHandlers = new ModalGhostHandlers(this);
		this.settingsHandlers = new ModalSettingsHandlers(this);

		this.init();
	}

	init() {
		this.closeBtn?.addEventListener("click", () => this.hide());
		this.overlay?.addEventListener("click", (e: MouseEvent) => {
			if (e.target === this.overlay) {
				this.hide();
			}
		});
	}

	showWindowIfNeeded(skipTaskbar = false) {
		if (isTauriAvailable()) {
			invoke("show_modal_window", { skipTaskbar }).catch((e) =>
				console.warn("show_modal_window failed:", e),
			);
		}
	}

	show(contentId: string) {
		let html: string | undefined = (modalTemplates as Record<string, string>)[
			contentId
		];
		if (!html) {
			const source = document.getElementById(contentId);
			html = source?.innerHTML;
		}
		if (!html || !this.content || !this.overlay) return;

		this.content.innerHTML = html;
		this.overlay.style.display = "flex";
		this.showWindowIfNeeded(contentId === "calendar-modal-content");
		this.setupListeners(contentId);
		applyI18nToDom(this.content);
	}

	hide() {
		if (this.overlay) {
			this.overlay.style.display = "none";
		}
		if (isTauriAvailable()) {
			invoke("hide_modal_window").catch(() => {});
		}
	}

	setupListeners(contentId: string) {
		if (contentId === "ghost-modal-content") {
			this.ghostHandlers.setupGhostListeners();
		} else if (contentId === "explorer-modal-content") {
			this.ghostHandlers.setupExplorerListeners();
		} else if (contentId === "install-modal-content") {
			this.ghostHandlers.setupInstallListeners();
		} else if (contentId === "balloon-modal-content") {
			this.ghostHandlers.renderBalloonList();
		} else if (contentId === "settings-modal-content") {
			this.settingsHandlers.setupSettingsListeners();
		} else if (contentId === "plugins-modal-content") {
			this.settingsHandlers.setupPluginListeners();
		} else if (contentId === "script-input-modal-content") {
			this.settingsHandlers.setupScriptInputListeners();
		} else if (contentId === "debug-modal-content") {
			this.settingsHandlers.setupDebugListeners();
		} else if (contentId === "test-modal-content") {
			this.settingsHandlers.setupTestListeners();
		} else if (contentId === "scan-modal-content") {
			this.settingsHandlers.setupScanListeners();
		} else if (contentId === "surface-test-modal-content") {
			this.settingsHandlers.setupSurfaceTestListeners();
		} else if (contentId === "script-log-modal-content") {
			this.settingsHandlers.setupScriptLogListeners();
		} else if (contentId === "help-modal-content") {
			this.content
				?.querySelector("#help-open-license-btn")
				?.addEventListener("click", () => this.show("license-modal-content"));
		} else if (contentId === "license-modal-content") {
			setupLicenseModalListeners(this.content);
		} else if (contentId === "calendar-modal-content" && this.content) {
			setupCalendarListeners(this, this.content);
		}
	}

	showNotification(title: string, message: string, isError = false) {
		if (!this.content || !this.overlay) return;
		this.content.innerHTML = `
      <h2>${isError ? "⚠️ " : "ℹ️ "}${title}</h2>
      <div class="form-section">
        <p style="${isError ? "color: #d32f2f;" : ""}">${message}</p>
      </div>
      <div class="form-section" style="text-align: right;">
        <button id="modal-ok-btn" class="primary">OK</button>
      </div>
    `;
		this.overlay.style.display = "flex";
		this.showWindowIfNeeded();
		document
			.getElementById("modal-ok-btn")
			?.addEventListener("click", () => this.hide());
	}

	renderGhostList() {
		this.ghostHandlers.renderGhostList();
	}

	renderBalloonList() {
		this.ghostHandlers.renderBalloonList();
	}
}
