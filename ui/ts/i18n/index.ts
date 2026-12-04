import {
	I18N_DICTIONARIES,
	type SupportedLocale,
	type UiLanguageSetting,
} from "./dictionaries.js";

export type { SupportedLocale, UiLanguageSetting };

let activeSetting: UiLanguageSetting = "auto";

export function detectSystemLocale(): SupportedLocale {
	if (
		typeof process !== "undefined" &&
		typeof process.env === "object" &&
		process.env?.VITEST
	) {
		return "ja";
	}
	if (
		typeof navigator !== "undefined" &&
		typeof navigator.language === "string"
	) {
		const lang = navigator.language.trim().toLowerCase();
		if (lang.startsWith("ja")) return "ja";
		if (lang.startsWith("en")) return "en";
	}
	return "ja";
}

export function resolveLocale(
	setting: UiLanguageSetting = activeSetting,
): SupportedLocale {
	if (setting === "ja" || setting === "en") {
		return setting;
	}
	return detectSystemLocale();
}

export function setUiLanguageSetting(setting: unknown): SupportedLocale {
	if (setting === "ja" || setting === "en" || setting === "auto") {
		activeSetting = setting;
	} else {
		activeSetting = "auto";
	}
	const resolved = resolveLocale(activeSetting);
	if (typeof document !== "undefined" && document.documentElement) {
		document.documentElement.setAttribute("lang", resolved);
	}
	return resolved;
}

export function getUiLanguageSetting(): UiLanguageSetting {
	return activeSetting;
}

export function t(
	key: string,
	fallbackOrLocale?: string | SupportedLocale,
): string {
	const locale =
		fallbackOrLocale === "ja" || fallbackOrLocale === "en"
			? fallbackOrLocale
			: resolveLocale();
	const dict = I18N_DICTIONARIES[locale] ?? I18N_DICTIONARIES.ja;
	if (key in dict) {
		return dict[key];
	}
	if (key in I18N_DICTIONARIES.ja) {
		return I18N_DICTIONARIES.ja[key];
	}
	return typeof fallbackOrLocale === "string" &&
		fallbackOrLocale !== "ja" &&
		fallbackOrLocale !== "en"
		? fallbackOrLocale
		: key;
}

export function applyI18nToDom(root?: ParentNode | null): void {
	const targetRoot =
		root ?? (typeof document !== "undefined" ? document : null);
	if (!targetRoot || typeof targetRoot.querySelectorAll !== "function") return;

	const locale = resolveLocale();
	for (const el of targetRoot.querySelectorAll<HTMLElement>("[data-i18n]")) {
		const key = el.dataset.i18n;
		if (key) {
			el.textContent = t(key, locale);
		}
	}
	for (const el of targetRoot.querySelectorAll<HTMLElement>(
		"[data-i18n-placeholder]",
	)) {
		const key = el.dataset.i18nPlaceholder;
		if (key && "placeholder" in el) {
			(el as HTMLInputElement).placeholder = t(key, locale);
		}
	}
	for (const el of targetRoot.querySelectorAll<HTMLElement>(
		"[data-i18n-title]",
	)) {
		const key = el.dataset.i18nTitle;
		if (key) {
			el.title = t(key, locale);
		}
	}
}
