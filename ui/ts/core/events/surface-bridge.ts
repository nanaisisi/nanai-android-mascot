/**
 * @file surface-bridge.ts
 * @brief Decouples core layer from surface layer collision overlay rendering
 */

export interface CollisionOverlayController {
	app?: {
		surfaceManager?: Record<string, unknown>;
		[key: string]: unknown;
	};
	currentSurfaces?: Map<number, string>;
	[key: string]: unknown;
}

type RenderAllCollisionOverlaysHandler = (
	controller: CollisionOverlayController,
) => void;

type RenderCollisionOverlayForScopeHandler = (
	controller: CollisionOverlayController,
	scopeId: number,
	img: unknown,
	surfaceId: string | number | null,
) => void;

let renderAllHandler: RenderAllCollisionOverlaysHandler | null = null;
let renderForScopeHandler: RenderCollisionOverlayForScopeHandler | null = null;

export function registerCollisionOverlayHandlers(handlers: {
	renderAll: RenderAllCollisionOverlaysHandler;
	renderForScope: RenderCollisionOverlayForScopeHandler;
}): void {
	renderAllHandler = handlers.renderAll;
	renderForScopeHandler = handlers.renderForScope;
}

export function requestRenderAllCollisionOverlays(
	controller: CollisionOverlayController,
): void {
	renderAllHandler?.(controller);
}

export function requestRenderCollisionOverlayForScope(
	controller: CollisionOverlayController,
	scopeId: number,
	img: unknown,
	surfaceId: string | number | null,
): void {
	renderForScopeHandler?.(controller, scopeId, img, surfaceId);
}
