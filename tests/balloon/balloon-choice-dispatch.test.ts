import { describe, expect, it, vi } from "vitest";
import {
	type BalloonChoiceApp,
	dispatchBalloonAnchor,
	dispatchBalloonChoice,
} from "../../ui/ts/ghost/balloon-choice-dispatch.js";

function createTestApp(
	sendImpl: (event: string, refs?: unknown[]) => Promise<unknown>,
) {
	const sendShioriEvent = vi.fn(sendImpl);
	const playSakuraScript = vi.fn();
	const stop = vi.fn();
	const clearAllBalloons = vi.fn();
	const app: BalloonChoiceApp = {
		ghostController: { sendShioriEvent },
		playSakuraScript,
		sakuraPlayer: { stop, clearAllBalloons },
	};
	return { app, sendShioriEvent, playSakuraScript, stop, clearAllBalloons };
}

describe("balloon-choice-dispatch", () => {
	it("dispatches standard choice via OnChoiceSelectEx -> OnChoiceSelect and plays returned script", async () => {
		const { app, sendShioriEvent, playSakuraScript, stop, clearAllBalloons } =
			createTestApp(async (event) => {
				if (event === "OnChoiceSelect") {
					return { status: 200, value: "\\h\\s[0]ランダムトークだよ。\\e" };
				}
				return { status: 204, value: "" };
			});

		await dispatchBalloonChoice(app, "AITALK", "なんか話して");

		expect(stop).toHaveBeenCalledTimes(1);
		expect(clearAllBalloons).toHaveBeenCalledWith(app);
		expect(sendShioriEvent).toHaveBeenNthCalledWith(1, "OnChoiceSelectEx", [
			"なんか話して",
			"AITALK",
		]);
		expect(sendShioriEvent).toHaveBeenNthCalledWith(2, "OnChoiceSelect", [
			"AITALK",
			"なんか話して",
		]);
		expect(playSakuraScript).toHaveBeenCalledWith(
			"\\h\\s[0]ランダムトークだよ。\\e",
		);
	});

	it("dispatches On* choice directly and plays returned script", async () => {
		const { app, sendShioriEvent, playSakuraScript } = createTestApp(
			async () => ({ status: 200, value: "\\h\\s[5]おしゃべり開始！\\e" }),
		);

		await dispatchBalloonChoice(app, "OnAITalk", "なんか話して");

		expect(sendShioriEvent).toHaveBeenCalledTimes(1);
		expect(sendShioriEvent).toHaveBeenCalledWith("OnAITalk", []);
		expect(playSakuraScript).toHaveBeenCalledWith(
			"\\h\\s[5]おしゃべり開始！\\e",
		);
	});

	it("executes script: choice directly without calling sendShioriEvent", async () => {
		const { app, sendShioriEvent, playSakuraScript } = createTestApp(
			async () => ({}),
		);

		await dispatchBalloonChoice(
			app,
			"script:\\h\\s[1]直接スクリプト\\e",
			"話す",
		);

		expect(sendShioriEvent).not.toHaveBeenCalled();
		expect(playSakuraScript).toHaveBeenCalledWith("\\h\\s[1]直接スクリプト\\e");
	});

	it("falls back to choiceText when choiceId is empty", async () => {
		const { app, sendShioriEvent, playSakuraScript } = createTestApp(
			async (event) => {
				if (event === "OnChoiceSelect") {
					return { status: 200, value: "\\b[-1]\\e" };
				}
				return { status: 204, value: "" };
			},
		);

		await dispatchBalloonChoice(app, "", "なんでもない");

		expect(sendShioriEvent).toHaveBeenNthCalledWith(2, "OnChoiceSelect", [
			"なんでもない",
			"なんでもない",
		]);
		expect(playSakuraScript).toHaveBeenCalledWith("\\b[-1]\\e");
	});

	it("dispatches anchor via OnAnchorSelectEx -> OnAnchorSelect and plays returned script", async () => {
		const { app, sendShioriEvent, playSakuraScript } = createTestApp(
			async (event) => {
				if (event === "OnAnchorSelect") {
					return { status: 200, value: "\\hアンカー応答\\e" };
				}
				return { status: 204, value: "" };
			},
		);

		await dispatchBalloonAnchor(app, "anchor_topic", "トピック");

		expect(sendShioriEvent).toHaveBeenNthCalledWith(1, "OnAnchorSelectEx", [
			"トピック",
			"anchor_topic",
		]);
		expect(sendShioriEvent).toHaveBeenNthCalledWith(2, "OnAnchorSelect", [
			"anchor_topic",
			"トピック",
		]);
		expect(playSakuraScript).toHaveBeenCalledWith("\\hアンカー応答\\e");
	});
});
