import type { SubmenuSyncStatePatch } from "./context-menu-sync.js";
import type { MenuDispatcher } from "./menu-dispatcher.js";
import { renderSubmenuContent } from "./submenu-renderer.js";
import { type SubmenuStore, submenuStore } from "./submenu-store.js";

/**
 * Android / SinglePageUi 向けの既存 SSP メニュー横展開サブメニューコントローラ
 */
export class InlineSubmenuController {
	private readonly dispatcher: Pick<MenuDispatcher, "dispatchAction">;
	private readonly store: SubmenuStore;
	private activeType: string | null = null;
	private activeTrigger: Element | null = null;

	constructor(
		dispatcher: Pick<MenuDispatcher, "dispatchAction">,
		store: SubmenuStore = submenuStore,
	) {
		this.dispatcher = dispatcher;
		this.store = store;
	}

	isOpen(): boolean {
		return this.activeType !== null;
	}

	getActiveType(): string | null {
		return this.activeType;
	}

	updateData(patch: SubmenuSyncStatePatch): void {
		this.store.update(patch);

		if (this.activeType && this.activeTrigger) {
			const panelEl = document.getElementById("inline-submenu-panel");
			if (panelEl) {
				this.renderInto(this.activeType, panelEl);
				this.positionPanel(panelEl, this.activeTrigger);
			}
		}
	}

	toggle(menuType: string, triggerBtn: Element): boolean {
		if (this.activeType === menuType) {
			this.close(false);
			return false;
		}
		return this.open(menuType, triggerBtn);
	}

	open(menuType: string, triggerBtn: Element): boolean {
		const panelEl = document.getElementById("inline-submenu-panel");
		if (!panelEl) {
			return false;
		}

		if (this.activeTrigger && this.activeTrigger !== triggerBtn) {
			this.activeTrigger.setAttribute?.("aria-expanded", "false");
		}
		this.activeType = menuType;
		this.activeTrigger = triggerBtn;
		triggerBtn.setAttribute?.("aria-expanded", "true");

		panelEl.hidden = false;
		document.body?.classList?.add?.("is-submenu-open");

		this.renderInto(menuType, panelEl);
		panelEl.setAttribute?.("aria-busy", "false");
		this.positionPanel(panelEl, triggerBtn);

		if (this.store.needsSync(menuType)) {
			void this.dispatcher.dispatchAction("request-sync");
		}

		if (typeof panelEl.scrollTop === "number") {
			panelEl.scrollTop = 0;
		}

		return true;
	}

	close(restoreFocus = true): boolean {
		if (!this.activeType) {
			return false;
		}

		const prevTrigger = this.activeTrigger as
			| (Element & { focus?: (opts?: FocusOptions) => void })
			| null;
		prevTrigger?.setAttribute?.("aria-expanded", "false");

		const panelEl = document.getElementById("inline-submenu-panel");
		if (panelEl) {
			panelEl.hidden = true;
			panelEl.setAttribute?.("aria-busy", "true");
		}
		document.body?.classList?.remove?.("is-submenu-open");

		this.activeType = null;
		this.activeTrigger = null;

		if (restoreFocus) {
			prevTrigger?.focus?.({ preventScroll: true });
		}

		return true;
	}

	private positionPanel(panelEl: HTMLElement, triggerBtn: Element): void {
		if (!panelEl.style) return;
		const containerRect = document
			.querySelector(".menu-container")
			?.getBoundingClientRect?.();
		const sidebarRect = document
			.querySelector(".menu-sidebar")
			?.getBoundingClientRect?.();
		const triggerRect = triggerBtn.getBoundingClientRect?.();
		const panelRect = panelEl.getBoundingClientRect?.();

		const viewportW = globalThis.innerWidth || 460;
		const viewportH = globalThis.innerHeight || 580;
		const subW =
			panelRect && panelRect.width > 0 ? Math.ceil(panelRect.width) : 180;
		const subH =
			panelRect && panelRect.height > 0 ? Math.ceil(panelRect.height) : 240;

		const containerLeft = containerRect?.left ?? 0;
		const sidebarLeft =
			sidebarRect && sidebarRect.width > 0 ? sidebarRect.left : containerLeft;
		const menuLeft = Math.min(sidebarLeft, containerLeft);
		const menuRight =
			containerRect && containerRect.right > 0
				? containerRect.right
				: viewportW;

		const posX =
			viewportW - menuRight >= subW + 4
				? menuRight + 2
				: Math.max(2, menuLeft - subW - 2);
		const rawTop = triggerRect?.top ?? 0;
		const posY = Math.max(
			2,
			Math.min(rawTop, Math.max(2, viewportH - subH - 2)),
		);

		panelEl.style.left = `${Math.round(posX)}px`;
		panelEl.style.top = `${Math.round(posY)}px`;
	}

	private renderInto(menuType: string, panelEl: HTMLElement): void {
		const state = this.store.getState();
		renderSubmenuContent({
			currentSubmenuType: menuType,
			cachedGhosts: state.ghosts,
			currentGhostName: state.currentGhostName,
			cachedShells: state.shells,
			currentShellName: state.currentShellName,
			cachedDressup: this.store.getDressup(),
			dressupScope: state.dressupScope,
			cachedBalloons: state.balloons,
			currentBalloonTheme: state.currentBalloonTheme,
			cachedRecentGhosts: state.recentGhosts,
			cachedPlugins: state.plugins,
			cachedHeadlines: state.headlines,
			container: panelEl,
			skipDirectInvoke: true,
			hasSyncedBalloons: state.hasSyncedBalloons,
			hasSyncedShells: state.hasSyncedShells,
			currentShellScale: state.shellScale,
			currentBalloonScale: state.balloonScale,
			calendarState: state.calendar,
			dispatchSubmenuAction: (action, payload) => {
				this.close(false);
				void this.dispatcher.dispatchAction(action, payload);
			},
		});
	}
}
