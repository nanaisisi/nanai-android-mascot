/**
 * @file ghost-switch-helpers.ts
 * @brief ゴースト・シェル・バルーン切り替えイベントの応答抽出および再生待機ヘルパー
 */

export interface SwitchEventAppLike {
	playSakuraScript?: (script: string) => unknown;
	sakuraPlayer?: {
		isPlaying?: boolean;
	};
}

export interface SwitchEventContextLike {
	sendShioriEvent?: (event: string, refs?: unknown[]) => Promise<unknown>;
	app?: SwitchEventAppLike;
}

type ShioriResponseLike = {
	status?: number;
	value?: unknown;
	script?: unknown;
	headers?: { value?: unknown };
};

export function extractShioriScriptText(res: unknown): string {
	if (typeof res === "string") {
		return res.trim();
	}
	if (!res || typeof res !== "object") {
		return "";
	}
	const obj = res as ShioriResponseLike;
	if (obj.status === 204) {
		return "";
	}
	const raw =
		typeof obj.value === "string"
			? obj.value
			: typeof obj.headers?.value === "string"
				? obj.headers.value
				: typeof obj.script === "string"
					? obj.script
					: "";
	return raw.trim();
}

export async function waitForSakuraPlaybackFinish(
	app: SwitchEventAppLike | undefined,
	timeoutMs = 10000,
): Promise<void> {
	const startedAt = Date.now();
	while (app?.sakuraPlayer?.isPlaying && Date.now() - startedAt < timeoutMs) {
		await new Promise((resolve) => setTimeout(resolve, 50));
	}
}

export async function sendAndPlaySwitchEvent(
	ctx: SwitchEventContextLike,
	eventId: string,
	refs: unknown[],
	options?: {
		eventTimeoutMs?: number;
		playbackTimeoutMs?: number;
		waitPlayback?: boolean;
	},
): Promise<string> {
	const eventTimeoutMs = options?.eventTimeoutMs ?? 5000;
	const playbackTimeoutMs = options?.playbackTimeoutMs ?? 10000;
	const waitPlayback = options?.waitPlayback ?? false;

	if (!ctx.sendShioriEvent) {
		return "";
	}

	let scriptText = "";
	try {
		const res = await Promise.race([
			ctx.sendShioriEvent(eventId, refs),
			new Promise<undefined>((resolve) =>
				setTimeout(() => resolve(undefined), eventTimeoutMs),
			),
		]);
		scriptText = extractShioriScriptText(res);
		if (scriptText) {
			const playFn = ctx.app?.playSakuraScript;
			if (typeof playFn === "function") {
				await Promise.resolve(playFn.call(ctx.app, scriptText));
			}
		}
	} catch (_e) {
		return "";
	}

	if (waitPlayback && scriptText) {
		await waitForSakuraPlaybackFinish(ctx.app, playbackTimeoutMs);
	}
	return scriptText;
}
