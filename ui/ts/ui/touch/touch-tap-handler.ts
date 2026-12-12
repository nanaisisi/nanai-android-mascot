/**
 * @file touch-tap-handler.js
 * @description タップ、ダブルタップ、長押し、2本指タップ認識ハンドラ
 */

import {
	TOUCH_GESTURE_TYPES,
	type TouchEventLike,
	type TouchGestureEventDetail,
} from "./touch-gesture-event.js";

export interface TouchRecognizerTarget {
	_longPressTimer: ReturnType<typeof setTimeout> | null;
	_hasMoved: boolean;
	_strokeTriggered: boolean;
	_isPinching: boolean;
	_longPressTriggered: boolean;
	_startX: number;
	_startY: number;
	_lastX: number;
	_lastY: number;
	_lastTime: number;
	_startTime: number;
	_twoFingerStartTime: number;
	_twoFingerMoved: boolean;
	_twoFingerCenter: { x: number; y: number };
	_lastTapTime: number;
	_lastTapX: number;
	_lastTapY: number;
	_tapCount: number;
	_twoFingerTapCount: number;
	_lastTwoFingerTapTime: number;
	_lastTwoFingerTapCenter: { x: number; y: number };
	_twoFingerSpent: boolean;
	options: {
		longPressDelay: number;
		twoFingerTapDelay: number;
		doubleTapDelay: number;
		doubleTapDistance: number;
	};
	emit: (event: string, payload?: TouchGestureEventDetail) => unknown;
}

/**
 * シングルタッチ開始時の長押しタイマー設定
 * @param {TouchRecognizerTarget} recognizer
 * @param {Event | TouchEventLike} e
 */
export function startLongPressTimer(
	recognizer: TouchRecognizerTarget,
	e: Event | TouchEventLike,
) {
	clearLongPressTimer(recognizer);
	recognizer._longPressTimer = setTimeout(() => {
		if (
			!recognizer._hasMoved &&
			!recognizer._strokeTriggered &&
			!recognizer._isPinching
		) {
			recognizer._longPressTriggered = true;
			recognizer._tapCount = 0;
			recognizer._lastTapTime = 0;
			recognizer.emit(TOUCH_GESTURE_TYPES.LONG_PRESS, {
				centerX: recognizer._startX,
				centerY: recognizer._startY,
				originalEvent: e,
			});
		}
	}, recognizer.options.longPressDelay);
}

/**
 * 長押しタイマーの解除
 * @param {TouchRecognizerTarget} recognizer
 */
export function clearLongPressTimer(recognizer: TouchRecognizerTarget) {
	if (recognizer._longPressTimer) {
		clearTimeout(recognizer._longPressTimer);
		recognizer._longPressTimer = null;
	}
}

/**
 * 2本指タップ完了判定
 * @param {TouchRecognizerTarget} recognizer
 * @param {TouchEvent | TouchEventLike} e
 * @returns {boolean} 2本指タップが発火したかどうか
 */
export function handleTwoFingerTapEnd(
	recognizer: TouchRecognizerTarget,
	e: TouchEvent | TouchEventLike,
): boolean {
	if (recognizer._isPinching || recognizer._twoFingerStartTime > 0) {
		const touches = e?.touches ?? [];
		const elapsed = Date.now() - recognizer._twoFingerStartTime;
		if (
			!recognizer._twoFingerMoved &&
			recognizer._twoFingerStartTime > 0 &&
			elapsed <= recognizer.options.twoFingerTapDelay &&
			touches.length === 0
		) {
			const now = Date.now();
			const center = recognizer._twoFingerCenter;
			const twoElapsed = now - (recognizer._lastTwoFingerTapTime || 0);
			const prevCenter = recognizer._lastTwoFingerTapCenter ?? { x: 0, y: 0 };
			const twoDist = Math.hypot(
				center.x - prevCenter.x,
				center.y - prevCenter.y,
			);
			const continued =
				twoElapsed >= 0 &&
				twoElapsed <= recognizer.options.doubleTapDelay &&
				twoDist <= recognizer.options.doubleTapDistance &&
				recognizer._lastTwoFingerTapTime > 0;
			recognizer._twoFingerTapCount = continued
				? recognizer._twoFingerTapCount + 1
				: 1;
			recognizer._lastTwoFingerTapTime = now;
			recognizer._lastTwoFingerTapCenter = { x: center.x, y: center.y };
			recognizer._twoFingerSpent = true;
			recognizer._tapCount = 0;
			recognizer._lastTapTime = 0;

			recognizer._isPinching = false;
			recognizer._twoFingerStartTime = 0;
			recognizer.emit(TOUCH_GESTURE_TYPES.TWO_FINGER_TAP, {
				centerX: center.x,
				centerY: center.y,
				tapCount: recognizer._twoFingerTapCount,
				originalEvent: e,
			});
			return true;
		}

		if (touches.length < 2) {
			recognizer._isPinching = false;
			if (touches.length === 1) {
				// 1本指が残っている場合はドラッグ起点およびタイムスタンプを更新
				const t = touches[0];
				if (t) {
					recognizer._startX = t.clientX;
					recognizer._startY = t.clientY;
					recognizer._lastX = t.clientX;
					recognizer._lastY = t.clientY;
				}
				recognizer._lastTime = Date.now();
				recognizer._startTime = recognizer._lastTime;
				recognizer._hasMoved = false;
			}
		}
		return true;
	}
	return false;
}

/**
 * シングルタップ / ダブルタップ完了判定
 * @param {TouchRecognizerTarget} recognizer
 * @param {TouchEvent | TouchEventLike} e
 */
export function handleTapOrDoubleTapEnd(
	recognizer: TouchRecognizerTarget,
	e: TouchEvent | TouchEventLike,
) {
	if (recognizer._twoFingerSpent) {
		recognizer._twoFingerSpent = false;
		return;
	}
	if (
		!recognizer._hasMoved &&
		!recognizer._longPressTriggered &&
		!recognizer._strokeTriggered
	) {
		const touch = e?.changedTouches?.[0];
		const tapX = touch ? touch.clientX : recognizer._startX;
		const tapY = touch ? touch.clientY : recognizer._startY;
		const now = Date.now();

		const elapsed = now - recognizer._lastTapTime;
		const distFromLastTap = Math.hypot(
			tapX - recognizer._lastTapX,
			tapY - recognizer._lastTapY,
		);

		const continued =
			recognizer._lastTapTime > 0 &&
			elapsed >= 0 &&
			elapsed <= recognizer.options.doubleTapDelay &&
			distFromLastTap <= recognizer.options.doubleTapDistance;

		recognizer._tapCount = continued ? recognizer._tapCount + 1 : 1;
		recognizer._lastTapTime = now;
		recognizer._lastTapX = tapX;
		recognizer._lastTapY = tapY;

		if (recognizer._tapCount >= 3) {
			recognizer.emit(TOUCH_GESTURE_TYPES.MULTI_TAP, {
				centerX: tapX,
				centerY: tapY,
				tapCount: recognizer._tapCount,
				originalEvent: e,
			});
		} else if (recognizer._tapCount === 2) {
			recognizer.emit(TOUCH_GESTURE_TYPES.DOUBLE_TAP, {
				centerX: tapX,
				centerY: tapY,
				tapCount: 2,
				originalEvent: e,
			});
		} else {
			recognizer.emit(TOUCH_GESTURE_TYPES.TAP, {
				centerX: tapX,
				centerY: tapY,
				tapCount: 1,
				originalEvent: e,
			});
		}
	}
}
