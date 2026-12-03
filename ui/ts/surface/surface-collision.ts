/**
 * @file surface-collision.ts
 * @brief サーフィスエイリアス解決、マウス・タッチ当たり判定、カーソル/ツールチップ検索モジュール
 */

import type {
	CollisionArea,
	CollisionShape,
} from "../core/wasm/pkg/nanai_core.js";
import { wasmBridge } from "../core/wasm-bridge.js";
import {
	type CollisionDisplayMode,
	renderCollisionOverlay,
} from "./collision-overlay-renderer.js";
import {
	collisionContains,
	collisionRecord,
	defaultSurfaceIdFallback,
	type RawCollisionArea,
} from "./shell-manifest.js";

export interface CollisionTargetRect {
	left?: number;
	top?: number;
	width?: number;
	height?: number;
	naturalWidth?: number;
	naturalHeight?: number;
}

export interface CollisionAreaRecord {
	id?: number | null;
	name?: string;
	shape?: CollisionShape | string | Record<string, unknown>;
	x1?: number;
	y1?: number;
	x2?: number;
	y2?: number;
	cx?: number;
	cy?: number;
	rx?: number;
	ry?: number;
	r?: number;
	vertices?: Array<[number, number] | { x?: number; y?: number }>;
	minX?: number;
	minY?: number;
	maxX?: number;
	maxY?: number;
}

export interface CollisionHitResult {
	name: string;
	id?: number;
	canvasX: number;
	canvasY: number;
}

export interface CursorDefinitionRecord {
	event: string;
	collision: string;
	cursor: string;
}

export interface SurfaceCollisionContext {
	collisions?: Record<string | number, CollisionAreaRecord[]>;
	animations?: Record<
		string | number,
		| Array<{ collisions?: CollisionAreaRecord[] }>
		| Record<string, { collisions?: CollisionAreaRecord[] }>
	>;
	iconRects?: Record<string | number, number[]>;
	points?: Record<string | number, Record<string, unknown>>;
	collisionMode?: CollisionDisplayMode;
	aliases?: Record<string, number[]> | null;
	keroAliases?: Record<string, number[]> | null;
	charAliases?: Record<number | string, Record<string, number[]>> | null;
	names?: Record<string | number, string> | null;
	cursors?: Record<string, CursorDefinitionRecord[]> | null;
	tooltips?: Record<string, Record<string, string>> | null;
	collisionSort?: string;
	baseWidth?: number;
	baseHeight?: number;
	currentSurfaceIdFor?: (scopeId?: number) => number | string;
}

export function normalizeCollisionRecord(
	col:
		| CollisionAreaRecord
		| RawCollisionArea
		| Record<string, unknown>
		| null
		| undefined,
): CollisionAreaRecord | null {
	if (!col) return null;
	const record = col as CollisionAreaRecord;
	if (typeof record.shape === "string") {
		return record;
	}
	return collisionRecord(col as RawCollisionArea) as CollisionAreaRecord;
}

function isWasmCollisionShape(shape: unknown): shape is CollisionShape {
	if (!shape || typeof shape !== "object") return false;
	const kind = (shape as { shape?: unknown }).shape;
	return (
		kind === "rect" ||
		kind === "circle" ||
		kind === "ellipse" ||
		kind === "polygon"
	);
}

