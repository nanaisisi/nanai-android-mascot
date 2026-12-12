import { resolveContainedImageRect } from "../../core/events/mouse/collision.js";
import {
	isImagePixelTransparent,
	type PixelTransparencyOptions,
} from "./alpha-hit-mask.js";

export type { PixelTransparencyOptions };
export { resolveContainedImageRect };

/**
 * 画像の指定座標が透明ピクセルか判定するユーティリティ
 * クリックスルーおよび透明領域タップ無視の補助に使用
 */
export function isPixelTransparent(
	img: HTMLElement | null,
	clientX: number,
	clientY: number,
	options?: PixelTransparencyOptions,
): boolean {
	return isImagePixelTransparent(img, clientX, clientY, options);
}
