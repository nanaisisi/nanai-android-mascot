import { getProfileSetting } from "../../../core/app-settings.js";

/**
 * ゴーストドラッグ・インタラクション関連の定数定義
 */

/** 長押しでメニューを表示するまでの遅延時間 (ms) */
export const LONG_PRESS_DELAY = 600;

/** 撫で（Stroke）と認識する移動積算距離 (px) */
export const STROKE_THRESHOLD = 50;

/**
 * プロファイル設定（`mouseStrokeThreshold`）から撫で感度閾値 (px) を取得する。
 * 未設定・範囲外の場合は `fallback`（範囲 `[10, 200]` にクランプ）を返す。
 */
export function getConfiguredStrokeThreshold(
	fallback: number = STROKE_THRESHOLD,
): number {
	const raw = getProfileSetting<number | string>("mouseStrokeThreshold");
	if (raw !== undefined && raw !== null && raw !== "") {
		const parsed = Number(raw);
		if (Number.isFinite(parsed) && parsed > 0) {
			return Math.min(200, Math.max(10, Math.round(parsed)));
		}
	}
	return fallback;
}

/** ドラッグ移動時の画面端パディング (px) */
export const DRAG_PADDING = 40;

/** 初期の遊び（微小な手振れ）の移動距離閾値 (px) */
export const DRAG_MIN_MOVE = 5;

/** タッチ操作時の初期の遊び閾値 (px) */
export const DRAG_MIN_MOVE_TOUCH = 12;

/** 左端スナップ退避判定（画面幅の割合） */
export const DOCK_LEFT_THRESHOLD = 0.12;

/** 右端スナップ退避判定（画面幅の割合） */
export const DOCK_RIGHT_THRESHOLD = 0.88;

/** ドッキング復帰時の画面端からのオフセット (px) */
export const DOCK_RESTORE_OFFSET = 120;
