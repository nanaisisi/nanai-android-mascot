import { invoke } from "../../tauri-helper.js";
import { wasmBridge } from "../../wasm-bridge.js";
import {
	applyAnimatedCssVarCursor,
	type CursorAssetData,
} from "./cursor-animator.js";

/**
 * @file assets.js
 * @brief バルーン画像・矢印・マーカー・カーソル・アルファ・推奨ゴースト設定反映 (UKADOC準拠)
 * // [descript.txt（Balloonの）]: Balloon descript.txt アセット・画像属性バインディング
 */
/**
 * OS/システムロケールに基づく既定文字コードの判定 (UKADOC 規格「OSの標準設定」準拠)
 */
export function getOSSystemDefaultCharset(): string {
	if (typeof navigator !== "undefined" && navigator.language) {
		const lang = navigator.language.toLowerCase();
		if (lang.startsWith("ja")) {
			return "Shift_JIS"; // 日本語 OS システムロケール (CP932)
		}
		if (lang.startsWith("zh-cn") || lang === "zh") {
			return "GBK"; // 簡体字中国語 OS システムロケール (CP936)
		}
		if (lang.startsWith("zh-tw") || lang.startsWith("zh-hk")) {
			return "Big5"; // 繁体字中国語 OS システムロケール (CP950)
		}
		if (lang.startsWith("ko")) {
			return "EUC-KR"; // 韓国語 OS システムロケール (CP949)
		}
	}
	return "Shift_JIS"; // 伺か/SSP エコシステム既定値
}

/**
 * [推奨の意味] [recommended.ghost,ゴースト名] [recommended.ghost.path,パス] の検証関数 (WASM駆動)
 */
export function verifyRecommendedGhost(
	props: Record<string, string>,
	currentGhostName = "",
	currentGhostPath = "",
): { isRecommended: boolean; warning?: string } {
	if (wasmBridge.isReady()) {
		const res = wasmBridge.validateBalloonDescript(
			props,
			currentGhostName,
			currentGhostPath,
		);
		if (res && typeof res === "object") {
			const r = res as Record<string, unknown>;
			const isRec = Boolean(r.isRecommended ?? r.is_recommended);
			const warnMsg = (r.warningMessage ?? r.warning_message ?? r.warning) as
				| string
				| undefined;
			if (!isRec && warnMsg) {
				console.warn(warnMsg);
			}
			return { isRecommended: isRec, warning: warnMsg || undefined };
		}
	}

	const recGhost = props["recommended.ghost"];
	const recPath = props["recommended.ghost.path"];

	if (!recGhost && !recPath) {
		return { isRecommended: true };
	}

	let matchesGhost = true;
	let matchesPath = true;

	if (recGhost && currentGhostName) {
		matchesGhost = currentGhostName.toLowerCase() === recGhost.toLowerCase();
	}

	if (recPath && currentGhostPath) {
		const normRec = recPath.replace(/\\/g, "/").toLowerCase();
		const normCur = currentGhostPath.replace(/\\/g, "/").toLowerCase();
		matchesPath = normCur.endsWith(normRec);
	}

	const isRecommended = matchesGhost && matchesPath;
	if (!isRecommended) {
		const target = recGhost || recPath || "";
		const warning = `⚠️ [Balloon Warning] このバルーンスキンは専用/推奨ゴースト「${target}」向けに特化して作られています。現在のゴースト「${currentGhostName || "不明"}」で使用すると表示が狂う場合があります。`;
		console.warn(warning);
		return { isRecommended: false, warning };
	}

	return { isRecommended: true };
}

interface TauriCoreWithConvert {
	convertFileSrc?: (path: string) => string;
}

function resolveBalloonAssetUrl(fullPath: string): string {
	const tauriCore = (
		globalThis.__TAURI__ as { core?: TauriCoreWithConvert } | undefined
	)?.core;
	return tauriCore?.convertFileSrc
		? tauriCore.convertFileSrc(fullPath)
		: fullPath;
}

