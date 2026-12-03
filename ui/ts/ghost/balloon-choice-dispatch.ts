/**
 * バルーン内の選択肢 (\q) およびアンカー (\_a) 選択時の SHIORI ディスパッチ・応答スクリプト再生
 */

import { registerBalloonChoiceHandlers } from "../core/events/ghost-bridge.js";

export interface BalloonChoiceApp {
	ghostController?: {
		sendShioriEvent?: (event: string, refs?: unknown[]) => Promise<unknown>;
	};
	playSakuraScript?: (script: string) => unknown;
	sakuraPlayer?: {
		stop?: () => void;
		clearAllBalloons?: (app: unknown) => void;
	};
}

function extractResponseScript(res: unknown): string {
	if (!res || typeof res !== "object") return "";
	const obj = res as { status?: number; value?: unknown };
	if (obj.status !== undefined && obj.status !== 200) return "";
	if (typeof obj.value !== "string") return "";
	return obj.value.trim();
}

async function dispatchSelection(
	app: BalloonChoiceApp | null | undefined,
	rawIdInput: string | null | undefined,
	rawTextInput: string | null | undefined,
	exEvent: "OnChoiceSelectEx" | "OnAnchorSelectEx",
	fallbackEvent: "OnChoiceSelect" | "OnAnchorSelect",
): Promise<void> {
	const title = (rawTextInput || "").trim();
	const rawId = (rawIdInput || "").trim() || title;
	if (!rawId) return;

	app?.sakuraPlayer?.stop?.();
	app?.sakuraPlayer?.clearAllBalloons?.(app);

	if (rawId.startsWith("script:")) {
		const script = rawId.slice("script:".length);
		if (script) {
			await Promise.resolve(app?.playSakuraScript?.(script));
		}
		return;
	}

	const sendEvent = app?.ghostController?.sendShioriEvent;
	if (typeof sendEvent !== "function") return;

	if (rawId.startsWith("On")) {
		const [eventName, ...extraArgs] = rawId.split(",");
		const res = await sendEvent.call(
			app?.ghostController,
			eventName,
			extraArgs,
		);
		const script = extractResponseScript(res);
		if (script) {
			await Promise.resolve(app?.playSakuraScript?.(script));
		}
		return;
	}

	const [idPart, ...extraArgs] = rawId.split(",");
	const displayLabel = title || idPart;

	const exRes = await sendEvent.call(app?.ghostController, exEvent, [
		displayLabel,
		idPart,
		...extraArgs,
	]);
	const exScript = extractResponseScript(exRes);
	if (exScript) {
		await Promise.resolve(app?.playSakuraScript?.(exScript));
		return;
	}

	const res = await sendEvent.call(app?.ghostController, fallbackEvent, [
		idPart,
		displayLabel,
		...extraArgs,
	]);
	const script = extractResponseScript(res);
	if (script) {
		await Promise.resolve(app?.playSakuraScript?.(script));
	}
}

export async function dispatchBalloonChoice(
	app: BalloonChoiceApp | null | undefined,
	choiceId: string | null | undefined,
	choiceText: string | null | undefined,
): Promise<void> {
	await dispatchSelection(
		app,
		choiceId,
		choiceText,
		"OnChoiceSelectEx",
		"OnChoiceSelect",
	);
}

export async function dispatchBalloonAnchor(
	app: BalloonChoiceApp | null | undefined,
	anchorId: string | null | undefined,
	anchorText: string | null | undefined,
): Promise<void> {
	await dispatchSelection(
		app,
		anchorId,
		anchorText,
		"OnAnchorSelectEx",
		"OnAnchorSelect",
	);
}

registerBalloonChoiceHandlers({
	dispatchChoice: dispatchBalloonChoice,
	dispatchAnchor: dispatchBalloonAnchor,
});
