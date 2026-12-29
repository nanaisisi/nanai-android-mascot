/**
 * @file modal-types.ts
 * @brief Shared modal manager interfaces to avoid circular dependencies
 */

export interface AppModalTarget {
	ghostController?: {
		currentGhost?: { name?: string } | null;
		ghosts?: Array<{ name?: string; craftman?: string }> | null;
		scanGhosts?: () => Promise<unknown>;
		selectGhost?: (name: string) => Promise<unknown>;
		sendShioriEvent?: (event: string, args?: unknown[]) => Promise<unknown>;
		sendShioriNotify?: (
			event: string,
			references?: unknown[],
		) => Promise<unknown>;
	} | null;
	calendarSkins?: string[];
	calendarSkinPaths?: string[];
	calendarSkinInfoMap?: Record<
		string,
		{
			name: string;
			dir_name: string;
			path: string;
			descript?: Record<string, string>;
		}
	>;
	calendarPlugins?: string[];
	calendarPluginPaths?: string[];
	currentBalloonTheme?: string | null;
	availableBalloons?: Array<{
		name?: string;
		dir_name?: string;
		path?: string;
		is_private?: boolean;
		descript?: Record<string, string>;
		[key: string]: unknown;
	}> | null;
	scanBalloons?: (ghostName?: string) => Promise<unknown>;
	settings?: {
		autoLoadGhost?: boolean;
		darkMode?: boolean;
		shellScale?: string;
		balloonScale?: string;
		[key: string]: unknown;
	} | null;
	setBalloonTheme?: (theme: string) => void;
	saveSettings?: () => void;
	syncSettingsFromProfileBackend?: () => Promise<void>;
	applySettings?: () => void;
	showBalloon?: (text: string) => void;
	hideBalloon?: () => void;
	playSakuraScript?: (script: string) => void;
}

export interface ModalManagerHost {
	app: AppModalTarget | null;
	overlay: HTMLElement | null;
	content: HTMLElement | null;
	hide(): void;
	showNotification(title: string, message: string, isError?: boolean): void;
}
