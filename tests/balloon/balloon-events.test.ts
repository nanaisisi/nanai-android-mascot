import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { settingsMethods } from "../../ui/ts/core/app-settings.js";
import { shioriNotifyMethods } from "../../ui/ts/ghost/shiori-notify.js";

describe("Balloon SHIORI Events and Property Integration (Slot-10)", () => {
	it("sends OnBalloonClose and OnBalloonBreak notifications", async () => {
		const sentEvents: Array<{ event: string; references: string[] }> = [];
		const mockContext = {
			...shioriNotifyMethods,
			sendShioriNotify(event: string, references: unknown[] = []) {
				sentEvents.push({
					event,
					references: references.map(String),
				});
				return Promise.resolve("OK");
			},
		};

		await mockContext.sendBalloonCloseNotify("\\0Hello\\e", 0);
		assert.equal(sentEvents.length, 1);
		assert.equal(sentEvents[0].event, "OnBalloonClose");
		assert.deepEqual(sentEvents[0].references, ["\\0Hello\\e", "0"]);

		await mockContext.sendBalloonBreakNotify("\\0Interrupted\\e", 1);
		assert.equal(sentEvents.length, 2);
		assert.equal(sentEvents[1].event, "OnBalloonBreak");
		assert.deepEqual(sentEvents[1].references, ["\\0Interrupted\\e", "1"]);
	});

	it("triggers OnBalloonClose or OnBalloonBreak in hideBalloon", () => {
		const sentNotifications: Array<{
			type: string;
			script: string;
			scopeId: number | string;
		}> = [];
		const mockApp = {
			elements: {
				balloonDisplay: { style: { display: "block" } },
			},
			sakuraPlayer: {
				lastScript: "\\0Test dialogue\\e",
			},
			ghostController: {
				sendBalloonCloseNotify(script: string, scopeId: number | string) {
					sentNotifications.push({ type: "close", script, scopeId });
				},
				sendBalloonBreakNotify(script: string, scopeId: number | string) {
					sentNotifications.push({ type: "break", script, scopeId });
				},
			},
			...settingsMethods,
		};

		// 1. Hide balloon with default close reason
		mockApp.hideBalloon(0);
		assert.equal(mockApp.elements.balloonDisplay.style.display, "none");
		assert.equal(sentNotifications.length, 1);
		assert.equal(sentNotifications[0].type, "close");
		assert.equal(sentNotifications[0].script, "\\0Test dialogue\\e");
		assert.equal(sentNotifications[0].scopeId, 0);

		// 2. Hide balloon with break reason
		mockApp.hideBalloon(1, "break");
		assert.equal(sentNotifications.length, 2);
		assert.equal(sentNotifications[1].type, "break");
		assert.equal(sentNotifications[1].script, "\\0Test dialogue\\e");
		assert.equal(sentNotifications[1].scopeId, 1);

		// 3. Hide balloon with silent or timeout reason (no close/break notification)
		mockApp.hideBalloon(0, "timeout");
		mockApp.hideBalloon(0, "silent");
		assert.equal(sentNotifications.length, 2);
	});

	it("hideBalloon stops active playback, clears marker/pos-images, closes dialogs, and notifies timeout", () => {
		let stopped = false;
		let posImageRemoved = false;
		const closedDialogs: string[] = [];
		const timeoutNotifications: Array<{
			script: string;
			scopeId: number | string;
		}> = [];

		const markerEl = {
			textContent: "SSTP",
			style: { display: "block" },
		};
		const posImgEl = {
			remove() {
				posImageRemoved = true;
			},
		};
		const mockApp = {
			elements: {
				balloonDisplay: {
					style: { display: "block" },
					querySelectorAll(sel: string) {
						return sel.includes(".balloon-pos-image") ? [posImgEl] : [];
					},
					querySelector(sel: string) {
						return sel === ".balloon-marker-text" ? markerEl : null;
					},
				},
				balloonText: {
					innerHTML: "<p>hello</p>",
					textContent: "hello",
				},
			},
			sakuraPlayer: {
				isPlaying: true,
				lastScript: "\\0Hello\\e",
				stop() {
					stopped = true;
				},
			},
			modalDialogController: {
				choiceTimeoutTimer: setTimeout(() => {}, 10000),
				closeInputBox() {
					closedDialogs.push("input");
				},
				closeTextAreaBox() {
					closedDialogs.push("textarea");
				},
				closeTeachBox() {
					closedDialogs.push("teach");
				},
				closeCommunicateBox() {
					closedDialogs.push("communicate");
				},
			},
			ghostController: {
				sendBalloonCloseNotify() {},
				sendBalloonTimeoutNotify(script: string, scopeId: number | string) {
					timeoutNotifications.push({ script, scopeId });
				},
			},
			...settingsMethods,
		};

		mockApp.hideBalloon(0, "close");
		assert.equal(stopped, true);
		assert.equal(posImageRemoved, true);
		assert.equal(markerEl.textContent, "");
		assert.equal(markerEl.style.display, "none");
		assert.equal(mockApp.modalDialogController.choiceTimeoutTimer, null);
		assert.deepEqual(closedDialogs, [
			"input",
			"textarea",
			"teach",
			"communicate",
		]);

		mockApp.hideBalloon(0, "timeout");
		assert.equal(timeoutNotifications.length, 1);
		assert.equal(timeoutNotifications[0].script, "\\0Hello\\e");
		assert.equal(timeoutNotifications[0].scopeId, 0);
	});
});
