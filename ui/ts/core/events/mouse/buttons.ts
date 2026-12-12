/**
 * @file buttons.ts
 * @brief Mouse down, up, ex, wheel, and drag event handlers
 */

import {
	dispatchCollisionMouseEvent,
	dispatchShioriMouseEvent,
	extractShioriScript,
	isTimeCriticalPlaying,
	type MouseApp,
} from "./click.js";

export function onGhostMouseDown(
	this: unknown,
	clientX?: number,
	clientY?: number,
	rect?: unknown,
	button: number = 0,
	device: string = "mouse",
	scopeId: number = 0,
) {
	return dispatchCollisionMouseEvent(
		this,
		clientX,
		clientY,
		rect,
		scopeId,
		"OnMouseDown",
		(col) => [
			col.canvasX,
			col.canvasY,
			0,
			scopeId,
			col.name || "",
			button,
			device,
		],
	);
}

export function onGhostMouseUp(
	this: unknown,
	clientX?: number,
	clientY?: number,
	rect?: unknown,
	button: number = 0,
	device: string = "mouse",
	scopeId: number = 0,
) {
	return dispatchCollisionMouseEvent(
		this,
		clientX,
		clientY,
		rect,
		scopeId,
		"OnMouseUp",
		(col) => [
			col.canvasX,
			col.canvasY,
			0,
			scopeId,
			col.name || "",
			button,
			device,
		],
	);
}

export function onGhostMouseEx(
	this: unknown,
	type: string,
	clientX?: number,
	clientY?: number,
	rect?: unknown,
	button: string | number = "middle",
	device: string = "mouse",
	scopeId: number = 0,
) {
	const eventName = type === "up" ? "OnMouseUpEx" : "OnMouseDownEx";
	return dispatchCollisionMouseEvent(
		this,
		clientX,
		clientY,
		rect,
		scopeId,
		eventName,
		(col) => [
			col.canvasX,
			col.canvasY,
			0,
			scopeId,
			col.name || "",
			button,
			device,
		],
	);
}

export function onGhostMouseClickEx(
	this: unknown,
	clientX?: number,
	clientY?: number,
	rect?: unknown,
	button: string | number = "middle",
	device: string = "mouse",
	scopeId: number = 0,
	isDouble: boolean = false,
) {
	const app = this as MouseApp;
	if (isTimeCriticalPlaying(app)) return;
	const col = app.getCollisionInfo(clientX, clientY, rect, scopeId);
	const args = [
		col.canvasX,
		col.canvasY,
		0,
		scopeId,
		col.name || "",
		button,
		device,
	];
	if (!isDouble) {
		const res = app.ghostController.sendShioriEvent("OnMouseClickEx", args);
		return Promise.resolve(res).then((r: unknown) => {
			const script = extractShioriScript(r);
			if (script) {
				app.playSakuraScript?.(script);
				return r;
			}
			if (button === "middle") {
				const compatArgs = [
					col.canvasX,
					col.canvasY,
					0,
					scopeId,
					col.name || "",
					2,
					device,
				];
				return dispatchShioriMouseEvent(app, "OnMouseClick", compatArgs);
			}
			return r;
		});
	}
	const res = app.ghostController.sendShioriEvent("OnMouseDoubleClickEx", args);
	return Promise.resolve(res).then((r: unknown) => {
		const script = extractShioriScript(r);
		if (script) {
			app.playSakuraScript?.(script);
			return r;
		}
		const fallbackRes = app.ghostController.sendShioriEvent(
			"OnMouseClickEx",
			args,
		);
		return Promise.resolve(fallbackRes).then((fr: unknown) => {
			const fallbackScript = extractShioriScript(fr);
			if (fallbackScript) {
				app.playSakuraScript?.(fallbackScript);
			}
			return fr;
		});
	});
}

export function onGhostWheel(
	this: unknown,
	clientX?: number,
	clientY?: number,
	rect?: unknown,
	delta: number = 0,
	scopeId: number = 0,
	device: string = "mouse",
) {
	return dispatchCollisionMouseEvent(
		this,
		clientX,
		clientY,
		rect,
		scopeId,
		"OnMouseWheel",
		(col) => [
			col.canvasX,
			col.canvasY,
			delta,
			scopeId,
			col.name || "",
			0,
			device,
		],
	);
}

function isPassiveModeActive(app: unknown): boolean {
	const a = app as
		| {
				isPassiveMode?: boolean;
				sakuraPlayer?: { is_passivemode?: boolean; isPassiveMode?: boolean };
				ghostController?: { passiveMode?: boolean; isPassiveMode?: boolean };
		  }
		| null
		| undefined;
	return Boolean(
		a?.isPassiveMode ||
			a?.sakuraPlayer?.is_passivemode ||
			a?.sakuraPlayer?.isPassiveMode ||
			a?.ghostController?.passiveMode ||
			a?.ghostController?.isPassiveMode,
	);
}

export function onGhostDragStart(
	this: unknown,
	clientX?: number,
	clientY?: number,
	rect?: unknown,
	scopeId: number = 0,
	button: number = 0,
	device: string = "mouse",
) {
	if (isPassiveModeActive(this)) return;
	return dispatchCollisionMouseEvent(
		this,
		clientX,
		clientY,
		rect,
		scopeId,
		"OnMouseDragStart",
		(col) => [
			col.canvasX,
			col.canvasY,
			0,
			scopeId,
			col.name || "",
			button,
			device,
		],
	);
}

export function onGhostDragEnd(
	this: unknown,
	clientX?: number,
	clientY?: number,
	rect?: unknown,
	scopeId: number = 0,
	button: number = 0,
	device: string = "mouse",
) {
	if (isPassiveModeActive(this)) return;
	return dispatchCollisionMouseEvent(
		this,
		clientX,
		clientY,
		rect,
		scopeId,
		"OnMouseDragEnd",
		(col) => [
			col.canvasX,
			col.canvasY,
			0,
			scopeId,
			col.name || "",
			button,
			device,
		],
	);
}