export function applyMarkerChromaKey(
	dataUrl: string,
	options: { useSelfAlpha?: boolean } = {},
): Promise<string> {
	const useSelfAlpha = Boolean(options.useSelfAlpha);
	return new Promise((resolve) => {
		if (typeof Image === "undefined" || typeof document === "undefined") {
			resolve(dataUrl);
			return;
		}
		const img = new Image();
		img.onerror = () => resolve(dataUrl);
		img.onload = () => {
			try {
				const w = img.naturalWidth || img.width;
				const h = img.naturalHeight || img.height;
				if (!w || !h) return resolve(dataUrl);
				const canvas = document.createElement("canvas");
				canvas.width = w;
				canvas.height = h;
				const ctx = canvas.getContext("2d", { willReadFrequently: true });
				if (!ctx) return resolve(dataUrl);
				ctx.drawImage(img, 0, 0);
				const imgData = ctx.getImageData(0, 0, w, h);
				const d = imgData.data;
				const bytes = new Uint8Array(d.buffer);
				const wasmSuccess = wasmBridge.processChromaKey(
					bytes,
					w,
					h,
					null,
					useSelfAlpha,
					false,
				);
				if (!wasmSuccess) {
					let hasTransparentPixels = false;
					for (let i = 3; i < d.length; i += 4) {
						if (d[i] < 255) {
							hasTransparentPixels = true;
							break;
						}
					}
					if (!useSelfAlpha && !hasTransparentPixels && d.length >= 4) {
						const [kr, kg, kb] = [d[0], d[1], d[2]];
						const isPureGreenCorner = kr === 0 && kg >= 220 && kb === 0;
						for (let i = 0; i < d.length; i += 4) {
							const r = d[i];
							const g = d[i + 1];
							const b = d[i + 2];
							if (
								(r === kr && g === kg && b === kb) ||
								(isPureGreenCorner && r <= 35 && g >= 220 && b <= 35)
							) {
								d[i + 3] = 0;
							}
						}
					}
				}
				ctx.putImageData(imgData, 0, 0);
				resolve(canvas.toDataURL("image/png"));
			} catch {
				resolve(dataUrl);
			}
		};
		img.src = dataUrl;
	});
}

