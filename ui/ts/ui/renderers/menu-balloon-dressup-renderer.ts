import { getProfileState } from "../../core/app-settings.js";
import type { MenuRendererContext } from "./menu-ghost-shell-renderer.js";

export interface BalloonMenuItem {
	dir_name?: string;
	name?: string;
	is_private?: boolean;
	path?: string;
	[key: string]: unknown;
}

export interface DressupCategoryPart {
	part: string;
	on?: boolean;
	number?: number;
	thumbnail?: string | null;
}

export interface DressupCategory {
	category: string;
	options?: string[];
	parts: DressupCategoryPart[];
}

export interface DressupScopeData {
	categories?: DressupCategory[];
}

export interface DressupMenuPayload {
	sakura?: DressupScopeData | null;
	kero?: DressupScopeData | null;
	categories?: DressupCategory[];
}

export interface RecentGhostItem {
	name?: string;
	hasSubmenu?: boolean;
	subitems?: unknown[];
	shells?: unknown[];
	action?: string;
	[key: string]: unknown;
}

export type RecentGhostInput = string | RecentGhostItem | null | undefined;

export interface DressupMenuContext extends MenuRendererContext {
	dressupData: DressupMenuPayload | null;
}

/**
 * @file menu-balloon-dressup-renderer.js
 * @brief バルーン、着せ替え、最近使ったものサブメニューの描画ロジック
 */
