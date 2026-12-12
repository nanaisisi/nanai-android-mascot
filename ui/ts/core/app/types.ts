export interface AppSettings {
	shellScale?: string;
	balloonScale?: string;
	balloonTheme?: string;
	autoLoadGhost: boolean;
	enableNotifications: boolean;
	darkMode: boolean;
	alwaysOnTop: boolean;
	ghostSize: string;
	debugLevel: string;
	autoSwitchBalloonWithGhost: boolean;
	experimentalFlags?: Record<string, "default" | "enabled" | "disabled">;
	[key: string]: unknown;
}
