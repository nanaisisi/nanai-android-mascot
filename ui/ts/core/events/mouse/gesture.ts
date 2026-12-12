/**
 * @file gesture.ts
 * @brief Gesture mouse event handler
 */

import {
	dispatchShioriMouseEvent,
	extractShioriScript,
	isTimeCriticalPlaying,
	type MouseApp,
} from "./click.js";

/**
 * Compute gesture angle in degrees [0, 360) counterclockwise from right (0 deg).
 */
export function computeGestureAngle(
	startX: number,
	startY: number,
	endX: number,
	endY: number,
): number {
	const dx = endX - startX;
	const dy = endY - startY;
	if (dx === 0 && dy === 0) return 0;
	const deg = (Math.atan2(-dy, dx) * 180) / Math.PI;
	return Math.round(((deg % 360) + 360) % 360) % 360;
}

export function onGhostGesture(
	this: unknown,
	startX: number,
	startY: number,
	startPart: string,
	endX: number,
	endY: number,
	endPart: string,
	direction: string,
	scopeId: number = 0,
	angle?: number,
	device: string = "mouse",
) {
	const app = this as MouseApp;
	if (isTimeCriticalPlaying(app)) return;
	const coord = (x: number, y: number) => `${x}\x01${y}`;
	const resolvedAngle =
		typeof angle === "number" && Number.isFinite(angle)
			? Math.round(((angle % 360) + 360) % 360) % 360
			: direction === "end"
				? 0
				: computeGestureAngle(startX, startY, endX, endY);
	const res = app.ghostController.sendShioriEvent("OnMouseGesture", [
		scopeId,
		coord(endX, endY),
		endPart || "",
		coord(startX, startY),
		startPart || "",
		direction,
		resolvedAngle,
	]);
	return Promise.resolve(res).then((r: unknown) => {
		const script = extractShioriScript(r);
		if (script) {
			app.playSakuraScript?.(script);
			return r;
		}
		// SSP 2.3.53+: タッチ環境で OnMouseGesture (up/down) が 204 の場合は OnMouseWheel へフォールバック
		if (device === "touch" && (direction === "up" || direction === "down")) {
			const mag = Math.max(1, Math.round(Math.abs(endY - startY)));
			const delta = direction === "up" ? mag : -mag;
			return dispatchShioriMouseEvent(app, "OnMouseWheel", [
				endX,
				endY,
				delta,
				scopeId,
				endPart || "",
				0,
				device,
			]);
		}
		return r;
	});
}
