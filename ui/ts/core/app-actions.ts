/**
 * @file app-actions.ts
 * @brief アプリケーションメニューアクション・SHIORIイベント連携・ゴースト切り替え・バルーンテーマ切り替え制御モジュール (UKADOC準拠)
 *
 * 参考仕様:
 * - OnChoiceSelect: リコメンド・ポータル等の選択イベント
 * - OnUpdate: ネットワーク更新トリガー
 * - OnHeadline: ヘッドラインセンス参照
 * - OnBoot: 起動時イベント
 */
import { balloonActions } from "./actions/balloon-actions.js";
import { ghostActions } from "./actions/ghost-actions.js";
import { handleMenuActionImpl } from "./actions/menu-action-dispatcher.js";
import { networkActions } from "./actions/network-actions.js";
import { invoke, isTauriAvailable } from "./tauri-helper.js";

export * from "./actions/sstp-fmo-actions.js";
export * from "./async-parallel/index.js";

export const actionMethods = {
	...balloonActions,
	...ghostActions,
	...networkActions,

	async scanBalloons(this: {
		availableBalloons?: unknown[];
		balloonThemeManager?: { availableBalloons?: unknown[] };
	}) {
		if (isTauriAvailable()) {
			try {
				let res = await invoke("scan_balloons").catch(() => null);
				if (!res) {
					res = await invoke("list_balloons").catch(() => null);
				}
				if (Array.isArray(res)) {
					this.availableBalloons = res;
					if (this.balloonThemeManager) {
						this.balloonThemeManager.availableBalloons = res;
					}
					return res;
				}
			} catch (e) {
				console.error("Failed to scan balloons:", e);
			}
		}
		return [];
	},

	handleMenuAction(action: string, payload: unknown = null) {
		return handleMenuActionImpl(
			this as unknown as import("./actions/menu-action-dispatcher.js").MenuActionContext,
			action,
			payload,
		);
	},
};
