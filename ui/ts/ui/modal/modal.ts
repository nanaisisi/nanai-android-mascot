import {
	getAppVersionInfo,
	invoke,
	isOverlayWindow,
	isSinglePageUi,
	isTauriAvailable,
	startDraggingWindow,
} from "../../core/tauri-helper.js";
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
	modalBox: HTMLElement | null;
	ghostHandlers: ModalGhostHandlers;
	settingsHandlers: ModalSettingsHandlers;
	private dragOffset = { x: 0, y: 0 };
	private isDragging = false;
	private dragStartPointer = { x: 0, y: 0 };
	private dragStartOffset = { x: 0, y: 0 };
	private pendingPosition: { x: number; y: number } | null = null;
	private rafId: number | null = null;
	private fallbackTimerId: ReturnType<typeof setTimeout> | null = null;

	constructor(app?: AppModalTarget | null) {
		this.app = app ?? null;
		this.overlay = document.getElementById("modal-overlay");
		this.content = document.getElementById("modal-content");
		this.closeBtn = document.getElementById("modal-close");
		this.modalBox =
			(this.content?.closest?.(".modal") as HTMLElement | null) ??
			(this.overlay?.querySelector?.(".modal") as HTMLElement | null) ??
			null;

		this.ghostHandlers = new ModalGhostHandlers(this);
		this.settingsHandlers = new ModalSettingsHandlers(this);

		this.init();
	}

	init() {
		if (this.isDesktopModalWindow()) {
			document.body?.classList?.add?.("is-desktop-modal-window");
		}
		this.closeBtn?.addEventListener("click", () => this.hide());
		this.overlay?.addEventListener("click", (e: MouseEvent) => {
			if (e.target === this.overlay) {
				this.hide();
			}
		});
		this.setupDragMovement();
	}

	private isDesktopModalWindow(): boolean {
		return isTauriAvailable() && !isSinglePageUi() && !isOverlayWindow();
	}

	private cancelScheduledDragFrame() {
		if (this.rafId !== null && typeof cancelAnimationFrame === "function") {
			cancelAnimationFrame(this.rafId);
			this.rafId = null;
		}
		if (this.fallbackTimerId !== null) {
			clearTimeout(this.fallbackTimerId);
			this.fallbackTimerId = null;
		}
	}

	private applyDragTransform(x: number, y: number) {
		this.dragOffset = { x, y };
		if (this.modalBox?.style) {
			this.modalBox.style.transform =
				x === 0 && y === 0 ? "" : `translate3d(${x}px, ${y}px, 0)`;
		}
	}

	private flushDragFrame = () => {
		this.rafId = null;
		this.fallbackTimerId = null;
		if (!this.isDragging || !this.pendingPosition) return;
		const { x, y } = this.pendingPosition;
		if (x !== this.dragOffset.x || y !== this.dragOffset.y) {
			this.applyDragTransform(x, y);
		}
	};

	private scheduleDragFrame() {
		if (this.rafId !== null || this.fallbackTimerId !== null) return;
		if (typeof requestAnimationFrame === "function") {
			this.rafId = requestAnimationFrame(this.flushDragFrame);
		} else {
			this.fallbackTimerId = setTimeout(this.flushDragFrame, 16);
		}
	}

	private endDrag = () => {
		if (!this.isDragging) return;
		this.isDragging = false;
		this.pendingPosition = null;
		this.cancelScheduledDragFrame();
		this.modalBox?.classList?.remove?.("is-dragging");
	};

	private setupDragMovement() {
		if (!this.modalBox || typeof globalThis.addEventListener !== "function") {
			return;
		}
		const isDragHandle = (target: EventTarget | null): boolean => {
			const el = target as HTMLElement | null;
			if (!el || typeof el.closest !== "function") return false;
			if (
				el.closest("button, input, select, textarea, a, label, [data-no-drag]")
			) {
				return false;
			}
			return Boolean(
				el.closest(
					"h2, .modal-header, .modal-drag-handle, .ssp-settings-header, .calendar-titlebar, #calendar-drag-handle",
				),
			);
		};

		const beginDrag = (clientX: number, clientY: number) => {
			this.isDragging = true;
			this.dragStartPointer = { x: clientX, y: clientY };
			this.dragStartOffset = { ...this.dragOffset };
			this.modalBox?.classList?.add?.("is-dragging");
		};

		const updateDrag = (clientX: number, clientY: number) => {
			if (!this.isDragging) return;
			const nextX = Math.round(
				this.dragStartOffset.x + (clientX - this.dragStartPointer.x),
			);
			const nextY = Math.round(
				this.dragStartOffset.y + (clientY - this.dragStartPointer.y),
			);
			this.pendingPosition = { x: nextX, y: nextY };
			this.scheduleDragFrame();
		};

		this.modalBox.addEventListener("mousedown", (e: MouseEvent) => {
			if (e.button !== 0 || !isDragHandle(e.target)) return;
			if (this.isDesktopModalWindow()) {
				void startDraggingWindow();
				return;
			}
			beginDrag(e.clientX, e.clientY);
		});
		this.modalBox.addEventListener(
			"touchstart",
			(e: TouchEvent) => {
				if (e.touches.length !== 1 || !isDragHandle(e.target)) return;
				if (this.isDesktopModalWindow()) {
					void startDraggingWindow();
					return;
				}
				const touch = e.touches[0];
				beginDrag(touch.clientX, touch.clientY);
			},
			{ passive: true },
		);
		globalThis.addEventListener("mousemove", (e: MouseEvent) => {
			updateDrag(e.clientX, e.clientY);
		});
		globalThis.addEventListener(
			"touchmove",
			(e: TouchEvent) => {
				if (!this.isDragging || e.touches.length !== 1) return;
				const touch = e.touches[0];
				updateDrag(touch.clientX, touch.clientY);
			},
			{ passive: true },
		);
		globalThis.addEventListener("mouseup", this.endDrag);
		globalThis.addEventListener("touchend", this.endDrag);
		globalThis.addEventListener("blur", this.endDrag);
		globalThis.addEventListener("touchcancel", this.endDrag);
	}

	showWindowIfNeeded(skipTaskbar = false, width?: number, height?: number) {
		if (isTauriAvailable()) {
			invoke("show_modal_window", {
				skipTaskbar,
				width,
				height,
			}).catch((e) => console.warn("show_modal_window failed:", e));
		}
	}

	show(contentId: string, options?: Record<string, unknown>) {
		let html: string | undefined = (modalTemplates as Record<string, string>)[
			contentId
		];
		if (!html) {
			const source = document.getElementById(contentId);
			html = source?.innerHTML;
		}
		if (!html || !this.content || !this.overlay) return;

		this.content.innerHTML = html;
		this.endDrag();
		this.applyDragTransform(0, 0);
		this.overlay.style.display = "flex";
		const isCalendar = contentId === "calendar-modal-content";
		this.showWindowIfNeeded(
			isCalendar,
			isCalendar ? 300 : undefined,
			isCalendar ? 240 : undefined,
		);
		this.setupListeners(contentId, options);
		applyI18nToDom(this.content);
	}

	hide() {
		this.endDrag();
		this.applyDragTransform(0, 0);
		if (this.overlay) {
			this.overlay.style.display = "none";
		}
		if (isTauriAvailable()) {
			invoke("hide_modal_window").catch(() => {});
		}
	}

	setupListeners(contentId: string, options?: Record<string, unknown>) {
		if (contentId === "ghost-modal-content") {
			this.ghostHandlers.setupGhostListeners();
		} else if (contentId === "explorer-modal-content") {
			this.ghostHandlers.setupExplorerListeners(options);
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
			const appVerEl = this.content?.querySelector("#help-app-version");
			const tauriVerEl = this.content?.querySelector("#help-tauri-version");
			if (appVerEl || tauriVerEl) {
				void getAppVersionInfo().then((info) => {
					if (appVerEl) appVerEl.textContent = `v${info.appVersion}`;
					if (tauriVerEl) {
						tauriVerEl.textContent = info.tauriVersion
							? `v${info.tauriVersion}`
							: "WebView / Browser";
					}
				});
			}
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
