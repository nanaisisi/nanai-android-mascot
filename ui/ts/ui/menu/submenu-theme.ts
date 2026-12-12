/**
 * @file submenu-theme.ts
 * @brief シェルの descript.txt 由来のカスタムメニュー配色・背景ビットマップテーマ適用および画像プリロードモジュール
 */

import { assetCache, type CacheCategory } from "../../core/asset-cache.js";
import {
	type MenuShellItem,
	mergeShioriMenuTheme,
} from "../renderers/menu-theme-renderer.js";
import {
	resolveSidebarAlignment,
	resolveSidebarEdgeDataUrl,
} from "../renderers/sidebar-extension.js";

let applySubmenuThemeSeq = 0;
const lastSubmenuShellKeyByCategory = new Map<string, string | null>();

function preloadImage(
	url: string | null,
	category: CacheCategory = "menu-main",
): Promise<HTMLImageElement | null> {
	return assetCache.preload(url, category);
}

export function applyShellMenuTheme(
	activeShell: MenuShellItem | string | null | undefined,
	shioriResources?: Record<string, string> | null,
	scope = 0,
) {
	const seq = ++applySubmenuThemeSeq;
	const cacheCategory = assetCache.resolveMenuCategory(scope);
	const rootStyle = document.documentElement.style;
	const shellObj =
		activeShell && typeof activeShell === "object" ? activeShell : null;
	const shellKey = shellObj
		? `${shellObj.path || ""}|${shellObj.name || ""}`
		: "";
	const lastSubmenuShellKey =
		lastSubmenuShellKeyByCategory.get(cacheCategory) ?? null;
	if (lastSubmenuShellKey !== null && lastSubmenuShellKey !== shellKey) {
		assetCache.clear(cacheCategory);
	}
	lastSubmenuShellKeyByCategory.set(cacheCategory, shellKey);
	const theme = mergeShioriMenuTheme(shellObj?.menu_theme, shioriResources);
	const setOrRemove = (property: string, value: string | null | undefined) => {
		if (value) rootStyle.setProperty(property, value);
		else rootStyle.removeProperty(property);
	};

	setOrRemove("--balloon-bg", theme?.background_color);
	setOrRemove("--balloon-highlight-bg", theme?.foreground_color);
	setOrRemove(
		"--balloon-text-color",
		theme ? theme.background_font_color || theme.font_color || "#111111" : null,
	);
	setOrRemove(
		"--balloon-highlight-text",
		theme ? theme.foreground_font_color || "#ffffff" : null,
	);
	setOrRemove("--balloon-disable-text", theme?.disable_font_color);
	setOrRemove("--balloon-separator-color", theme?.separator_color);
	setOrRemove("--balloon-border-color", theme?.frame_color);
	setOrRemove("--balloon-font-family", theme?.font_name);
	if (theme?.font_height) {
		const h =
			typeof theme.font_height === "number"
				? `${theme.font_height}px`
				: String(theme.font_height).includes("px")
					? String(theme.font_height)
					: `${theme.font_height}px`;
		setOrRemove("--balloon-font-size", h);
	} else {
		setOrRemove("--balloon-font-size", null);
	}

	const shellPath = shellObj?.path?.replace(/\\/g, "/") || "";
	const tauriGlobal = globalThis as typeof globalThis & {
		__TAURI__?: {
			core?: {
				convertFileSrc?: (path: string) => string;
			};
		};
	};
	const resolveImg = (relativePath?: string | null) => {
		if (!relativePath) return null;
		const relStr = String(relativePath);
		if (
			relStr.startsWith("data:") ||
			relStr.startsWith("http://") ||
			relStr.startsWith("https://") ||
			relStr.startsWith("asset:")
		) {
			return relStr;
		}
		const fullPath = shellPath
			? `${shellPath}/${relStr.replace(/\\/g, "/")}`
			: relStr;
		return tauriGlobal.__TAURI__?.core?.convertFileSrc
			? tauriGlobal.__TAURI__.core.convertFileSrc(fullPath)
			: fullPath;
	};

	const bgUrl = resolveImg(theme?.background_bitmap);
	const fgUrl = resolveImg(theme?.foreground_bitmap);
	const sideUrl = resolveImg(theme?.sidebar_bitmap);

	void Promise.all([
		preloadImage(bgUrl, cacheCategory),
		preloadImage(fgUrl, cacheCategory),
		preloadImage(sideUrl, cacheCategory),
	]);

	const applyAlignment = (alignRaw: string | undefined, prefix: string) => {
		const align = String(alignRaw || "").toLowerCase();
		let pos = "left top";
		if (align.includes("right") && align.includes("bottom")) {
			pos = "right bottom";
		} else if (align.includes("right")) {
			pos = "right top";
		} else if (align.includes("center") && align.includes("bottom")) {
			pos = "center bottom";
		} else if (align.includes("center")) {
			pos = "center top";
		} else if (align.includes("bottom")) {
			pos = "left bottom";
		}
		let repeat = "repeat";
		if (align.includes("repeat-x") && align.includes("repeat-y")) {
			repeat = "repeat";
		} else if (align.includes("repeat-x")) {
			repeat = "repeat-x";
		} else if (align.includes("repeat-y")) {
			repeat = "repeat-y";
		} else if (align) {
			repeat = "no-repeat";
		}
		rootStyle.setProperty(`--${prefix}-position`, pos);
		rootStyle.setProperty(`--${prefix}-repeat`, repeat);
	};

	if (bgUrl) {
		rootStyle.setProperty("--menu-bg-image", `url("${bgUrl}")`);
		applyAlignment(theme?.background_alignment, "menu-bg");
	} else {
		if (theme) {
			rootStyle.setProperty("--menu-bg-image", "none");
		} else {
			rootStyle.removeProperty("--menu-bg-image");
		}
		rootStyle.removeProperty("--menu-bg-position");
		rootStyle.removeProperty("--menu-bg-repeat");
	}

	if (fgUrl) {
		rootStyle.setProperty("--menu-fg-image", `url("${fgUrl}")`);
		applyAlignment(theme?.foreground_alignment, "menu-fg");
	} else {
		if (theme) {
			rootStyle.setProperty("--menu-fg-image", "none");
		} else {
			rootStyle.removeProperty("--menu-fg-image");
		}
		rootStyle.removeProperty("--menu-fg-position");
		rootStyle.removeProperty("--menu-fg-repeat");
	}

	if (theme?.sidebar_color) {
		rootStyle.setProperty("--menu-sidebar-bg", theme.sidebar_color);
	} else {
		rootStyle.removeProperty("--menu-sidebar-bg");
	}

	document.body.classList.toggle("has-sidebar", Boolean(sideUrl));
	if (sideUrl) {
		rootStyle.setProperty("--menu-sidebar-image", `url("${sideUrl}")`);
		const sideStyle = resolveSidebarAlignment(theme?.sidebar_alignment);
		rootStyle.setProperty("--menu-sidebar-position", sideStyle.position);
		rootStyle.setProperty("--menu-sidebar-repeat", sideStyle.repeat);
		const applySidebarImageMetrics = (img: HTMLImageElement | null) => {
			if (img && img.naturalWidth > 0) {
				rootStyle.setProperty("--menu-sidebar-width", `${img.naturalWidth}px`);
			}
			if (!theme?.sidebar_color && sideStyle.repeat === "no-repeat") {
				resolveSidebarEdgeDataUrl(img, sideUrl, sideStyle.edge, (edgeUrl) => {
					if (seq !== applySubmenuThemeSeq) return;
					if (edgeUrl) {
						rootStyle.setProperty(
							"--menu-sidebar-edge-image",
							`url("${edgeUrl}")`,
						);
					} else {
						rootStyle.removeProperty("--menu-sidebar-edge-image");
					}
				});
			} else {
				rootStyle.removeProperty("--menu-sidebar-edge-image");
			}
		};
		const cachedImg = assetCache.get(sideUrl, cacheCategory);
		if (cachedImg && cachedImg.naturalWidth > 0) {
			applySidebarImageMetrics(cachedImg);
			document.body.classList.add("menu-theme-ready");
		} else {
			document.body.classList.remove("menu-theme-ready");
			return Promise.race([
				preloadImage(sideUrl, cacheCategory).then((loadedImg) => {
					if (seq !== applySubmenuThemeSeq) return;
					applySidebarImageMetrics(loadedImg);
					document.body.classList.add("menu-theme-ready");
				}),
				new Promise<void>((resolve) => {
					setTimeout(() => {
						if (seq === applySubmenuThemeSeq) {
							document.body.classList.add("menu-theme-ready");
						}
						resolve();
					}, 1000);
				}),
			]);
		}
	} else {
		rootStyle.removeProperty("--menu-sidebar-image");
		rootStyle.removeProperty("--menu-sidebar-edge-image");
		rootStyle.removeProperty("--menu-sidebar-position");
		rootStyle.removeProperty("--menu-sidebar-repeat");
		rootStyle.removeProperty("--menu-sidebar-width");
		document.body.classList.add("menu-theme-ready");
	}
}
