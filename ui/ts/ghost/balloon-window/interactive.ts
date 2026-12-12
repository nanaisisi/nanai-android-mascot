/**
 * バルーンテキスト内の選択肢・アンカーなどインタラクティブ要素のイベントバインドモジュール
 */

import { emit } from "../../core/tauri-helper.js";

/**
 * 選択肢ボタン (\q) およびアンカーリンク (\_a) のクリックイベントを設定
 * @param {HTMLElement | null} balloonText
 * @param {number} scopeId
 */
export function setupInteractiveElements(
	balloonText: HTMLElement,
	scopeId: number,
) {
	if (!balloonText) return;

	// 選択肢ボタン (\q)
	balloonText.querySelectorAll(".balloon-choice-btn").forEach((btn) => {
		const btnEl = btn as HTMLElement;
		if (btnEl.dataset?.choiceBound === "1") return;
		if (btnEl.dataset) btnEl.dataset.choiceBound = "1";
		const setSelected = (selected: boolean) => {
			btnEl.classList?.toggle?.("is-selected", selected);
			btnEl.setAttribute?.("aria-selected", selected ? "true" : "false");
		};
		btn.addEventListener("mouseenter", () => setSelected(true));
		btn.addEventListener("mouseleave", () => setSelected(false));
		btn.addEventListener("focus", () => setSelected(true));
		btn.addEventListener("blur", () => setSelected(false));
		btn.addEventListener("click", (e: Event) => {
			e.stopPropagation();
			const choiceId =
				btn.getAttribute("data-choice-id") ?? btn.getAttribute("data-id") ?? "";
			const choiceText = btn.textContent;
			void emit("balloon-choice-selected", {
				scopeId,
				choiceId,
				choiceText,
			});
		});
	});

	// アンカーリンク (\_a)
	balloonText.querySelectorAll(".balloon-anchor").forEach((anchor) => {
		const anchorEl = anchor as HTMLElement;
		if (anchorEl.dataset?.anchorBound === "1") return;
		if (anchorEl.dataset) anchorEl.dataset.anchorBound = "1";
		anchor.addEventListener("click", (e: Event) => {
			e.preventDefault?.();
			e.stopPropagation();
			const anchorId =
				anchor.getAttribute("data-anchor-id") ??
				anchor.getAttribute("data-id") ??
				"";
			void emit("balloon-anchor-selected", {
				scopeId,
				anchorId,
				anchorText: anchor.textContent,
			});
		});
	});
}
