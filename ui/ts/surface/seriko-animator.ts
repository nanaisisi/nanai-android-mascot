/**
 * @file seriko-animator.ts
 * @brief SERIKO アニメーション（runonce / always / sometimes / rarely / never）の再生スケジューラ
 */

import type { ComposedLayerInput } from "./surface-compositor.js";

export interface SerikoPatternRecord {
	surface: string;
	wait: number;
	waitMax?: number | null;
	type: string;
	x: number;
	y: number;
}

export interface SerikoAnimationRecord {
	id: number;
	interval: string;
	patterns: SerikoPatternRecord[];
}

export type SerikoFrameCallback = (
	surfaceId: number | string,
	scopeId: number,
	layers: ComposedLayerInput[],
) => void | Promise<void>;

interface ScopeAnimSession {
	surfaceId: number | string;
	animations: SerikoAnimationRecord[];
	activeLayers: Map<number, ComposedLayerInput>;
	timers: Set<ReturnType<typeof setTimeout>>;
	runningAnimIds: Set<number>;
	disposed: boolean;
}

function resolvePatternWait(p: SerikoPatternRecord): number {
	const minWait = Math.max(10, Number(p.wait ?? 100));
	const maxWait =
		p.waitMax !== undefined && p.waitMax !== null
			? Math.max(minWait, Number(p.waitMax))
			: minWait;
	if (maxWait > minWait) {
		return minWait + Math.floor(Math.random() * (maxWait - minWait + 1));
	}
	return minWait;
}

function toLayerFile(surfaceVal: string): string {
	const trimmed = String(surfaceVal ?? "").trim();
	if (!trimmed) return "";
	if (/\.(png|bmp|jpg|jpeg|gif|webp)$/i.test(trimmed)) {
		return trimmed;
	}
	return `surface${trimmed}.png`;
}

export class SerikoAnimator {
	private sessions = new Map<number, ScopeAnimSession>();
	private onFrame: SerikoFrameCallback | null = null;

	setFrameCallback(cb: SerikoFrameCallback | null): void {
		this.onFrame = cb;
	}

	stopScope(scopeId = 0): void {
		const session = this.sessions.get(scopeId);
		if (!session) return;
		session.disposed = true;
		for (const timer of session.timers) {
			clearTimeout(timer);
		}
		session.timers.clear();
		session.activeLayers.clear();
		session.runningAnimIds.clear();
		this.sessions.delete(scopeId);
	}

	stopAll(): void {
		for (const scopeId of [...this.sessions.keys()]) {
			this.stopScope(scopeId);
		}
	}

	startScope(
		surfaceId: number | string,
		scopeId: number,
		animations: SerikoAnimationRecord[],
	): void {
		this.stopScope(scopeId);
		if (
			!this.onFrame ||
			!Array.isArray(animations) ||
			animations.length === 0
		) {
			return;
		}
		const session: ScopeAnimSession = {
			surfaceId,
			animations,
			activeLayers: new Map(),
			timers: new Set(),
			runningAnimIds: new Set(),
			disposed: false,
		};
		this.sessions.set(scopeId, session);

		for (const anim of animations) {
			if (!Array.isArray(anim.patterns) || anim.patterns.length === 0) {
				continue;
			}
			const interval = String(anim.interval || "never")
				.trim()
				.toLowerCase();
			if (interval === "runonce") {
				this.playAnimation(scopeId, session, anim, false);
			} else if (interval === "always") {
				this.playAnimation(scopeId, session, anim, true);
			} else if (
				interval === "sometimes" ||
				interval === "rarely" ||
				interval.startsWith("random")
			) {
				this.schedulePeriodic(scopeId, session, anim, interval);
			}
		}
	}

