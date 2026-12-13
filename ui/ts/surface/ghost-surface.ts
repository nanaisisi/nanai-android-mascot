// @ts-nocheck
/**
 * @file ghost-surface.js
 * @brief サーフィスおよびキャラクター表示メソッド (GhostController mixin)
 */

import {
	applyAnimatedElementsCursor,
	type CursorAssetData,
	stopAnimatedCursor,
} from "../core/actions/balloon-descript/cursor-animator.js";
import { applyBalloonImageDimensions } from "../core/actions/balloon-theme/balloon-theme-apply.js";
import {
	applyCharacterScaleToDom,
	setProfileState,
} from "../core/app-settings.js";
import { AppConfig } from "../core/config.js";
import { requestBalloonContextMenu } from "../core/events/ui-bridge.js";
import {
	convertFileSrc,
	emit,
	invoke,
	isNativeMultiWindow,
	isOverlayWindow,
	isTauriAvailable,
} from "../core/tauri-helper.js";
import { reapplyAlignmentForScope } from "../ghost/command-handler/system/desktop.js";
import {
	updateCurrentGhostDisplay,
	updateGhostCharacter,
} from "./ghost-surface/ghost-surface-char.js";
import { applySurfaceImageToDom } from "./ghost-surface/ghost-surface-dom.js";
import { ghostSurfaceLoaderMethods } from "./ghost-surface/ghost-surface-loader.js";
import { notifySurfaceChangeEvents } from "./ghost-surface/ghost-surface-notify.js";
import { defaultSurfaceIdFallback } from "./shell-manifest.js";

export {
	updateCurrentGhostDisplay,
	updateGhostCharacter,
} from "./ghost-surface/ghost-surface-char.js";
export { applySurfaceImageToDom } from "./ghost-surface/ghost-surface-dom.js";
export { notifySurfaceChangeEvents } from "./ghost-surface/ghost-surface-notify.js";

const byId = (id) => document.getElementById(id);

