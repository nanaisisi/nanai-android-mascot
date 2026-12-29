/**
 * @file alignment.ts
 * @brief バルーンの移動禁止・スケール同期・アライメント・オフセット設定反映 (UKADOC / SSP 2.9.53 準拠)
 */

export interface BalloonAlignmentStateInstance {
	scopeId?: number;
	currentScopeId?: number;
	balloonDontMove?: boolean;
	descriptBalloonDontMove?: boolean;
	scriptBalloonMoveLocked?: boolean;
	balloonSyncScale?: boolean;
	balloonAlignment?: string;
	descriptBalloonAlignment?: string;
	scriptBalloonAlignment?: string;
}

function applyAlignmentCss(
	root: HTMLElement,
	alignment: string | undefined,
): void {
	const cleanAlignment = String(alignment ?? "")
		.trim()
		.toLowerCase();
	if (
		!cleanAlignment ||
		cleanAlignment === "none" ||
		cleanAlignment === "default"
	) {
		root.style.setProperty("--balloon-alignment", "none");
		root.style.setProperty("--balloon-valign", "none");
		root.style.setProperty("--balloon-halign", "none");
		return;
	}
	root.style.setProperty("--balloon-alignment", cleanAlignment);
	switch (cleanAlignment) {
		case "overhead":
		case "top":
			root.style.setProperty("--balloon-valign", "top");
			root.style.setProperty("--balloon-halign", "center");
			break;
		case "bottom":
		case "underfoot":
			root.style.setProperty("--balloon-valign", "bottom");
			root.style.setProperty("--balloon-halign", "center");
			break;
		case "left":
			root.style.setProperty("--balloon-halign", "left");
			break;
		case "right":
			root.style.setProperty("--balloon-halign", "right");
			break;
		default:
			root.style.setProperty("--balloon-valign", "none");
			root.style.setProperty("--balloon-halign", "none");
			break;
	}
}

function syncEffectiveBalloonAlignment(
	root: HTMLElement,
	instance: BalloonAlignmentStateInstance,
): void {
	const effective =
		instance.scriptBalloonAlignment ?? instance.descriptBalloonAlignment;
	instance.balloonAlignment = effective;
	applyAlignmentCss(root, effective);
}

function syncEffectiveBalloonDontMove(
	root: HTMLElement,
	instance: BalloonAlignmentStateInstance,
): void {
	// SSP 2.9.53: descript.txt での移動禁止は \![unlock,balloonmove] では解除されない
	const effective = Boolean(
		instance.descriptBalloonDontMove || instance.scriptBalloonMoveLocked,
	);
	instance.balloonDontMove = effective;
	root.style.setProperty("--balloon-dontmove", effective ? "1" : "0");
}

/**
 * \![set,balloonalign,...] (SSP 2.9.53):
 * タグ指定のバルーン位置を descript.txt と分離して保持。引数なし/default で descript.txt に戻す。
 */
export function setScriptBalloonAlign(
	root: HTMLElement,
	instance: BalloonAlignmentStateInstance,
	alignArg?: string,
): string | undefined {
	const cleaned = String(alignArg ?? "")
		.trim()
		.toLowerCase();
	if (!cleaned || cleaned === "default") {
		instance.scriptBalloonAlignment = undefined;
	} else {
		instance.scriptBalloonAlignment = cleaned;
	}
	syncEffectiveBalloonAlignment(root, instance);
	return instance.balloonAlignment;
}

/**
 * \![lock,balloonmove] / \![unlock,balloonmove] (SSP 2.9.53):
 * タグ指定の移動ロックを descript.txt の balloon.dontmove と分離して保持。
 */
export function setScriptBalloonMoveLock(
	root: HTMLElement,
	instance: BalloonAlignmentStateInstance,
	locked: boolean,
): boolean {
	instance.scriptBalloonMoveLocked = Boolean(locked);
	syncEffectiveBalloonDontMove(root, instance);
	return Boolean(instance.balloonDontMove);
}

