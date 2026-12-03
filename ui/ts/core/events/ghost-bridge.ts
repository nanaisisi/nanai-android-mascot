/**
 * @file ghost-bridge.ts
 * @brief Decouples core layer from ghost layer balloon choice dispatch and theme/descript helpers
 */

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

export interface ApplyBalloonDescriptParams {
	theme: string;
	scopeId: number;
	balloonId?: number | null;
	side?: "left" | "right" | "top" | "auto";
	currentUserScale?: number;
	onDpiScaleChange?: (scale: number) => void;
	onDontMoveChange?: (dontMove: boolean) => void;
}

type DispatchBalloonChoiceHandler = (
	app: BalloonChoiceApp | null | undefined,
	choiceId: string | null | undefined,
	choiceText?: string | null | undefined,
) => Promise<void>;

type DispatchBalloonAnchorHandler = (
	app: BalloonChoiceApp | null | undefined,
	anchorId: string | null | undefined,
	anchorText?: string | null | undefined,
) => Promise<void>;

type LoadBalloonSkinImagesHandler = (
	theme: string,
	scopeId: number,
	side?: "left" | "right" | "top" | "auto",
	balloonId?: number | null,
) => Promise<string | null>;

type ApplyBalloonDescriptHandler = (
	params: ApplyBalloonDescriptParams,
) => Promise<unknown>;

let dispatchChoiceHandler: DispatchBalloonChoiceHandler | null = null;
let dispatchAnchorHandler: DispatchBalloonAnchorHandler | null = null;
let loadSkinImagesHandler: LoadBalloonSkinImagesHandler | null = null;
let applyDescriptHandler: ApplyBalloonDescriptHandler | null = null;

export function registerBalloonChoiceHandlers(handlers: {
	dispatchChoice: DispatchBalloonChoiceHandler;
	dispatchAnchor: DispatchBalloonAnchorHandler;
}): void {
	dispatchChoiceHandler = handlers.dispatchChoice;
	dispatchAnchorHandler = handlers.dispatchAnchor;
}

export function registerBalloonThemeHandlers(handlers: {
	loadSkinImages: LoadBalloonSkinImagesHandler;
	applyDescript: ApplyBalloonDescriptHandler;
}): void {
	loadSkinImagesHandler = handlers.loadSkinImages;
	applyDescriptHandler = handlers.applyDescript;
}

export async function requestDispatchBalloonChoice(
	app: BalloonChoiceApp | null | undefined,
	choiceId: string | null | undefined,
	choiceText?: string | null | undefined,
): Promise<void> {
	await dispatchChoiceHandler?.(app, choiceId, choiceText);
}

export async function requestDispatchBalloonAnchor(
	app: BalloonChoiceApp | null | undefined,
	anchorId: string | null | undefined,
	anchorText?: string | null | undefined,
): Promise<void> {
	await dispatchAnchorHandler?.(app, anchorId, anchorText);
}

export async function requestLoadBalloonSkinImages(
	theme: string,
	scopeId: number,
	side: "left" | "right" | "top" | "auto" = "auto",
	balloonId: number | null = null,
): Promise<string | null> {
	if (!loadSkinImagesHandler) return null;
	return loadSkinImagesHandler(theme, scopeId, side, balloonId);
}

export async function requestApplyBalloonDescript(
	params: ApplyBalloonDescriptParams,
): Promise<unknown> {
	if (!applyDescriptHandler) return null;
	return applyDescriptHandler(params);
}