	playById(animId: number | string, scopeId = 0): void {
		const session = this.sessions.get(scopeId);
		if (!session || session.disposed) return;
		const targetId = Number(animId);
		const anim = session.animations.find((a) => Number(a.id) === targetId);
		if (!anim || !Array.isArray(anim.patterns) || anim.patterns.length === 0) {
			return;
		}
		this.playAnimation(scopeId, session, anim, false);
	}

	stopById(animId: number | string, scopeId = 0): void {
		const session = this.sessions.get(scopeId);
		if (!session || session.disposed) return;
		const targetId = Number(animId);
		session.runningAnimIds.delete(targetId);
		if (session.activeLayers.delete(targetId)) {
			this.emitComposedFrame(scopeId, session);
		}
	}

	private scheduleTimer(
		session: ScopeAnimSession,
		delayMs: number,
		fn: () => void,
	): void {
		if (session.disposed) return;
		const timer = setTimeout(() => {
			session.timers.delete(timer);
			if (!session.disposed) {
				fn();
			}
		}, delayMs);
		session.timers.add(timer);
	}

	private schedulePeriodic(
		scopeId: number,
		session: ScopeAnimSession,
		anim: SerikoAnimationRecord,
		interval: string,
	): void {
		const minDelay = interval === "rarely" ? 5000 : 1500;
		const range = interval === "rarely" ? 10000 : 3500;
		const delay = minDelay + Math.floor(Math.random() * range);
		this.scheduleTimer(session, delay, () => {
			this.playAnimation(scopeId, session, anim, false, () => {
				this.schedulePeriodic(scopeId, session, anim, interval);
			});
		});
	}

	private playAnimation(
		scopeId: number,
		session: ScopeAnimSession,
		anim: SerikoAnimationRecord,
		loop: boolean,
		onComplete?: () => void,
	): void {
		if (session.disposed || session.runningAnimIds.has(anim.id)) return;
		session.runningAnimIds.add(anim.id);

		const step = (idx: number) => {
			if (session.disposed || !session.runningAnimIds.has(anim.id)) return;
			if (idx >= anim.patterns.length) {
				session.runningAnimIds.delete(anim.id);
				if (loop) {
					this.scheduleTimer(session, 50, () => {
						this.playAnimation(scopeId, session, anim, true);
					});
				} else {
					onComplete?.();
				}
				return;
			}

			const p = anim.patterns[idx];
			const surfNum = Number(p.surface);
			const isClear =
				p.surface === "-1" || (Number.isFinite(surfNum) && surfNum < 0);
			if (isClear) {
				session.activeLayers.delete(anim.id);
			} else {
				const file = toLayerFile(p.surface);
				if (file) {
					session.activeLayers.set(anim.id, {
						file,
						x: Number(p.x ?? 0),
						y: Number(p.y ?? 0),
						type: String(p.type || "overlay").toLowerCase(),
					});
				}
			}
			const scheduleNext = () => {
				if (session.disposed || !session.runningAnimIds.has(anim.id)) return;
				const waitMs = resolvePatternWait(p);
				this.scheduleTimer(session, waitMs, () => {
					step(idx + 1);
				});
			};

			const frameResult = this.emitComposedFrame(scopeId, session);
			if (
				frameResult &&
				typeof (frameResult as PromiseLike<void>).then === "function"
			) {
				void Promise.resolve(frameResult)
					.catch(() => {})
					.finally(scheduleNext);
			} else {
				scheduleNext();
			}
		};

		step(0);
	}

	private emitComposedFrame(
		scopeId: number,
		session: ScopeAnimSession,
	): void | Promise<void> {
		if (session.disposed || !this.onFrame) return;
		const layers = [...session.activeLayers.entries()]
			.sort((a, b) => a[0] - b[0])
			.map(([, layer]) => layer);
		try {
			const result = this.onFrame(session.surfaceId, scopeId, layers);
			if (result && typeof (result as PromiseLike<void>).then === "function") {
				return Promise.resolve(result).catch(() => {});
			}
		} catch {
			// ignore callback errors
		}
	}
}
