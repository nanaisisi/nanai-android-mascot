import {
	getProfileState,
	removeProfileState,
	setProfileState,
} from "../../../core/app-settings.js";

export interface BalloonDragInteractionHost {
	balloonOffsetX?: number;
	balloonOffsetY?: number;
}

/**
 * バルーンのドラッグ移動およびキャラクター追従・オフセット永続化管理
 */
export class BalloonDragManager {
	private balloonOffsetX: number | undefined;
	private balloonOffsetY: number | undefined;
	interaction: BalloonDragInteractionHost;
	private readonly boundBalloons = new WeakSet<HTMLElement>();
	private readonly balloonOffsets = new Map<number, { x: number; y: number }>();
	/**
	 * @param {import('./interaction.js').InteractionManager} interaction
	 */
	constructor(interaction: BalloonDragInteractionHost) {
		this.interaction = interaction;
		this.balloonOffsetX = undefined;
		this.balloonOffsetY = undefined;

		this.restoreOffset();
	}

	getOffsetX(): number | undefined {
		return this.balloonOffsetX;
	}

	setOffsetX(val: number | undefined): void {
		this.balloonOffsetX = val;
	}

	getOffsetY(): number | undefined {
		return this.balloonOffsetY;
	}

	setOffsetY(val: number | undefined): void {
		this.balloonOffsetY = val;
	}

	restoreOffset() {
		try {
			const savedOffset = getProfileState("nanai_balloon_offset");
			if (savedOffset) {
				const parsed = JSON.parse(savedOffset);
				if (typeof parsed.x === "number" && typeof parsed.y === "number") {
					this.balloonOffsetX = parsed.x;
					this.balloonOffsetY = parsed.y;
				}
			}
		} catch (_) {
			// LocalStorage access restricted or unavailable
		}
	}

	resetOffset() {
		this.balloonOffsetX = 0;
		this.balloonOffsetY = 0;
		this.balloonOffsets.clear();
		try {
			removeProfileState("nanai_balloon_offset");
			for (const sc of [1, 2, 3, 4]) {
				removeProfileState(`nanai_balloon_offset_${sc}`);
			}
		} catch (_) {}

		if (typeof document !== "undefined") {
			const balloons = document.querySelectorAll(".balloon-display");
			balloons.forEach((el) => {
				const bEl = el as HTMLElement;
				if (bEl?.style) {
					bEl.style.left = "";
					bEl.style.top = "";
					bEl.style.right = "";
					bEl.style.bottom = "";
					bEl.style.transform = "";
				}
			});
		}
	}

	updateFollowPosition(newX: number, newY: number) {
		const balloon = document.getElementById("balloon-display");
		if (!balloon) return;

		const offsetX = this.balloonOffsetX !== undefined ? this.balloonOffsetX : 0;
		const offsetY =
			this.balloonOffsetY !== undefined ? this.balloonOffsetY : -120;
		balloon.style.left = `${newX + offsetX}px`;
		balloon.style.top = `${Math.max(20, newY + offsetY)}px`;
	}