export function applyAssetProperties(
	root: HTMLElement,
	props: Record<string, string>,
	instance: {
		rgbFromComponents?: (
			props: Record<string, string>,
			base: string,
		) => string | null;
		applyBalloonDescript?: (props?: unknown) => void;
		balloonDpiScale?: number;
		balloonUserScale?: unknown;
		currentBalloonTheme?: unknown;
		elements?: { balloonDisplay: HTMLElement | null };
		onlineMarkerInterval?: unknown;
	},
) {
	const p = props;

	// [descript.txt（Balloonの）]: props
	// [readme,ファイル名]: props["readme"]
	if (p.readme) root.style.setProperty("--balloon-readme", p.readme);

	// [readme.charset,文字コード]: props["readme.charset"] (未指定時はハードコードせず None / システム設定に委ねる)
	const readmeCharset = p["readme.charset"] || p.charset || "";
	root.style.setProperty("--balloon-readme-charset", readmeCharset);

	// [推奨の意味], [recommended.ghost,ゴースト名], [recommended.ghost.path,パス]:
	if (p["recommended.ghost"]) {
		root.style.setProperty(
			"--balloon-recommended-ghost",
			p["recommended.ghost"],
		);
	}
	if (p["recommended.ghost.path"]) {
		root.style.setProperty(
			"--balloon-recommended-ghost-path",
			p["recommended.ghost.path"],
		);
	}

	const currentGhostName = (instance as Record<string, unknown>)
		?.currentGhostName as string | undefined;
	const currentGhostPath = (instance as Record<string, unknown>)
		?.currentGhostPath as string | undefined;
	const checkResult = verifyRecommendedGhost(
		p,
		currentGhostName,
		currentGhostPath,
	);
	if (!checkResult.isRecommended && checkResult.warning) {
		root.style.setProperty(
			"--balloon-recommended-warning",
			checkResult.warning,
		);
	} else if (typeof root.style.removeProperty === "function") {
		root.style.removeProperty("--balloon-recommended-warning");
	} else {
		root.style.setProperty("--balloon-recommended-warning", "");
	}

	const MARKER_SIZE_VARS: Record<string, [string, string]> = {
		"--balloon-marker-image": [
			"--balloon-marker-width",
			"--balloon-marker-height",
		],
		"--balloon-sstpmarker-image": [
			"--balloon-sstpmarker-width",
			"--balloon-sstpmarker-height",
		],
		"--balloon-online-image": [
			"--balloon-online-width",
			"--balloon-online-height",
		],
		"--balloon-clickwait-image": [
			"--balloon-clickwait-width",
			"--balloon-clickwait-height",
		],
	};

	const syncMarkerImageDimensions = (cssVarName: string, url: string) => {
		const sizeVars = MARKER_SIZE_VARS[cssVarName];
		if (!sizeVars || !url || typeof Image !== "function") return;
		const cleanUrl = url.replace(/^url\(["']?/, "").replace(/["']?\)$/, "");
		if (!cleanUrl) return;
		const [widthVar, heightVar] = sizeVars;
		const img = new Image();
		img.onload = () => {
			if (img.naturalWidth > 0 && img.naturalHeight > 0) {
				root.style.setProperty(widthVar, `${img.naturalWidth}px`);
				root.style.setProperty(heightVar, `${img.naturalHeight}px`);
			}
		};
		img.src = cleanUrl;
	};

	const preloadBalloonAsset = (url: string | null) => {
		if (!url || typeof Image === "undefined") return;
		const cleanUrl = url.replace(/^url\(["']?/, "").replace(/["']?\)$/, "");
		if (!cleanUrl) return;
		const img = new Image();
		img.onload = () => {
			if (img.decode) void img.decode().catch(() => {});
		};
		img.src = cleanUrl;
	};

	const markerUseSelfAlpha =
		p.use_self_alpha === "1" || p.use_self_alpha?.toLowerCase() === "true";

	// 透過情報を持たない画像 (BMP / 不透明 PNG) は、UKADOC 規定どおり左上 (0,0) の
	// ピクセルと同色の画素を透過扱いにする。アルファを持つ画像はそのまま使う。
	const applyTopLeftKey = (dataUrl: string): Promise<string> =>
		applyMarkerChromaKey(dataUrl, { useSelfAlpha: markerUseSelfAlpha });

	const setFallbackAsset = (
		theme: string,
		file: string,
		cssVarName: string,
		applyChromaKey = false,
	) => {
		const url = resolveBalloonAssetUrl(`assets/balloon/${theme}/${file}`);
		if (applyChromaKey) {
			void applyTopLeftKey(url).then((keyed) => {
				preloadBalloonAsset(keyed);
				root.style.setProperty(cssVarName, `url("${keyed}")`);
				syncMarkerImageDimensions(cssVarName, keyed);
			});
			return;
		}
		preloadBalloonAsset(url);
		root.style.setProperty(cssVarName, `url("${url}")`);
		syncMarkerImageDimensions(cssVarName, url);
	};

	const setBalloonImage = (
		propName: string,
		cssVarName: string,
		options?: { applyChromaKey?: boolean },
	) => {
		const filename = p[propName];
		const applyChromaKey = Boolean(options?.applyChromaKey);
		if (filename) {
			const themeName = (instance?.currentBalloonTheme as string) || "default";
			if (typeof invoke === "function") {
				void invoke("load_balloon_image", { name: themeName, file: filename })
					.then((dataUrl) => {
						if (dataUrl) {
							if (applyChromaKey) {
								void applyTopLeftKey(dataUrl as string).then((keyed) => {
									preloadBalloonAsset(keyed);
									root.style.setProperty(cssVarName, `url("${keyed}")`);
									syncMarkerImageDimensions(cssVarName, keyed);
								});
							} else {
								preloadBalloonAsset(dataUrl as string);
								root.style.setProperty(cssVarName, `url("${dataUrl}")`);
								syncMarkerImageDimensions(cssVarName, dataUrl as string);
							}
						}
					})
					.catch(() => {
						setFallbackAsset(themeName, filename, cssVarName, applyChromaKey);
					});
			} else {
				setFallbackAsset(themeName, filename, cssVarName, applyChromaKey);
			}
		}
	};
	// [arrow.filename,ファイル名]: UKADOC 準拠ベース名展開 (拡張子なし -> arrow0=上 / arrow1=下)
	const scopeId: number =
		((instance as Record<string, unknown>)?.scopeId as number) ??
		((instance as Record<string, unknown>)?.currentScopeId as number) ??
		0;
	const defaultArrowBase = p["arrow.filename"]
		? p["arrow.filename"]
		: scopeId === 1
			? "arrowk"
			: scopeId >= 2
				? `arrowp${scopeId}def`
				: "arrows";

	const arrowBaseName = defaultArrowBase.replace(/\.(png|bmp|jpg|jpeg)$/i, "");
	const themeName = (instance?.currentBalloonTheme as string) || "default";

	const resolveAndSetArrow = (
		file: string,
		cssVar: string,
		fallbackFile?: string,
	) => {
		if (typeof invoke === "function") {
			void invoke("load_balloon_image", { name: themeName, file })
				.then((dataUrl) => {
					if (dataUrl) {
						void applyTopLeftKey(dataUrl as string).then((keyed) => {
							preloadBalloonAsset(keyed);
							root.style.setProperty(cssVar, `url("${keyed}")`);
							root.style.setProperty("--balloon-arrow-display", "block");
						});
					} else if (fallbackFile && fallbackFile !== file) {
						resolveAndSetArrow(fallbackFile, cssVar);
					}
				})
				.catch(() => {
					if (fallbackFile && fallbackFile !== file) {
						resolveAndSetArrow(fallbackFile, cssVar);
					} else {
						setFallbackAsset(themeName, file, cssVar);
					}
				});
		} else {
			setFallbackAsset(themeName, file, cssVar);
		}
	};

	if (p["arrow.filename"]) {
		root.style.setProperty("--balloon-arrow-display", "block");
		resolveAndSetArrow(
			`${arrowBaseName}0.png`,
			"--balloon-arrow0-image",
			"arrows0.png",
		);
		resolveAndSetArrow(
			`${arrowBaseName}1.png`,
			"--balloon-arrow1-image",
			"arrows1.png",
		);
	} else {
		resolveAndSetArrow(
			`${arrowBaseName}0.png`,
			"--balloon-arrow0-image",
			"arrows0.png",
		);
		resolveAndSetArrow(
			`${arrowBaseName}1.png`,
			"--balloon-arrow1-image",
			"arrows1.png",
		);
	}
	setBalloonImage("balloon.image", "--balloon-bg-image");
	setBalloonImage("arrow.filename", "--balloon-arrow-image");
	// [clickwaitmarker.filename,ファイル名]:
	if (p["clickwaitmarker.filename"]) {
		setBalloonImage("clickwaitmarker.filename", "--balloon-clickwait-image", {
			applyChromaKey: true,
		});
	} else if (typeof invoke === "function") {
		void invoke("load_balloon_ui_asset", {
			name: themeName,
			stem: "clickwait",
			scopeId,
		})
			.then((dataUrl) => {
				if (dataUrl) {
					void applyTopLeftKey(dataUrl as string).then((keyed) => {
						preloadBalloonAsset(keyed);
						root.style.setProperty(
							"--balloon-clickwait-image",
							`url("${keyed}")`,
						);
					});
				}
			})
			.catch(() => {});
	}

	if (typeof invoke === "function") {
		const uiButtonAssets: ReadonlyArray<{
			stems: readonly string[];
			prefix: string;
		}> = [
			{ stems: ["ok_button", "ok_up"], prefix: "--balloon-ok-button" },
			{
				stems: ["cancel_button", "cancel_up"],
				prefix: "--balloon-cancel-button",
			},
			{ stems: ["mode_button", "mode_up"], prefix: "--balloon-mode-button" },
		];
		const resolveButtonAsset = async (
			stems: readonly string[],
			prefix: string,
		) => {
			for (const stem of stems) {
				try {
					const dataUrl = await invoke<string | null>("load_balloon_ui_asset", {
						name: themeName,
						stem,
						scopeId,
					});
					if (!dataUrl) continue;
					const keyed = await applyTopLeftKey(dataUrl);
					preloadBalloonAsset(keyed);
					root.style.setProperty(`${prefix}-image`, `url("${keyed}")`);
					root.style.setProperty(`${prefix}-text-color`, "transparent");
					if (typeof Image !== "undefined") {
						const dimImg = new Image();
						dimImg.onload = () => {
							const w = dimImg.naturalWidth || dimImg.width;
							const h = dimImg.naturalHeight || dimImg.height;
							if (w > 0 && h > 0) {
								root.style.setProperty(`${prefix}-width`, `${w}px`);
								root.style.setProperty(`${prefix}-height`, `${h}px`);
							}
						};
						dimImg.src = keyed;
					}
					return;
				} catch {}
			}
			root.style.removeProperty?.(`${prefix}-image`);
			root.style.removeProperty?.(`${prefix}-width`);
			root.style.removeProperty?.(`${prefix}-height`);
			root.style.removeProperty?.(`${prefix}-text-color`);
		};
		for (const { stems, prefix } of uiButtonAssets) {
			void resolveButtonAsset(stems, prefix);
		}
	}

	// [marker.filename,ファイル名] または UKADOC 標準マーカー (`markers.png`, `markerk.png`, `markerp*def.png`, `marker.png`)
	const defaultMarkerFile = p["marker.filename"]
		? p["marker.filename"]
		: scopeId === 1
			? "markerk.png"
			: scopeId >= 2
				? `markerp${scopeId}def.png`
				: "markers.png";

	if (root.dataset) {
		delete root.dataset.hasBalloonMarker;
	}
	const resolveAssetChain = (candidates: string[], cssVar: string) => {
		const uniqueCandidates = [...new Set(candidates.filter(Boolean))];
		const tryNext = (index: number) => {
			const file = uniqueCandidates[index];
			if (!file) return;
			if (typeof invoke === "function") {
				void invoke("load_balloon_image", { name: themeName, file })
					.then((dataUrl) => {
						if (dataUrl) {
							void applyTopLeftKey(dataUrl as string).then((keyed) => {
								preloadBalloonAsset(keyed);
								root.style.setProperty(cssVar, `url("${keyed}")`);
								syncMarkerImageDimensions(cssVar, keyed);
								if (
									cssVar === "--balloon-marker-image" &&
									file !== "sstp.png" &&
									root.dataset
								) {
									root.dataset.hasBalloonMarker = "1";
								}
							});
						} else {
							tryNext(index + 1);
						}
					})
					.catch(() => {
						tryNext(index + 1);
					});
			} else {
				setFallbackAsset(themeName, file, cssVar, true);
			}
		};
		tryNext(0);
	};

	resolveAssetChain(
		[defaultMarkerFile, "markers.png", "marker.png", "sstp.png"],
		"--balloon-marker-image",
	);

	// [onlinemarker.filename,ファイル名] または UKADOC 標準オンラインマーカー (`online0.png`, `online00.png`, `online.png`):
	if (p["onlinemarker.filename"]) {
		setBalloonImage("onlinemarker.filename", "--balloon-online-image", {
			applyChromaKey: true,
		});
	} else {
		resolveAssetChain(
			["online0.png", "online00.png", "online.png"],
			"--balloon-online-image",
		);
	}

	// [sstpmarker.filename,ファイル名] または UKADOC 標準 SSTP マーカー (`sstp_new.png`, `sstp_newk.png`, `sstp.png`, `sstpmarker.png`)
	const defaultSstpMarkerFile = p["sstpmarker.filename"]
		? p["sstpmarker.filename"]
		: scopeId === 1
			? "sstp_newk.png"
			: scopeId >= 2
				? `sstp_newp${scopeId}def.png`
				: "sstp_new.png";

	resolveAssetChain(
		[defaultSstpMarkerFile, "sstp_new.png", "sstp.png"],
		"--balloon-sstpmarker-image",
	);

	const setMouseCursor = (propName: string, varName: string) => {
		const filename = p[propName];
		if (filename) {
			const themeName = (instance?.currentBalloonTheme as string) || "default";
			if (globalThis.__TAURI__) {
				void invoke<CursorAssetData | null>("load_cursor_asset", {
					baseKind: "balloon",
					balloonName: themeName,
					file: filename,
				})
					.then((asset) => {
						if (
							asset &&
							Array.isArray(asset.frames) &&
							asset.frames.length > 0
						) {
							applyAnimatedCssVarCursor(root, varName, asset.frames);
							return;
						}
						return invoke<string | null>("load_balloon_image", {
							name: themeName,
							file: filename,
						}).then((dataUrl) => {
							if (dataUrl) {
								root.style.setProperty(varName, `url("${dataUrl}"), auto`);
							}
						});
					})
					.catch(() => {});
			} else {
				const fullPath = `assets/balloon/${themeName}/${filename}`;
				root.style.setProperty(varName, `url("${fullPath}"), auto`);
			}
		}
	};
	// [cursor,ファイル名 / mousecursor,ファイル名]:
	// [cursor, mousecursor]:
	setMouseCursor("cursor", "--balloon-cursor-default");
	setMouseCursor("mousecursor", "--balloon-cursor-default");
	// [mousecursor.arrow,ファイル名]:
	setMouseCursor("mousecursor.arrow", "--balloon-cursor-arrow");
	// [mousecursor.text,ファイル名]:
	setMouseCursor("mousecursor.text", "--balloon-cursor-text");
	// [mousecursor.wait,ファイル名]:
	setMouseCursor("mousecursor.wait", "--balloon-cursor-wait");
	// [mousecursor.grip,ファイル名]:
	setMouseCursor("mousecursor.grip", "--balloon-cursor-grip");
	// [mousecursor.hand,ファイル名]:
	setMouseCursor("mousecursor.hand", "--balloon-cursor-hand");

	// [arrow0.x,座標], [arrow0.y,座標], [arrow1.x,座標], [arrow1.y,座標]:
	const applyArrowCoord = (
		value: number,
		prefix: string,
		axis: "x" | "y",
		posEdge: "left" | "top",
		negEdge: "right" | "bottom",
	) => {
		if (Number.isNaN(value)) return;
		root.style.setProperty(`${prefix}-${axis}`, `${value}px`);
		if (value >= 0) {
			root.style.setProperty(`${prefix}-${posEdge}`, `${value}px`);
			root.style.setProperty(`${prefix}-${negEdge}`, "auto");
		} else {
			root.style.setProperty(`${prefix}-${negEdge}`, `${Math.abs(value)}px`);
			root.style.setProperty(`${prefix}-${posEdge}`, "auto");
		}
	};

	applyArrowCoord(
		parseInt(props["arrow0.x"], 10),
		"--balloon-arrow0",
		"x",
		"left",
		"right",
	);
	applyArrowCoord(
		parseInt(props["arrow0.y"], 10),
		"--balloon-arrow0",
		"y",
		"top",
		"bottom",
	);
	applyArrowCoord(
		parseInt(props["arrow1.x"], 10),
		"--balloon-arrow1",
		"x",
		"left",
		"right",
	);
	applyArrowCoord(
		parseInt(props["arrow1.y"], 10),
		"--balloon-arrow1",
		"y",
		"top",
		"bottom",
	);

	// [clickwaitmarker.x,座標], [clickwaitmarker.y,座標]:
	const cwX = parseInt(props["clickwaitmarker.x"], 10);
	const cwY = parseInt(props["clickwaitmarker.y"], 10);
	if (!Number.isNaN(cwX))
		root.style.setProperty("--balloon-clickwait-x", `${cwX}px`);
	if (!Number.isNaN(cwY))
		root.style.setProperty("--balloon-clickwait-y", `${cwY}px`);

	// [sstpmarker.x,座標], [sstpmarker.y,座標]:
	const smX = parseInt(props["sstpmarker.x"], 10);
	const smY = parseInt(props["sstpmarker.y"], 10);
	if (!Number.isNaN(smX)) {
		if (smX < 0) {
			root.style.setProperty("--balloon-sstpmarker-x", "auto");
			root.style.setProperty("--balloon-sstpmarker-xr", `${Math.abs(smX)}px`);
		} else {
			root.style.setProperty("--balloon-sstpmarker-x", `${smX}px`);
			root.style.setProperty("--balloon-sstpmarker-xr", "auto");
		}
	}
	if (!Number.isNaN(smY)) {
		if (smY < 0) {
			root.style.setProperty("--balloon-sstpmarker-y", "auto");
			root.style.setProperty("--balloon-sstpmarker-yb", `${Math.abs(smY)}px`);
		} else {
			root.style.setProperty("--balloon-sstpmarker-y", `${smY}px`);
			root.style.setProperty("--balloon-sstpmarker-yb", "auto");
		}
	}

	// [vertical,0/1]: props["vertical"]
	const isVertical =
		props.vertical === "1" || props.vertical?.toLowerCase() === "true";
	root.style.setProperty(
		"--balloon-writing-mode",
		isVertical ? "vertical-rl" : "horizontal-tb",
	);

	// [onlinemarker.interval,待機時間], [onlinemarker.x,座標], [onlinemarker.y,座標]:
	const onlineInterval = parseInt(props["onlinemarker.interval"], 10);
	if (!Number.isNaN(onlineInterval))
		instance.onlineMarkerInterval = onlineInterval;
	const onlineX = parseInt(props["onlinemarker.x"], 10);
	const onlineY = parseInt(props["onlinemarker.y"], 10);
	if (!Number.isNaN(onlineX))
		root.style.setProperty("--balloon-online-x", `${onlineX}px`);
	if (!Number.isNaN(onlineY))
		root.style.setProperty("--balloon-online-y", `${onlineY}px`);

	// [sstpmessage.x,座標], [sstpmessage.y,座標]:
	const sstpMsgX = parseInt(props["sstpmessage.x"], 10);
	const sstpMsgY = parseInt(props["sstpmessage.y"], 10);
	const sstpMsgYB = parseInt(props["sstpmessage.yb"], 10);
	if (!Number.isNaN(sstpMsgX))
		root.style.setProperty("--balloon-sstpmessage-x", `${sstpMsgX}px`);
	if (!Number.isNaN(sstpMsgY)) {
		if (sstpMsgY < 0 && Number.isNaN(sstpMsgYB)) {
			root.style.setProperty("--balloon-sstpmessage-y", "auto");
			root.style.setProperty(
				"--balloon-sstpmessage-yb",
				`${Math.abs(sstpMsgY)}px`,
			);
		} else {
			root.style.setProperty("--balloon-sstpmessage-y", `${sstpMsgY}px`);
			if (Number.isNaN(sstpMsgYB)) {
				root.style.setProperty("--balloon-sstpmessage-yb", "auto");
			}
		}
	}

	// [paint_transparent_region_black,数値]:
	const paintBlack =
		props.paint_transparent_region_black === "1" ||
		props.paint_transparent_region_black?.toLowerCase() === "true";
	root.style.setProperty("--balloon-paint-black", paintBlack ? "1" : "0");

	// [use_self_alpha,値]:
	const useSelfAlpha =
		props.use_self_alpha === "1" ||
		props.use_self_alpha?.toLowerCase() === "true";
	root.style.setProperty("--balloon-use-self-alpha", useSelfAlpha ? "1" : "0");

	// [use_input_alpha,数値]:
	const useInputAlpha =
		props.use_input_alpha === "1" ||
		props.use_input_alpha?.toLowerCase() === "true";
	root.style.setProperty(
		"--balloon-use-input-alpha",
		useInputAlpha ? "1" : "0",
	);

	// [overlay_outside_balloon,0/1]:
	const overlayOutside =
		props.overlay_outside_balloon === "1" ||
		props.overlay_outside_balloon?.toLowerCase() === "true";
	root.style.setProperty(
		"--balloon-overlay-outside",
		overlayOutside ? "1" : "0",
	);
}