export function applyAlignmentProperties(
	root: HTMLElement,
	props: Record<string, string>,
	instance: BalloonAlignmentStateInstance,
) {
	const scopeId = instance?.scopeId ?? instance?.currentScopeId ?? 0;
	const charPrefix = `char${scopeId}.balloon`;

	// [balloon.dontmove,数値], [sakura.balloon.dontmove,数値], [kero.balloon.dontmove,数値], [char*.balloon.dontmove]:
	// バルーンの手動移動制限フラグ (descript.txt 由来)
	const dontMove =
		props["balloon.dontmove"] === "1" ||
		props["balloon.dontmove"]?.toLowerCase() === "true" ||
		props["sakura.balloon.dontmove"] === "1" ||
		props["sakura.balloon.dontmove"]?.toLowerCase() === "true" ||
		props["kero.balloon.dontmove"] === "1" ||
		props["kero.balloon.dontmove"]?.toLowerCase() === "true" ||
		props[`${charPrefix}.dontmove`] === "1" ||
		props[`${charPrefix}.dontmove`]?.toLowerCase() === "true";
	instance.descriptBalloonDontMove = dontMove;
	syncEffectiveBalloonDontMove(root, instance);

	// [balloon.syncscale,true], [sakura.balloon.syncscale,true], [kero.balloon.syncscale,true], [char*.balloon.syncscale]:
	// キャラクター本体との倍率同期設定
	const syncScale =
		props["balloon.syncscale"] === "1" ||
		props["balloon.syncscale"]?.toLowerCase() === "true" ||
		props["sakura.balloon.syncscale"] === "1" ||
		props["sakura.balloon.syncscale"]?.toLowerCase() === "true" ||
		props["kero.balloon.syncscale"] === "1" ||
		props["kero.balloon.syncscale"]?.toLowerCase() === "true" ||
		props[`${charPrefix}.syncscale`] === "1" ||
		props[`${charPrefix}.syncscale`]?.toLowerCase() === "true";
	instance.balloonSyncScale = syncScale;
	root.style.setProperty("--balloon-syncscale", syncScale ? "1" : "0");

	// [sakura.balloon.alignment,位置情報], [kero.balloon.alignment,位置情報], [char*.balloon.alignment]:
	// SSP 2.9.53: シェル切替時に前シェルの descript.txt 指定が残留しないよう未指定時は undefined へ更新し、
	// タグ指定 (scriptBalloonAlignment) があればそれを優先維持する。
	const alignment =
		props[`${charPrefix}.alignment`] ||
		(scopeId === 0 ? props["sakura.balloon.alignment"] : null) ||
		(scopeId === 1 ? props["kero.balloon.alignment"] : null) ||
		props["balloon.alignment"] ||
		props["sakura.balloon.alignment"] ||
		props["kero.balloon.alignment"];
	instance.descriptBalloonAlignment = alignment
		? String(alignment).trim().toLowerCase()
		: undefined;
	syncEffectiveBalloonAlignment(root, instance);

	// [sakura.balloon.offsetx,座標], [sakura.balloon.offsety,座標], [kero.balloon.offsetx,座標], [kero.balloon.offsety,座標], [char*.balloon.offsetx/y]:
	const offsetX =
		props[`${charPrefix}.offsetx`] ||
		(scopeId === 0 ? props["sakura.balloon.offsetx"] : null) ||
		(scopeId === 1 ? props["kero.balloon.offsetx"] : null) ||
		props["balloon.offsetx"] ||
		props["sakura.balloon.offsetx"] ||
		props["kero.balloon.offsetx"];
	const offsetY =
		props[`${charPrefix}.offsety`] ||
		(scopeId === 0 ? props["sakura.balloon.offsety"] : null) ||
		(scopeId === 1 ? props["kero.balloon.offsety"] : null) ||
		props["balloon.offsety"] ||
		props["sakura.balloon.offsety"] ||
		props["kero.balloon.offsety"];

	if (offsetX !== undefined && offsetX !== "" && offsetX !== null) {
		const parsedOffsetX = parseInt(String(offsetX), 10);
		if (!Number.isNaN(parsedOffsetX)) {
			root.style.setProperty("--balloon-offset-x", `${parsedOffsetX}px`);
		}
	} else {
		root.style.removeProperty("--balloon-offset-x");
	}
	if (offsetY !== undefined && offsetY !== "" && offsetY !== null) {
		const parsedOffsetY = parseInt(String(offsetY), 10);
		if (!Number.isNaN(parsedOffsetY)) {
			root.style.setProperty("--balloon-offset-y", `${parsedOffsetY}px`);
		}
	} else {
		root.style.removeProperty("--balloon-offset-y");
	}
}
