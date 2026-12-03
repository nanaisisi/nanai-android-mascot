import { parseValidRect } from "../../balloon-theme/balloon-theme-dom.js";

export function applyValidRectProperties(
	root: HTMLElement,
	props: Record<string, string>,
) {
	const {
		top: sliceTop,
		right: sliceRight,
		bottom: sliceBottom,
		left: sliceLeft,
	} = parseValidRect(props);

	const wwRaw =
		props["wordwrappoint.x"] ||
		props["sakura.wordwrappoint.x"] ||
		props["kero.wordwrappoint.x"] ||
		"";
	const ww = parseInt(wwRaw, 10);
	const effectiveRight =
		!Number.isNaN(ww) && ww < 0
			? Math.max(sliceRight, Math.abs(ww))
			: sliceRight;

	const padTop = `${sliceTop}px`;
	const padRight = `${effectiveRight}px`;
	const padBottom = `${sliceBottom}px`;
	const padLeft = `${sliceLeft}px`;

	const balloonEl = document.querySelector(".balloon") as HTMLElement | null;
	if (balloonEl) {
		balloonEl.style.padding = `${padTop} ${padRight} ${padBottom} ${padLeft}`;
	}
	root.style.setProperty(
		"--balloon-padding",
		`${padTop} ${padRight} ${padBottom} ${padLeft}`,
	);

	// [wordwrappoint.x,座標], [wordwrappoint.y,座標]:
	if (!Number.isNaN(ww) && (ww > 50 || ww < 0)) {
		const maxWidth = ww > 50 ? `${ww}px` : "100%";
		const textEl = document.querySelector(
			".balloon-text",
		) as HTMLElement | null;
		if (textEl) {
			textEl.style.maxWidth = maxWidth;
		}
		root.style.setProperty("--balloon-max-width", maxWidth);
	}

	const wwY = parseInt(props["wordwrappoint.y"], 10);
	if (!Number.isNaN(wwY) && wwY > 20) {
		const textEl = document.querySelector(
			".balloon-text",
		) as HTMLElement | null;
		if (textEl) {
			textEl.style.maxHeight = `${wwY}px`;
		}
		root.style.setProperty("--balloon-max-height", `${wwY}px`);
	}
}
