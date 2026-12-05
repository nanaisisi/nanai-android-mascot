/**
 * @file balloon-marker-dom.ts
 * @brief バルーン内の SHIORI Marker / \![set,balloonmarker] 文字列表示要素 (.sstp-message) の共通更新ヘルパー
 */

export function updateBalloonMarkerTextElement(
	balloonEl: HTMLElement | null | undefined,
	markerText: string,
): void {
	if (!balloonEl || typeof balloonEl.querySelector !== "function") return;
	const existing = balloonEl.querySelector(
		".sstp-message",
	) as HTMLElement | null;
	const normalized = typeof markerText === "string" ? markerText : "";
	if (normalized.length > 0) {
		if (existing) {
			if (existing.textContent !== normalized) {
				existing.textContent = normalized;
			}
		} else if (
			typeof document !== "undefined" &&
			typeof document.createElement === "function"
		) {
			const el = document.createElement("div");
			el.className = "sstp-message";
			el.setAttribute("aria-hidden", "true");
			el.textContent = normalized;
			balloonEl.appendChild(el);
		}
	} else if (existing) {
		existing.remove();
	}
}
