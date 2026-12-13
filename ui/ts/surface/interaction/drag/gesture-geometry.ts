export const GESTURE_DIRECTIONS = [
	"right",
	"right_down",
	"down",
	"left_down",
	"left",
	"left_up",
	"up",
	"right_up",
] as const;

export function detectGestureDirection(dx: number, dy: number): string {
	const angle = Math.atan2(dy, dx);
	const index = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
	return GESTURE_DIRECTIONS[index];
}

/**
 * 軌跡点列から円回転ジェスチャ（circle.cw / circle.ccw）を検出する。
 * 十分な周回角（270度以上）と半径・移動距離を満たさない場合は null を返す。
 */
export function detectCircularGestureDirection(
	points: ReadonlyArray<{ x: number; y: number }>,
): "circle.cw" | "circle.ccw" | null {
	if (points.length < 8) return null;

	let minX = Infinity;
	let maxX = -Infinity;
	let minY = Infinity;
	let maxY = -Infinity;
	let totalLen = 0;

	for (let i = 0; i < points.length; i += 1) {
		const p = points[i];
		if (p.x < minX) minX = p.x;
		if (p.x > maxX) maxX = p.x;
		if (p.y < minY) minY = p.y;
		if (p.y > maxY) maxY = p.y;
		if (i > 0) {
			totalLen += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
		}
	}

	if (totalLen < 60 || Math.min(maxX - minX, maxY - minY) < 20) {
		return null;
	}

	const cx = (minX + maxX) / 2;
	const cy = (minY + maxY) / 2;
	let totalAngle = 0;
	let prevAngle: number | null = null;

	for (const p of points) {
		const r = Math.hypot(p.x - cx, p.y - cy);
		if (r < 6) continue;
		const angle = Math.atan2(p.y - cy, p.x - cx);
		if (prevAngle !== null) {
			let delta = angle - prevAngle;
			if (delta > Math.PI) delta -= Math.PI * 2;
			if (delta < -Math.PI) delta += Math.PI * 2;
			totalAngle += delta;
		}
		prevAngle = angle;
	}

	if (Math.abs(totalAngle) < Math.PI * 1.5) return null;
	// スクリーン座標（+Y が下）では時計回り（circle.cw）で角度が増加する
	return totalAngle > 0 ? "circle.cw" : "circle.ccw";
}