	setupBalloonDragging(ghostTarget: HTMLElement, scopeId = 0) {
		const balloonId =
			scopeId === 0
				? "balloon-display"
				: scopeId === 1
					? "kero-balloon-display"
					: `char-balloon-display-${scopeId}`;
		const balloon = document.getElementById(balloonId);
		if (!balloon || this.boundBalloons.has(balloon)) return;
		this.boundBalloons.add(balloon);

		let isBalloonDragging = false;
		let hasMovedDuringDrag = false;
		let bStartX = 0;
		let bStartY = 0;
		let bInitialLeft = 0;
		let bInitialTop = 0;
		let bParentLeft = 0;
		let bParentTop = 0;

		const onStart = (
			clientX: number,
			clientY: number,
			targetEl: EventTarget | null,
		) => {
			const targetAsEl = targetEl as Element | null;
			if (
				targetAsEl?.closest?.("a, button, .balloon-choice-btn, .balloon-anchor")
			) {
				return false;
			}
			const tagName =
				targetEl && "tagName" in targetEl
					? String((targetEl as { tagName?: unknown }).tagName ?? "")
					: "";
			if (tagName === "A" || tagName === "BUTTON") return false;
			if (
				typeof document !== "undefined" &&
				document.documentElement?.style
					?.getPropertyValue("--balloon-dontmove")
					?.trim() === "1"
			) {
				return false;
			}
			isBalloonDragging = true;
			hasMovedDuringDrag = false;
			bStartX = clientX;
			bStartY = clientY;

			const rect = balloon.getBoundingClientRect();
			const parentRect = (
				balloon.offsetParent as HTMLElement | null
			)?.getBoundingClientRect?.() ?? { left: 0, top: 0 };
			bParentLeft = parentRect.left;
			bParentTop = parentRect.top;
			bInitialLeft = rect.left - bParentLeft + rect.width / 2;
			bInitialTop = rect.top - bParentTop + rect.height / 2;

			balloon.style.cursor = "grabbing";
			return true;
		};

		let rafPending = false;
		let targetLeft = 0;
		let targetTop = 0;

		const onMove = (clientX: number, clientY: number) => {
			if (!isBalloonDragging) return;

			const deltaX = clientX - bStartX;
			const deltaY = clientY - bStartY;
			if (!hasMovedDuringDrag && Math.hypot(deltaX, deltaY) > 5) {
				hasMovedDuringDrag = true;
				if (balloon.dataset) {
					balloon.dataset.justDragged = "1";
				}
			}

			targetLeft = bInitialLeft + deltaX;
			targetTop = bInitialTop + deltaY;

			if (!rafPending) {
				rafPending = true;
				requestAnimationFrame(() => {
					rafPending = false;
					if (!isBalloonDragging) return;

					balloon.style.right = "auto";
					balloon.style.bottom = "auto";
					balloon.style.left = `${targetLeft}px`;
					balloon.style.top = `${targetTop}px`;
					const scaleMatch = balloon.style.transform?.match(/scale\([^)]+\)/);
					balloon.style.transform = scaleMatch
						? `translate(-50%, -50%) ${scaleMatch[0]}`
						: "translate(-50%, -50%)";

					// キャラクターの中心位置に対する相対オフセットを記録
					const ghostRect = ghostTarget.getBoundingClientRect();
					const ghostCenterX = ghostRect.left + ghostRect.width / 2;
					const ghostCenterY = ghostRect.top + ghostRect.height / 2;

					const offsetX = bParentLeft + targetLeft - ghostCenterX;
					const offsetY = bParentTop + targetTop - ghostCenterY;
					this.balloonOffsets.set(scopeId, { x: offsetX, y: offsetY });
					if (scopeId === 0) {
						this.balloonOffsetX = offsetX;
						this.balloonOffsetY = offsetY;
						this.interaction.balloonOffsetX = offsetX;
						this.interaction.balloonOffsetY = offsetY;
					}
				});
			}
		};

		const onEnd = () => {
			if (isBalloonDragging) {
				isBalloonDragging = false;
				rafPending = false;
				balloon.style.cursor = "";
				if (hasMovedDuringDrag && balloon.dataset) {
					setTimeout(() => {
						if (balloon.dataset?.justDragged === "1") {
							delete balloon.dataset.justDragged;
						}
					}, 120);
				}
				hasMovedDuringDrag = false;
				// 相対オフセットを保存
				const savedOffset =
					this.balloonOffsets.get(scopeId) ??
					(scopeId === 0 &&
					this.balloonOffsetX !== undefined &&
					this.balloonOffsetY !== undefined
						? { x: this.balloonOffsetX, y: this.balloonOffsetY }
						: undefined);
				if (savedOffset) {
					const storageKey =
						scopeId === 0
							? "nanai_balloon_offset"
							: `nanai_balloon_offset_${scopeId}`;
					try {
						setProfileState(storageKey, JSON.stringify(savedOffset));
					} catch (_) {
						// LocalStorage access restricted or unavailable
					}
				}
			}
		};

		balloon.addEventListener("mousedown", (e) => {
			if (e.button !== 0) return;
			if (onStart(e.clientX, e.clientY, e.target)) {
				e.stopPropagation();
			}
		});

		globalThis.addEventListener("mousemove", (e) => {
			onMove(e.clientX, e.clientY);
		});

		globalThis.addEventListener("mouseup", onEnd);

		balloon.addEventListener(
			"touchstart",
			(e) => {
				const touch = e.touches[0];
				if (touch && onStart(touch.clientX, touch.clientY, e.target)) {
					e.stopPropagation();
				}
			},
			{ passive: true },
		);

		globalThis.addEventListener(
			"touchmove",
			(e) => {
				if (isBalloonDragging && e.cancelable) {
					e.preventDefault?.();
				}
				const touch = e.touches[0];
				if (touch) onMove(touch.clientX, touch.clientY);
			},
			{ passive: false },
		);

		globalThis.addEventListener("touchend", onEnd);
		globalThis.addEventListener("touchcancel", onEnd);
	}
}