/** サーフェス/キャラクター表示メソッド (GhostController に mixin) */
export const ghostSurfaceMethods = {
	...ghostSurfaceLoaderMethods,

	/**
	 * サーフィス表示を更新
	 * @this {import('../ghost/ghost.js').GhostController}
	 * @param {number|string} surfaceId
	 * @param {number} [scopeId]
	 * @param {Array<{ file: string, x: number, y: number, type: string }>|null} [extraLayers]
	 */
	async updateSurface(surfaceId, scopeId = 0, extraLayers = null) {
		const ghostName =
			this.currentGhost?.name || AppConfig.paths.fallbackGhostName;
		const ghostPath =
			this.currentGhost?.path ||
			`${AppConfig.paths.defaultGhostDir}/${ghostName}`;
		const shell = this.currentShell || AppConfig.paths.fallbackShellName;

		console.log(
			`🖼️ [Surface] updateSurface 呼び出し: scope=${scopeId}, surface=${surfaceId}, ghost=${ghostName}, shell=${shell}, tauri=${isTauriAvailable()}`,
		);

		const getScopeTarget = (sId) => {
			if (sId === 0) {
				return {
					selector: "#sakura-placeholder img",
					placeholder: byId("sakura-placeholder"),
					container: byId("ghost-display"),
					slot: byId("ghost-container") || byId("sakura-slot"),
					fallbackSurface: defaultSurfaceIdFallback(0),
					isMain: true,
				};
			}
			if (sId === 1) {
				return {
					selector: "#kero-placeholder img",
					placeholder: byId("kero-placeholder"),
					container: byId("kero-display"),
					slot: byId("kero-slot"),
					fallbackSurface: defaultSurfaceIdFallback(1),
					isMain: false,
				};
			}

			// 3キャラ目以降 (sId >= 2): 必要に応じて動的DOMスロット枠を作成
			let slotEl = byId(`char-slot-${sId}`);
			let containerEl = byId(`char-display-${sId}`);
			let placeholderEl = byId(`char-placeholder-${sId}`);

			if (
				!slotEl &&
				typeof document !== "undefined" &&
				typeof document.createElement === "function"
			) {
				const mainDisplay =
					document.querySelector(".main-display") ||
					document.querySelector(".container");
				if (mainDisplay) {
					slotEl = document.createElement("div");
					slotEl.id = `char-slot-${sId}`;
					slotEl.className = `character-slot char-slot-${sId}`;
					slotEl.style.display = "none";

					const balloonDisp = document.createElement("div");
					balloonDisp.id = `char-balloon-display-${sId}`;
					balloonDisp.className = `balloon-display char-balloon-${sId}`;
					balloonDisp.style.display = "none";
					balloonDisp.innerHTML = `<div class="balloon"><div class="balloon-text" id="char-balloon-text-${sId}"></div></div>`;
					balloonDisp.addEventListener(
						"contextmenu",
						(e: MouseEvent) => {
							e.preventDefault();
							e.stopPropagation();
							void requestBalloonContextMenu({
								x: e.clientX || 100,
								y: e.clientY || 100,
								screenX: e.screenX,
								screenY: e.screenY,
								scopeId: sId,
								app: this.app,
							});
						},
						true,
					);
					slotEl.appendChild(balloonDisp);

					if (isSinglePageUi() && !isOverlayWindow()) {
						const btm = this.app?.balloonThemeManager as
							| {
									loadSkinImages?: (
										theme: string,
										scopeId: number,
									) => Promise<string | null>;
							  }
							| undefined;
						const activeTheme = this.app?.currentBalloonTheme || "default";
						if (typeof btm?.loadSkinImages === "function") {
							void Promise.resolve(btm.loadSkinImages(activeTheme, sId))
								.then((scopeDataUrl) => {
									if (!scopeDataUrl) return;
									balloonDisp.style.setProperty(
										"--balloon-bg-image",
										`url("${scopeDataUrl}")`,
									);
									const inner = balloonDisp.querySelector(
										".balloon",
									) as HTMLElement | null;
									inner?.style?.setProperty?.(
										"--balloon-bg-image",
										`url("${scopeDataUrl}")`,
									);
									applyBalloonImageDimensions(scopeDataUrl, balloonDisp, false);
								})
								.catch(() => {});
						}
					}

					containerEl = document.createElement("div");
					containerEl.id = `char-display-${sId}`;
					containerEl.className = `ghost-display char-display-${sId}`;

					const charDiv = document.createElement("div");
					charDiv.className = "ghost-character";
					charDiv.id = `char-character-${sId}`;

					placeholderEl = document.createElement("span");
					placeholderEl.id = `char-placeholder-${sId}`;
					placeholderEl.className = "character-placeholder";

					charDiv.appendChild(placeholderEl);
					containerEl.appendChild(charDiv);
					slotEl.appendChild(containerEl);

					mainDisplay.appendChild(slotEl);

					try {
						this.app?.setupGhostInteractions?.(containerEl, sId);
					} catch (_e) {}
				}
			}

			return {
				selector: `#char-placeholder-${sId} img`,
				placeholder: placeholderEl || byId(`char-placeholder-${sId}`),
				container: containerEl || byId(`char-display-${sId}`),
				slot: slotEl || byId(`char-slot-${sId}`),
				fallbackSurface:
					this.app?.surfaceManager?.resolveDefaultSurfaceId?.(
						sId,
						this.currentGhost,
					) ?? defaultSurfaceIdFallback(sId),
				isMain: false,
			};
		};

		const target = getScopeTarget(scopeId);
		const { selector, placeholder, container, slot, fallbackSurface, isMain } =
			target;

		const isAnimationFrame = Array.isArray(extraLayers);
		this._surfaceSeq ??= {};
		this._surfaceSeq[scopeId] = (this._surfaceSeq[scopeId] ?? 0) + 1;
		const seq = this._surfaceSeq[scopeId];
		const isStale = () => this._surfaceSeq[scopeId] !== seq;

		if (!isAnimationFrame) {
			surfaceId =
				this.app?.surfaceManager?.resolveSurfaceNumber?.(surfaceId, scopeId) ??
				surfaceId;

			if (surfaceId === -1 || surfaceId === "-1") {
				this.app?.surfaceManager?.stopAnimations?.(scopeId);
				this.app?.surfaceManager?.setSurfaceId?.(-1, scopeId);
				this.currentSurfaces?.delete?.(scopeId);
				if (slot) slot.style.display = "none";
				if (container) container.style.visibility = "hidden";
				if (
					isTauriAvailable() &&
					isNativeMultiWindow() &&
					!(isOverlayWindow() && scopeId === 0)
				) {
					void emit(`update-subchar-image-${scopeId}`, {
						src: "",
						collisions: [],
					}).catch(() => {});
					void invoke("set_taskbar_preview_image", {
						scopeId,
						scope_id: scopeId,
						src: "",
					}).catch(() => {});
					if (scopeId >= 1) {
						await invoke("hide_subchar_window", {
							scopeId,
							scope_id: scopeId,
						}).catch(() => {});
					}
				}
				return;
			}

			this.app?.surfaceManager?.stopAnimations?.(scopeId);
			this.app?.surfaceManager?.setSurfaceId?.(surfaceId, scopeId);
		} else if (surfaceId === -1 || surfaceId === "-1") {
			return;
		}

		// Androidオーバーレイでは scope 0 がメインオーバーレイWebView自身に描画されるため、
		// 別ウィンドウへ委譲するのは scope >= 1 のみとする
		const useMultiWindow =
			isTauriAvailable() &&
			isNativeMultiWindow() &&
			!(isOverlayWindow() && scopeId === 0);
		if (useMultiWindow) {
			if (slot) slot.style.display = "none";
			if (container) container.style.display = "none";
			// 既存のウィンドウが開いていない初回等の初期化時のみshow_subchar_windowを先行要求
			// 通常のサーフィス変更や再読み込み時は、画像デコード後に実サイズと共にshow_subchar_windowが呼ばれるため、
			// ここでサイズなしのshow_subchar_windowを呼ぶことによる一瞬のデフォルトサイズ縮小・チラつきを防ぐ
			const isExistingSurface = Boolean(this.currentSurfaces?.has(scopeId));
			if (!isAnimationFrame && (!isExistingSurface || scopeId >= 1)) {
				await invoke("show_subchar_window", {
					scopeId,
					scope_id: scopeId,
				}).catch(() => {});
				if (isStale()) return null;
			}
		} else {
			if (slot && slot.style.display === "none") slot.style.display = "flex";
			if (container && container.style.display === "none")
				container.style.display = "flex";
			if (isMain) {
				if (container) container.style.visibility = "visible";
			}
		}

		const img = document.querySelector(selector);
		const domContext = {
			scopeId,
			surfaceId,
			ghostPath,
			shell,
			extraLayers,
			isStale,
			img,
			placeholder,
		};

		const applyImageSrc = (src, fallbackSrc = null, pnaSrc = null) =>
			applySurfaceImageToDom(this, src, fallbackSrc, pnaSrc, domContext);

		if (isTauriAvailable()) {
			const load = (id) =>
				this.loadSurfaceAsset("load_surface_image", ghostPath, shell, id);
			const loadPna = (id) =>
				this.loadSurfaceAsset("load_surface_pna", ghostPath, shell, id).catch(
					() => null,
				);

			let tauriResult = null;
			try {
				const [dataUrl, pnaUrl] = await Promise.all([
					load(surfaceId),
					loadPna(surfaceId),
				]);
				console.log(
					`✨ [Surface] Tauri サーフィスアセットロード成功: scope=${scopeId}, surface=${surfaceId}, hasData=${Boolean(dataUrl)}`,
				);
				tauriResult = await applyImageSrc(dataUrl, null, pnaUrl);
			} catch (err) {
				const sm = this.app?.surfaceManager;
				const hasElements = Boolean(
					sm?.elements?.[String(surfaceId)]?.length ||
						sm?.shellManifest?.surfaces?.[String(surfaceId)]?.elements?.length,
				);
				if (hasElements) {
					tauriResult = await applyImageSrc("", null, null);
				}
				if (!tauriResult) {
					console.warn(
						`⚠️ [Surface] load_surface_image 失敗 (scope=${scopeId}, surface=${surfaceId})、フォールバック(${fallbackSurface})へ移行:`,
						err,
					);
					if (fallbackSurface < 0) {
						if (img) img.style.display = "none";
						if (!isMain && container) container.style.visibility = "hidden";
						return null;
					}
					const hasFallbackElements = Boolean(
						sm?.elements?.[String(fallbackSurface)]?.length ||
							sm?.shellManifest?.surfaces?.[String(fallbackSurface)]?.elements
								?.length,
					);
					if (hasFallbackElements) {
						tauriResult = await applySurfaceImageToDom(this, "", null, null, {
							...domContext,
							surfaceId: fallbackSurface,
						});
					} else {
						try {
							const [fallbackUrl, fallbackPnaUrl] = await Promise.all([
								load(fallbackSurface),
								loadPna(fallbackSurface),
							]);
							tauriResult = await applySurfaceImageToDom(
								this,
								fallbackUrl,
								null,
								fallbackPnaUrl,
								{ ...domContext, surfaceId: fallbackSurface },
							);
						} catch (_err) {
							console.error(
								`❌ [Surface] サーフィスフォールバックも失敗 (scope=${scopeId}, fallback=${fallbackSurface}):`,
								_err,
							);
							if (img) img.style.display = "none";
							if (!isMain && slot) slot.style.display = "none";
							return null;
						}
					}
				}
			}

			if (!isAnimationFrame && this.app) {
				if (scopeId === 0 && img && img.naturalHeight > 0) {
					try {
						setProfileState(
							"nanai_sakura_natural_height",
							String(img.naturalHeight),
						);
					} catch (_e) {}
				}
				applyCharacterScaleToDom(this.app);
				if (!isAnimationFrame) {
					void reapplyAlignmentForScope(scopeId);
				}
				if (isOverlayWindow() && scopeId === 0 && container) {
					const fitW = Math.round(
						Number.parseFloat(container.style.width) ||
							container.clientWidth ||
							180,
					);
					const fitH = Math.round(
						Number.parseFloat(container.style.height) ||
							container.clientHeight ||
							320,
					);
					if (fitW > 0 && fitH > 0) {
						void invoke("resize_overlay_window", {
							width: fitW,
							height: fitH,
						}).catch(() => {});
					}
				}
			}
			await notifySurfaceChangeEvents(
				this,
				scopeId,
				surfaceId,
				img,
				isAnimationFrame,
			);
			if (this.currentGhost) {
				this.currentGhost.currentSurface = surfaceId;
			}
			if (!isAnimationFrame && !isStale()) {
				const sm = this.app?.surfaceManager as
					| {
							setAnimationFrameCallback?: (
								cb: (
									sid: number | string,
									sId: number,
									layers: unknown[],
								) => void,
							) => void;
							startAnimations?: (sid: number | string, sId: number) => void;
					  }
					| undefined;
				sm?.setAnimationFrameCallback?.((sid, sId, layers) =>
					this.updateSurface(sid, sId, layers),
				);
				sm?.startAnimations?.(surfaceId, scopeId);
			}
			return tauriResult;
		}

		const imgUrl = convertFileSrc(
			`${ghostPath}/shell/${shell}/surface${surfaceId}.png`,
		);
		console.log(
			`🌐 [Surface] Web非Tauri環境 サーフィスURL生成: scope=${scopeId}, url=${imgUrl}`,
		);
		const pnaUrl = convertFileSrc(
			`${ghostPath}/shell/${shell}/surface${surfaceId}.pna`,
		);
		const fallbackSvgUrl = convertFileSrc(
			`${ghostPath}/shell/${shell}/surface${fallbackSurface}.svg`,
		);
		const result = await applyImageSrc(imgUrl, fallbackSvgUrl, pnaUrl);
		if (!isAnimationFrame && this.app) {
			applyCharacterScaleToDom(this.app);
			void reapplyAlignmentForScope(scopeId);
		}

		// サーフィス切り替え完了時、UKADOC OnSurfaceChange / OnOtherSurfaceChange を通知
		await notifySurfaceChangeEvents(
			this,
			scopeId,
			surfaceId,
			img,
			isAnimationFrame,
		);

		if (this.currentGhost) {
			this.currentGhost.currentSurface = surfaceId;
		}

		return result;
	},

	async updateGhostCharacter(ghostName) {
		return updateGhostCharacter(this, ghostName);
	},

	updateCurrentGhostDisplay() {
		return updateCurrentGhostDisplay(this);
	},

	applyGhostCursor() {
		if (
			typeof document === "undefined" ||
			typeof document.querySelectorAll !== "function"
		)
			return;
		const cursors = this.currentGhost?.assets?.cursors;
		const slots = document.querySelectorAll<HTMLElement>(".character-slot");
		if (!Array.isArray(cursors) || cursors.length === 0) {
			stopAnimatedCursor("ghost-slot-cursor");
			for (const slot of slots) {
				slot.style.cursor = "";
			}
			return;
		}
		if (globalThis.__TAURI__) {
			void invoke<CursorAssetData | null>("load_cursor_asset", {
				baseKind: "path",
				file: cursors[0],
			})
				.then((asset) => {
					if (asset && Array.isArray(asset.frames) && asset.frames.length > 0) {
						applyAnimatedElementsCursor(
							"ghost-slot-cursor",
							slots,
							asset.frames,
						);
						return;
					}
					const fallback = `url("${convertFileSrc(cursors[0])}"), auto`;
					for (const slot of slots) {
						slot.style.cursor = fallback;
					}
				})
				.catch(() => {
					const fallback = `url("${convertFileSrc(cursors[0])}"), auto`;
					for (const slot of slots) {
						slot.style.cursor = fallback;
					}
				});
			return;
		}
		const cursorValue = `url("${convertFileSrc(cursors[0])}"), auto`;
		for (const slot of slots) {
			slot.style.cursor = cursorValue;
		}
	},
};
