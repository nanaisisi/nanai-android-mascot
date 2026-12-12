import type {
	BalloonMenuItem,
	DressupMenuPayload,
	RecentGhostInput,
} from "../renderers/menu-balloon-dressup-renderer.js";
import type {
	MenuGhostInput,
	MenuShellInput,
} from "../renderers/menu-ghost-shell-renderer.js";
import type {
	CalendarMenuState,
	SubmenuSyncStatePatch,
} from "./context-menu-sync.js";
import type { HeadlineMenuItem, PluginMenuItem } from "./submenu-renderer.js";

export interface SubmenuStoreState {
	ghosts: MenuGhostInput[];
	currentGhostName: string | null;
	shells: MenuShellInput[];
	currentShellName: string | null;
	dressupByScope: Map<number, DressupMenuPayload | null>;
	dressupScope: number;
	balloons: BalloonMenuItem[];
	currentBalloonTheme: string | null;
	recentGhosts: RecentGhostInput[];
	plugins: PluginMenuItem[];
	headlines: HeadlineMenuItem[];
	hasSyncedBalloons: boolean;
	hasSyncedShells: boolean;
	shellScale?: number;
	balloonScale?: number;
	calendar?: CalendarMenuState;
}

export type SubmenuStoreListener = (state: SubmenuStoreState) => void;

function createInitialState(
	initial?: Partial<SubmenuStoreState>,
): SubmenuStoreState {
	return {
		ghosts: initial?.ghosts ?? [],
		currentGhostName: initial?.currentGhostName ?? null,
		shells: initial?.shells ?? [],
		currentShellName: initial?.currentShellName ?? null,
		dressupByScope: new Map(initial?.dressupByScope),
		dressupScope: initial?.dressupScope ?? 0,
		balloons: initial?.balloons ?? [],
		currentBalloonTheme: initial?.currentBalloonTheme ?? null,
		recentGhosts: initial?.recentGhosts ?? [],
		plugins: initial?.plugins ?? [],
		headlines: initial?.headlines ?? [],
		hasSyncedBalloons: initial?.hasSyncedBalloons ?? false,
		hasSyncedShells: initial?.hasSyncedShells ?? false,
		shellScale: initial?.shellScale,
		balloonScale: initial?.balloonScale,
		calendar: initial?.calendar,
	};
}

/**
 * 独立サブメニューウィンドウ (submenu.ts) とインラインサブメニュー (InlineSubmenuController) で
 * 共有されるサブメニュー同期状態ストア。
 */
export class SubmenuStore {
	private state: SubmenuStoreState;
	private listeners = new Set<SubmenuStoreListener>();

	constructor(initial?: Partial<SubmenuStoreState>) {
		this.state = createInitialState(initial);
	}

	getState(): SubmenuStoreState {
		return { ...this.state };
	}

	getDressup(scope = this.state.dressupScope): DressupMenuPayload | null {
		return this.state.dressupByScope.get(scope) ?? null;
	}

	update(patch: SubmenuSyncStatePatch): void {
		if (patch.ghosts !== undefined) {
			this.state.ghosts = patch.ghosts;
		}
		if (patch.currentGhostName !== undefined) {
			this.state.currentGhostName = patch.currentGhostName;
		}
		if (patch.shells !== undefined) {
			this.state.shells = patch.shells;
			this.state.hasSyncedShells = true;
		}
		if (patch.currentShellName !== undefined) {
			this.state.currentShellName = patch.currentShellName;
		}
		if (patch.dressupScope !== undefined) {
			this.state.dressupScope = patch.dressupScope;
		}
		if (patch.dressup !== undefined) {
			this.state.dressupByScope.set(this.state.dressupScope, patch.dressup);
		}
		if (patch.balloons !== undefined) {
			this.state.balloons = patch.balloons;
			this.state.hasSyncedBalloons = true;
		}
		if (patch.currentBalloonTheme !== undefined) {
			this.state.currentBalloonTheme = patch.currentBalloonTheme;
		}
		if (patch.recentGhosts !== undefined) {
			this.state.recentGhosts = patch.recentGhosts;
		}
		if (patch.plugins !== undefined) {
			this.state.plugins = patch.plugins;
		}
		if (patch.headlines !== undefined) {
			this.state.headlines = patch.headlines;
		}
		if (patch.shellScale !== undefined) {
			this.state.shellScale = patch.shellScale;
		}
		if (patch.balloonScale !== undefined) {
			this.state.balloonScale = patch.balloonScale;
		}
		if (patch.calendar !== undefined) {
			this.state.calendar = patch.calendar;
		}

		for (const listener of this.listeners) {
			listener(this.state);
		}
	}

	needsSync(menuType: string): boolean {
		return (
			((menuType === "ghost" || menuType === "call-ghost") &&
				this.state.ghosts.length === 0) ||
			(menuType === "shell" &&
				(!this.state.hasSyncedShells || this.state.shells.length === 0)) ||
			(menuType === "dressup" && !this.getDressup(this.state.dressupScope)) ||
			(menuType === "balloon" && this.state.balloons.length === 0) ||
			((menuType === "recent" || menuType === "ghost-history") &&
				this.state.recentGhosts.length === 0) ||
			((menuType === "plugin" || menuType === "plugins") &&
				this.state.plugins.length === 0)
		);
	}

	subscribe(listener: SubmenuStoreListener): () => void {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}

	reset(): void {
		this.state = createInitialState();
		for (const listener of this.listeners) {
			listener(this.state);
		}
	}
}

export const submenuStore = new SubmenuStore();