function toWasmCollisionArea(col: CollisionAreaRecord): CollisionArea | null {
	const name = String(col.name ?? "");
	const id = col.id != null && Number.isInteger(col.id) ? col.id : null;

	if (isWasmCollisionShape(col.shape)) {
		return { id, name, shape: col.shape };
	}
	if (col.shape && typeof col.shape === "object") {
		const normalized = normalizeCollisionRecord(col);
		if (!normalized || typeof normalized.shape !== "string") return null;
		return toWasmCollisionArea(normalized);
	}

	const shapeKind = String(col.shape ?? "rect").toLowerCase();
	if (shapeKind === "rect") {
		const x1 = Number(col.x1 ?? 0);
		const y1 = Number(col.y1 ?? 0);
		const x2 = Number(col.x2 ?? 0);
		const y2 = Number(col.y2 ?? 0);
		if (
			!Number.isInteger(x1) ||
			!Number.isInteger(y1) ||
			!Number.isInteger(x2) ||
			!Number.isInteger(y2)
		) {
			return null;
		}
		return { id, name, shape: { shape: "rect", x1, y1, x2, y2 } };
	}
	if (shapeKind === "circle") {
		const cx = Number(col.cx ?? 0);
		const cy = Number(col.cy ?? 0);
		const rx = Number(col.r ?? col.rx ?? 0);
		const ry = Number(col.r ?? col.ry ?? rx);
		if (!Number.isInteger(cx) || !Number.isInteger(cy)) return null;
		if (rx === ry) {
			if (!Number.isInteger(rx)) return null;
			return { id, name, shape: { shape: "circle", cx, cy, r: rx } };
		}
		if (!Number.isInteger(rx) || !Number.isInteger(ry)) return null;
		return { id, name, shape: { shape: "ellipse", cx, cy, rx, ry } };
	}
	if (shapeKind === "ellipse") {
		const cx = Number(col.cx ?? 0);
		const cy = Number(col.cy ?? 0);
		const rx = Number(col.rx ?? 0);
		const ry = Number(col.ry ?? 0);
		if (
			!Number.isInteger(cx) ||
			!Number.isInteger(cy) ||
			!Number.isInteger(rx) ||
			!Number.isInteger(ry)
		) {
			return null;
		}
		return { id, name, shape: { shape: "ellipse", cx, cy, rx, ry } };
	}
	if (shapeKind === "polygon") {
		const vertices: [number, number][] = [];
		for (const pt of col.vertices ?? []) {
			const vx = Array.isArray(pt) ? Number(pt[0]) : Number(pt?.x ?? 0);
			const vy = Array.isArray(pt) ? Number(pt[1]) : Number(pt?.y ?? 0);
			if (!Number.isInteger(vx) || !Number.isInteger(vy)) return null;
			vertices.push([vx, vy]);
		}
		return { id, name, shape: { shape: "polygon", vertices } };
	}
	return null;
}

function toWasmCollisionList(
	colList: CollisionAreaRecord[],
): CollisionArea[] | null {
	const result: CollisionArea[] = [];
	for (const col of colList) {
		const converted = toWasmCollisionArea(col);
		if (!converted) return null;
		result.push(converted);
	}
	return result;
}

function buildCollisionHitResult(
	col: CollisionAreaRecord | null | undefined,
	canvasX: number,
	canvasY: number,
	fallbackName = "",
): CollisionHitResult {
	const result: CollisionHitResult = {
		name: col?.name || fallbackName,
		canvasX,
		canvasY,
	};
	if (col?.id != null) {
		result.id = col.id;
	}
	return result;
}

function findFirstHit(
	candidates: CollisionAreaRecord[],
	canvasX: number,
	canvasY: number,
): CollisionHitResult {
	for (const col of candidates) {
		const normalized = normalizeCollisionRecord(col);
		if (collisionContains(normalized, canvasX, canvasY)) {
			return buildCollisionHitResult(col, canvasX, canvasY);
		}
	}
	return { name: "", canvasX, canvasY };
}

function findAliasList(
	map: Record<string, number[]> | null | undefined,
	rawName: string,
	lowerTarget: string,
): number[] | null {
	if (!map) return null;
	if (Array.isArray(map[rawName])) {
		return map[rawName];
	}
	for (const [key, val] of Object.entries(map)) {
		if (Array.isArray(val) && key.toLowerCase() === lowerTarget) {
			return val;
		}
	}
	return null;
}

function resolveScopeKeys(scopeId: number | string): string[] {
	const s = String(scopeId).toLowerCase();
	if (scopeId === 0 || s === "0" || s === "sakura" || s === "char0") {
		return ["sakura", "0", "char0", "*"];
	}
	if (scopeId === 1 || s === "1" || s === "kero" || s === "char1") {
		return ["kero", "1", "char1", "*"];
	}
	if (/^\d+$/.test(s)) {
		return [s, `char${s}`, "*"];
	}
	return [s, "*"];
}

export function findHitCollisionName(
	collisions: CollisionArea[] | unknown[],
	x: number,
	y: number,
): string | null {
	return wasmBridge.findHitCollisionName(collisions, x, y);
}