export const menuBalloonDressupRenderer = {
	/**
	 * @param {BalloonMenuItem[] | null | undefined} balloons
	 * @param {string | null | undefined} currentBalloonTheme
	 */
	renderBalloonSubmenu(
		this: DressupMenuContext,
		balloons: BalloonMenuItem[] | null | undefined,
		currentBalloonTheme?: string | null,
	) {
		const container = document.getElementById("balloon-submenu");
		if (!container) return;

		const activeTheme =
			currentBalloonTheme ||
			(typeof document !== "undefined"
				? document.documentElement.getAttribute("data-balloon-theme")
				: null) ||
			getProfileState("nanai_balloon_theme") ||
			"nam";

		container.innerHTML = `
			<button type="button" class="menu-item" id="balloon-cycle-btn">
				<span class="menu-item-indicator">🔄</span>
				<span class="menu-item-label">次のスキンへ切り替え</span>
			</button>
			<div class="menu-separator"></div>
		`;

		const cycleBtn = container.querySelector("#balloon-cycle-btn");
		if (cycleBtn) {
			cycleBtn.addEventListener("click", () => {
				this.dispatcher.dispatchAction("balloon-cycle");
			});
		}

		if (balloons && balloons.length > 0) {
			// SSP 2.9.54: 専用バルーンを最上部に並べ、共有バルーンとの間に水平線区切りを入れる
			const privateBalloons = balloons.filter((b) => Boolean(b.is_private));
			const sharedBalloons = balloons.filter((b) => !b.is_private);
			const orderedGroups =
				privateBalloons.length > 0 && sharedBalloons.length > 0
					? [privateBalloons, sharedBalloons]
					: [balloons];

			orderedGroups.forEach((group, groupIndex) => {
				if (groupIndex > 0) {
					const sep = document.createElement("div");
					sep.className = "menu-separator";
					container.appendChild(sep);
				}
				group.forEach((balloon) => {
					const currentNorm = String(activeTheme || "")
						.trim()
						.toLowerCase();
					const balloonDir = String(balloon.dir_name || "")
						.trim()
						.toLowerCase();
					const balloonName = String(balloon.name || "")
						.trim()
						.toLowerCase();
					const isCurrent =
						currentNorm === balloonDir || currentNorm === balloonName;

					const btn = document.createElement("button");
					btn.type = "button";
					btn.className = `menu-item${isCurrent ? " is-current" : ""}`;
					btn.dataset.action = `balloon-theme-${balloon.dir_name}`;
					btn.innerHTML = `<span class="menu-item-indicator">${isCurrent ? "✓" : ""}</span><span class="menu-item-label">${balloon.name}</span>`;

					btn.addEventListener("click", () => {
						this.dispatcher.dispatchAction(`balloon-theme-${balloon.dir_name}`);
					});
					container.appendChild(btn);
				});
			});
		} else {
			const fallbackThemes = [
				{ id: "nam", label: "NAMデフォルト+" },
				{ id: "nam_vertical", label: "NAMデフォルト+(頭上)" },
			];
			fallbackThemes.forEach((t) => {
				const currentNorm = String(activeTheme || "")
					.trim()
					.toLowerCase();
				const isCurrent =
					currentNorm === t.id.toLowerCase() ||
					currentNorm === t.label.toLowerCase();

				const btn = document.createElement("button");
				btn.type = "button";
				btn.className = `menu-item${isCurrent ? " is-current" : ""}`;
				btn.dataset.action = `balloon-theme-${t.id}`;
				btn.innerHTML = `<span class="menu-item-indicator">${isCurrent ? "✓" : ""}</span><span class="menu-item-label">${t.label}</span>`;

				btn.addEventListener("click", () => {
					this.dispatcher.dispatchAction(`balloon-theme-${t.id}`);
				});
				container.appendChild(btn);
			});
		}
	},

	/**
	 * @param {DressupMenuPayload | null | undefined} dressup
	 * @param {number} [scope]
	 */
	renderDressupSubmenu(
		this: DressupMenuContext,
		dressup?: DressupMenuPayload | null,
		scope = 0,
	) {
		const container = document.getElementById("dressup-submenu");
		if (!container) return;

		if (dressup) {
			this.dressupData = dressup;
		}

		container.innerHTML = "";

		const data =
			scope === 0
				? this.dressupData?.sakura
				: scope === 1
					? this.dressupData?.kero
					: undefined;
		const categories = data?.categories ?? [];
		if (categories.length === 0) {
			const empty = document.createElement("div");
			empty.className = "menu-item is-disabled";
			empty.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label">(着せ替えパーツなし)</span>`;
			container.appendChild(empty);
			return;
		}

		for (const cat of categories) {
			const label = document.createElement("div");
			label.className = "menu-item is-disabled";
			const labelIndicator = document.createElement("span");
			labelIndicator.className = "menu-item-indicator";
			const labelText = document.createElement("span");
			labelText.className = "menu-item-label";
			const bold = document.createElement("b");
			bold.textContent = cat.category;
			labelText.appendChild(bold);
			label.appendChild(labelIndicator);
			label.appendChild(labelText);
			container.appendChild(label);

			for (const part of cat.parts) {
				const btn = document.createElement("button");
				btn.type = "button";
				btn.className = `menu-item${part.on ? " is-current" : ""}`;
				btn.dataset.category = cat.category;
				btn.dataset.part = part.part;
				const partIndicator = document.createElement("span");
				partIndicator.className = "menu-item-indicator";
				partIndicator.textContent = part.on ? "✓" : "";
				const partLabel = document.createElement("span");
				partLabel.className = "menu-item-label";
				partLabel.textContent = part.part;
				btn.appendChild(partIndicator);
				btn.appendChild(partLabel);
				btn.addEventListener("click", () => {
					this.dispatcher.dispatchAction("dressup-toggle", {
						category: cat.category,
						part: part.part,
						scope,
					});
				});
				container.appendChild(btn);
			}
		}
	},

	/**
	 * @param {RecentGhostInput[]} [recentGhosts]
	 */
	renderRecentSubmenu(
		this: DressupMenuContext,
		recentGhosts: RecentGhostInput[] = [],
	) {
		const container = document.getElementById("recent-submenu");
		if (!container) return;

		container.innerHTML = "";

		if (!recentGhosts || recentGhosts.length === 0) {
			const empty = document.createElement("div");
			empty.className = "menu-item is-disabled";
			empty.innerHTML = `<span class="menu-item-indicator"></span><span class="menu-item-label">(履歴はありません)</span>`;
			container.appendChild(empty);
			return;
		}

		recentGhosts.forEach((item) => {
			const ghostName = typeof item === "string" ? item : item?.name || "";
			const hasSub =
				typeof item === "object" &&
				item !== null &&
				(item.hasSubmenu ||
					(item.subitems && item.subitems.length > 0) ||
					(item.shells && item.shells.length > 0));

			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = `menu-item${hasSub ? " has-submenu" : ""}`;
			if (hasSub) {
				btn.setAttribute("aria-haspopup", "true");
			}
			btn.dataset.ghostName = ghostName;
			btn.innerHTML = `<span class="menu-item-indicator">🕘</span><span class="menu-item-label">${ghostName}</span>`;

			btn.addEventListener("click", () => {
				const action =
					typeof item === "object" && item?.action
						? item.action
						: "recent-ghost";
				this.dispatcher.dispatchAction(
					action,
					typeof item === "object" ? item : ghostName,
				);
			});
			container.appendChild(btn);
		});
	},
};