export function collectSurfaceCollisions(
	context: SurfaceCollisionContext,
	sid: string,
): CollisionAreaRecord[] {
	const baseColList =
		context.collisions?.[sid] || context.collisions?.default || [];
	const animEntriesRaw = context.animations?.[sid];
	const animEntries = Array.isArray(animEntriesRaw)
		? animEntriesRaw
		: animEntriesRaw && typeof animEntriesRaw === "object"
			? Object.values(animEntriesRaw)
			: [];
	const animCols: CollisionAreaRecord[] = [];
	for (const anim of animEntries) {
		if (anim && Array.isArray(anim.collisions)) {
			animCols.push(...anim.collisions);
		}
	}
	return animCols.length > 0 ? [...baseColList, ...animCols] : baseColList;
}

export const surfaceCollisionMethods = {
	findHitCollisionName,

	renderCollisionOverlayCanvas(
		this: SurfaceCollisionContext,
		canvas: HTMLCanvasElement,
		surfaceId: number | string | null = null,
		scopeId = 0,
	): void {
		const sid =
			surfaceId !== null && surfaceId !== undefined
				? String(surfaceId)
				: String(
						this.currentSurfaceIdFor?.(scopeId) ??
							defaultSurfaceIdFallback(scopeId),
					);
		const colList = collectSurfaceCollisions(this, sid);
		const iconRect = Array.isArray(this.iconRects?.[sid])
			? this.iconRects[sid]
			: null;
		const points =
			this.points?.[sid] && typeof this.points[sid] === "object"
				? this.points[sid]
				: null;
		renderCollisionOverlay(canvas, {
			collisions: colList as Array<Record<string, unknown>>,
			mode: this.collisionMode,
			iconRect,
			points,
		});
	},

	resolveSurfaceNumber(
		this: SurfaceCollisionContext,
		surfaceId: number | string | null | undefined,
		scopeId = 0,
	): number | string {
		if (surfaceId === null || surfaceId === undefined) {
			return "";
		}
		const rawName = String(surfaceId).trim();
		if (rawName === "" || /^-?\d+$/.test(rawName)) {
			return surfaceId;
		}
		const lowerTarget = rawName.toLowerCase();

		// 1. Defined surface name lookup (`name,定義名`)
		const namesMap = this.names;
		if (namesMap) {
			for (const [sid, defName] of Object.entries(namesMap)) {
				const trimmed = String(defName ?? "").trim();
				if (trimmed && trimmed.toLowerCase() === lowerTarget) {
					return String(sid);
				}
			}
		}

		// 2. Scope-isolated alias lookup
		let list: number[] | null = null;
		if (scopeId === 0) {
			list =
				findAliasList(this.aliases, rawName, lowerTarget) ??
				findAliasList(
					this.charAliases?.[0] ?? this.charAliases?.["0"],
					rawName,
					lowerTarget,
				);
		} else if (scopeId === 1) {
			list =
				findAliasList(this.keroAliases, rawName, lowerTarget) ??
				findAliasList(
					this.charAliases?.[1] ?? this.charAliases?.["1"],
					rawName,
					lowerTarget,
				);
		} else {
			list = findAliasList(
				this.charAliases?.[scopeId] ?? this.charAliases?.[String(scopeId)],
				rawName,
				lowerTarget,
			);
		}

		if (!list || list.length === 0) {
			return surfaceId;
		}
		return String(list[Math.floor(Math.random() * list.length)]);
	},

	detectCollision(
		this: SurfaceCollisionContext,
		clickX: number,
		clickY: number,
		targetRect: unknown,
		surfaceId: number | string | null = null,
		scopeId = 0,
	): CollisionHitResult {
		const rect = targetRect as CollisionTargetRect | null | undefined;
		if (
			!rect?.width ||
			!rect.height ||
			rect.width <= 0 ||
			rect.height <= 0 ||
			!Number.isFinite(clickX) ||
			!Number.isFinite(clickY)
		) {
			return { name: "", canvasX: 0, canvasY: 0 };
		}

		const relX = (clickX - (rect.left ?? 0)) / rect.width;
		const relY = (clickY - (rect.top ?? 0)) / rect.height;

		const refW =
			rect.naturalWidth && rect.naturalWidth > 0
				? rect.naturalWidth
				: this.baseWidth && this.baseWidth > 0
					? this.baseWidth
					: 200;
		const refH =
			rect.naturalHeight && rect.naturalHeight > 0
				? rect.naturalHeight
				: this.baseHeight && this.baseHeight > 0
					? this.baseHeight
					: 400;

		const canvasX = Math.round(relX * refW);
		const canvasY = Math.round(relY * refH);

		const sid =
			surfaceId !== null && surfaceId !== undefined
				? String(surfaceId)
				: String(
						this.currentSurfaceIdFor?.(scopeId) ??
							defaultSurfaceIdFallback(scopeId),
					);

		const colList = this.collisions?.[sid] || this.collisions?.default || [];
		if (colList.length === 0) {
			return { name: "", canvasX, canvasY };
		}

		const sortKind = String(this.collisionSort || "none").toLowerCase();

		if (sortKind === "ascend" || sortKind === "id") {
			const sorted = colList.slice().sort((a, b) => {
				const idA = a.id ?? Number.MAX_SAFE_INTEGER;
				const idB = b.id ?? Number.MAX_SAFE_INTEGER;
				return idA - idB;
			});
			return findFirstHit(sorted, canvasX, canvasY);
		}

		if (sortKind === "descend") {
			const sorted = colList.slice().sort((a, b) => {
				const idA = a.id ?? -1;
				const idB = b.id ?? -1;
				return idB - idA;
			});
			return findFirstHit(sorted, canvasX, canvasY);
		}

		if (wasmBridge.isReady() && canvasX >= 0 && canvasY >= 0) {
			const wasmCols = toWasmCollisionList(colList);
			if (wasmCols) {
				const hitName = wasmBridge.findHitCollisionName(
					wasmCols,
					canvasX,
					canvasY,
				);
				if (hitName) {
					const hitLower = hitName.toLowerCase();
					const matched =
						colList.find((c) => c.name === hitName) ??
						colList.find(
							(c) => String(c.name ?? "").toLowerCase() === hitLower,
						);
					return buildCollisionHitResult(matched, canvasX, canvasY, hitName);
				}
			}
		}

		return findFirstHit(colList.slice().reverse(), canvasX, canvasY);
	},

	getCursorForCollision(
		this: SurfaceCollisionContext,
		scopeId: number | string,
		eventType: string,
		collisionName: string,
	): string | null {
		if (!this.cursors || !collisionName) return null;
		const evLower = String(eventType || "").toLowerCase();
		const colLower = String(collisionName).toLowerCase();

		for (const key of resolveScopeKeys(scopeId)) {
			const list = this.cursors[key];
			if (!Array.isArray(list)) continue;
			for (let i = list.length - 1; i >= 0; i--) {
				const entry = list[i];
				if (
					String(entry.event ?? "").toLowerCase() === evLower &&
					String(entry.collision ?? "").toLowerCase() === colLower
				) {
					return entry.cursor ?? null;
				}
			}
		}
		return null;
	},

	getTooltipForCollision(
		this: SurfaceCollisionContext,
		scopeId: number | string,
		collisionName: string,
	): string | null {
		if (!this.tooltips || !collisionName) return null;
		const colLower = String(collisionName).toLowerCase();

		for (const key of resolveScopeKeys(scopeId)) {
			const map = this.tooltips[key];
			if (!map || typeof map !== "object") continue;
			if (Object.hasOwn(map, collisionName)) {
				return map[collisionName];
			}
			for (const [k, v] of Object.entries(map)) {
				if (k.toLowerCase() === colLower) {
					return v;
				}
			}
		}
		return null;
	},

	isNoDragCollision(
		this: SurfaceCollisionContext & {
			nodragCollisions?: Record<string, string[]>;
		},
		scopeId: number | string,
		collisionName: string,
	): boolean {
		if (!this.nodragCollisions || !collisionName) return false;
		const colLower = String(collisionName).toLowerCase();
		for (const key of resolveScopeKeys(scopeId)) {
			const list = this.nodragCollisions[key];
			if (
				Array.isArray(list) &&
				list.some((n) => String(n).toLowerCase() === colLower)
			) {
				return true;
			}
		}
		return false;
	},

	isNoContextMenuCollision(
		this: SurfaceCollisionContext & {
			nocontextmenuCollisions?: Record<string, string[]>;
		},
		scopeId: number | string,
		collisionName: string,
	): boolean {
		if (!this.nocontextmenuCollisions || !collisionName) return false;
		const colLower = String(collisionName).toLowerCase();
		for (const key of resolveScopeKeys(scopeId)) {
			const list = this.nocontextmenuCollisions[key];
			if (
				Array.isArray(list) &&
				list.some((n) => String(n).toLowerCase() === colLower)
			) {
				return true;
			}
		}
		return false;
	},
};
