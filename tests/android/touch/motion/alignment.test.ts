import { beforeEach, describe, expect, it } from "vitest";
import {
	applyShellDefaultAlignments,
	dispatchBuiltinSaori,
	executeBuiltinOsuwariSaori,
	handleSetAlignmentOnDesktop,
	handleWindowModeChanged,
	isStickyChildScope,
} from "../../../../ui/ts/ghost/command-handler/system/desktop.js";
import {
	applyAlignmentDragConstraint,
	calculateAlignmentPosition,
	clearAllScopeAlignmentStates,
	getAlignmentDragLock,
	getScopeAlignmentState,
	getScopeAlignmentTargetRect,
	isScopeAlignmentDragging,
	parseAlignmentSpec,
	parseOsuwariSaoriArgs,
	setScopeAlignmentDragging,
	setScopeAlignmentState,
	setScopeAlignmentTargetRect,
	updateOsuwariDragRatio,
} from "../../../../ui/ts/surface/interaction/drag/alignment.js";
import {
	isOsuwariPaused,
	setOsuwariPaused,
	shouldApplyZorderForScope,
} from "../../../../ui/ts/surface/interaction/drag/osuwari-loop.js";
import { getAlignmentToDesktop } from "../../../../ui/ts/surface/shell-manifest.js";

describe("alignment engine (alignmenttodesktop / osuwari)", () => {
	beforeEach(() => {
		clearAllScopeAlignmentStates();
	});

	it("parses basic directions, default, and invalid inputs", () => {
		expect(parseAlignmentSpec("bottom")).toEqual({
			type: "mode",
			state: { mode: "bottom" },
		});
		expect(parseAlignmentSpec("TOP")).toEqual({
			type: "mode",
			state: { mode: "top" },
		});
		expect(parseAlignmentSpec("free")).toEqual({
			type: "mode",
			state: { mode: "free" },
		});
		expect(parseAlignmentSpec("default")).toEqual({ type: "default" });
		expect(parseAlignmentSpec("unknown_dir")).toEqual({ type: "invalid" });
	});

	it("parses osuwari options with defaults, interval clamp, and origin shorthands", () => {
		const parsed = parseAlignmentSpec(
			"osuwari,--target=active,--origin=tl,--target-origin=center.top,--x=-20,--y=-90,--interval=3,--xmove,--area=workarea,--side=bottom,--margin=0_50_0_100,--zorder=back",
		);
		expect(parsed.type).toBe("mode");
		if (parsed.type !== "mode") return;
		expect(parsed.state.mode).toBe("osuwari");
		expect(parsed.state.osuwari).toEqual({
			target: { type: "active" },
			origin: { x: "left", y: "top" },
			targetOrigin: { x: "center", y: "top" },
			x: -20,
			y: -90,
			interval: 10,
			xmove: true,
			ymove: false,
			noclip: false,
			area: "workarea",
			side: "bottom",
			margin: { left: 0, top: 50, right: 0, bottom: 100 },
			zorder: "back",
		});
	});

	it("locks Y axis on top/bottom alignment and follows portrait monitor workArea across monitors", () => {
		const bottomState = { mode: "bottom" as const };
		expect(getAlignmentDragLock(bottomState)).toEqual({
			lockX: false,
			lockY: true,
		});

		// 横モニター (1920x1040) で上下ドラッグしようとしても Y は下端固定
		const onLandscape = applyAlignmentDragConstraint({
			state: bottomState,
			rawX: 500,
			rawY: 200,
			winWidth: 200,
			winHeight: 300,
			workArea: { x: 0, y: 0, width: 1920, height: 1040 },
		});
		expect(onLandscape.x).toBe(500);
		expect(onLandscape.y).toBe(740);
		expect(onLandscape.lockY).toBe(true);

		// 縦モニター (x=1920, 1080x1880) へ水平移動すると新ワークエリア下端に追従
		const onPortrait = applyAlignmentDragConstraint({
			state: bottomState,
			rawX: 2100,
			rawY: 740,
			winWidth: 200,
			winHeight: 300,
			workArea: { x: 1920, y: 0, width: 1080, height: 1880 },
		});
		expect(onPortrait.x).toBe(2100);
		expect(onPortrait.y).toBe(1580);
	});

	it("locks X axis on left/right alignment and allows free movement on free", () => {
		const leftRes = applyAlignmentDragConstraint({
			state: { mode: "left" },
			rawX: 400,
			rawY: 250,
			winWidth: 200,
			winHeight: 300,
			workArea: { x: 0, y: 0, width: 1920, height: 1040 },
		});
		expect(leftRes.x).toBe(0);
		expect(leftRes.y).toBe(250);
		expect(leftRes.lockX).toBe(true);
		expect(leftRes.lockY).toBe(false);

		expect(getAlignmentDragLock({ mode: "free" })).toEqual({
			lockX: false,
			lockY: false,
		});
	});

	it("calculates osuwari position with osuwaripos, fallback on clip, and Android no-target fallback", () => {
		const parsed = parseAlignmentSpec(
			"osuwari,--target=active,--origin=osuwari,--target-origin=center.top,--area=workarea,--side=bottom",
		);
		if (parsed.type !== "mode") throw new Error("unexpected parse result");

		// ukadoc 数値例: 窓 (400,400)-(1000,900), キャラ 200x300, osuwaripos (100,250) -> (600, 150)
		const onWindow = calculateAlignmentPosition({
			state: parsed.state,
			currentX: 0,
			currentY: 0,
			winWidth: 200,
			winHeight: 300,
			workArea: { x: 0, y: 0, width: 1920, height: 1040 },
			desktopArea: { x: 0, y: 0, width: 1920, height: 1080 },
			allMonitorsBounds: { x: 0, y: 0, width: 1920, height: 1080 },
			targetRect: { x: 400, y: 400, width: 600, height: 500 },
			surfacePoints: { osuwariPos: { x: 100, y: 250 } },
		});
		expect(onWindow.x).toBe(600);
		expect(onWindow.y).toBe(150);

		// 対象が見切れる位置 / Android (targetRect=null) では workarea + side=bottom 仮想矩形へフォールバック
		const fallback = calculateAlignmentPosition({
			state: parsed.state,
			currentX: 0,
			currentY: 0,
			winWidth: 200,
			winHeight: 300,
			workArea: { x: 0, y: 0, width: 1080, height: 1600 },
			targetRect: null,
			surfacePoints: { osuwariPos: { x: 100, y: 250 } },
		});
		expect(fallback.x).toBe(440);
		expect(fallback.y).toBe(1350);
	});

	it("tracks osuwari drag ratio on xmove and adapts when target width changes", () => {
		const parsed = parseAlignmentSpec("osuwari,--origin=tl,--xmove");
		if (parsed.type !== "mode") throw new Error("unexpected parse result");

		const target1 = { x: 300, y: 400, width: 800, height: 600 };
		const nextState = updateOsuwariDragRatio(
			parsed.state,
			600,
			400,
			200,
			300,
			target1,
		);
		expect(nextState.dragRatioX).toBeCloseTo(0.5);

		const target2 = { x: 300, y: 400, width: 600, height: 600 };
		const pos2 = calculateAlignmentPosition({
			state: nextState,
			currentX: 600,
			currentY: 400,
			winWidth: 200,
			winHeight: 300,
			workArea: { x: 0, y: 0, width: 1920, height: 1040 },
			targetRect: target2,
		});
		expect(pos2.x).toBe(500);
	});

	it("stores and retrieves per-scope alignment state and targetRect", () => {
		setScopeAlignmentState(1, { mode: "top" });
		expect(getScopeAlignmentState(1)).toEqual({ mode: "top" });
		expect(getScopeAlignmentState(0)).toBeNull();

		setScopeAlignmentTargetRect(0, { x: 100, y: 200, width: 600, height: 400 });
		expect(getScopeAlignmentTargetRect(0)).toEqual({
			x: 100,
			y: 200,
			width: 600,
			height: 400,
		});
	});

	it("clamps osuwari drag within targetRect when xmove is enabled and locks Y", () => {
		const parsed = parseAlignmentSpec("osuwari,--origin=tl,--xmove");
		if (parsed.type !== "mode") throw new Error("unexpected parse result");
		const targetRect = { x: 300, y: 400, width: 800, height: 600 };
		const res = applyAlignmentDragConstraint({
			state: parsed.state,
			rawX: 1500,
			rawY: 999,
			winWidth: 200,
			winHeight: 300,
			workArea: { x: 0, y: 0, width: 1920, height: 1040 },
			targetRect,
		});
		// xmove は targetRect 内側 [300, 300+800-200=900] にクランプされ、Y はロックされて 400 になる
		expect(res.x).toBe(900);
		expect(res.y).toBe(400);
		expect(res.lockX).toBe(false);
		expect(res.lockY).toBe(true);
	});

	it("prioritizes smaller scopeId for osuwari Z-order when multiple scopes sit on windows", () => {
		const entries = new Map([
			[0, { hasTargetWindow: true }],
			[1, { hasTargetWindow: true }],
		]);
		expect(shouldApplyZorderForScope(0, entries)).toBe(true);
		expect(shouldApplyZorderForScope(1, entries)).toBe(false);

		const keroOnly = new Map([
			[0, { hasTargetWindow: false }],
			[1, { hasTargetWindow: true }],
		]);
		expect(shouldApplyZorderForScope(0, keroOnly)).toBe(false);
		expect(shouldApplyZorderForScope(1, keroOnly)).toBe(true);
	});

	it("parses SAORI Osuwari.dll START/STOP with legacy defaults and option carry-over", () => {
		const first = parseOsuwariSaoriArgs([
			"START",
			"active",
			"tr",
			"-20",
			"-90",
			"50",
			"xmove",
			"side=bottom",
		]);
		expect(first.type).toBe("mode");
		if (first.type !== "mode" || !first.state.osuwari) return;
		expect(first.state.osuwari.origin).toEqual({ x: "right", y: "top" });
		expect(first.state.osuwari.area).toBe("desktop");
		expect(first.state.osuwari.xmove).toBe(true);
		expect(first.state.osuwari.side).toBe("bottom");

		// 7 つめ以降を省略すると前回の値を引き継ぐ
		const second = parseOsuwariSaoriArgs(
			["START", "@Editor", "tl", "0", "0", "100"],
			first.state.osuwari,
		);
		expect(second.type).toBe("mode");
		if (second.type !== "mode" || !second.state.osuwari) return;
		expect(second.state.osuwari.target).toEqual({
			type: "title",
			query: "Editor",
		});
		expect(second.state.osuwari.xmove).toBe(true);
		expect(second.state.osuwari.side).toBe("bottom");

		expect(parseOsuwariSaoriArgs(["STOP"])).toEqual({ type: "default" });
	});

	it("resolves getAlignmentToDesktop priority: shell scope > shell global > ghost scope > ghost global", () => {
		const ghostProps = {
			"seriko.alignmenttodesktop": "free",
			"sakura.seriko.alignmenttodesktop": "top",
		};
		const shellManifest = {
			descript: {
				properties: {
					"seriko.alignmenttodesktop": "bottom",
					"kero.seriko.alignmenttodesktop": "left",
				},
			},
		} as unknown as Parameters<typeof getAlignmentToDesktop>[0];

		// シェル側全体指定 (bottom) はゴースト側個別 (top) より優先される
		expect(getAlignmentToDesktop(shellManifest, 0, ghostProps)).toBe("bottom");
		// シェル側スコープ個別指定 (left) が最優先
		expect(getAlignmentToDesktop(shellManifest, 1, ghostProps)).toBe("left");
		// シェル側未設定時はゴースト側へフォールバック
		expect(getAlignmentToDesktop(null, 0, ghostProps)).toBe("top");
		expect(getAlignmentToDesktop(null, 1, ghostProps)).toBe("free");
	});

	it("executes builtin SAORI osuwari START/STOP and applies multi-scope shell defaults", async () => {
		const fakeHandler = {
			app: {
				surfaceManager: {
					shellManifest: {
						descript: {
							properties: {
								"sakura.seriko.alignmenttodesktop": "bottom",
								"char2.seriko.alignmenttodesktop": "top",
							},
						},
					},
					getAlignmentToDesktop: (sc: number) =>
						sc === 0 ? "bottom" : sc === 2 ? "top" : undefined,
				},
			},
			currentScope: 0,
		} as unknown as Parameters<typeof executeBuiltinOsuwariSaori>[0];

		await applyShellDefaultAlignments(fakeHandler.app);
		expect(getScopeAlignmentState(0)?.mode).toBe("bottom");
		expect(getScopeAlignmentState(1)?.mode).toBe("bottom");
		expect(getScopeAlignmentState(2)?.mode).toBe("top");

		// handler.player.currentScope を参照してサブキャラ (\1) へ適用されること
		const playerScopedHandler = {
			app: fakeHandler.app,
			player: { currentScope: 1 },
		} as unknown as Parameters<typeof handleSetAlignmentOnDesktop>[0];
		await handleSetAlignmentOnDesktop(playerScopedHandler, [
			"set:alignmenttodesktop",
			"alignmenttodesktop",
			"top",
		]);
		expect(getScopeAlignmentState(1)?.mode).toBe("top");

		const startRes = await executeBuiltinOsuwariSaori(
			fakeHandler,
			["START", "fix", "tl", "0", "0", "100", "xmove"],
			0,
		);
		expect(startRes).toEqual({ status: 200, result: "1" });
		expect(getScopeAlignmentState(0)?.mode).toBe("osuwari");
		expect(getScopeAlignmentState(0)?.osuwari?.xmove).toBe(true);

		const stopRes = await executeBuiltinOsuwariSaori(fakeHandler, ["STOP"], 0);
		expect(stopRes).toEqual({ status: 200, result: "1" });
		expect(getScopeAlignmentState(0)?.mode).toBe("bottom");

		const badRes = await executeBuiltinOsuwariSaori(
			fakeHandler,
			["UNKNOWN"],
			0,
		);
		expect(badRes).toEqual({ status: 400, result: "0" });

		setScopeAlignmentDragging(0, true);
		expect(isScopeAlignmentDragging(0)).toBe(true);
		setScopeAlignmentDragging(0, false);
		expect(isScopeAlignmentDragging(0)).toBe(false);

		const saoriHit = await dispatchBuiltinSaori(
			fakeHandler,
			"saori\\Osuwari.dll",
			["START", "fix"],
			0,
		);
		expect(saoriHit).toEqual({ status: 200, result: "1" });
		const saoriMiss = await dispatchBuiltinSaori(
			fakeHandler,
			"saori\\other.dll",
			["GET"],
			0,
		);
		expect(saoriMiss).toBeNull();

		// sticky window の親 (0) は osuwari 可能、子 (1) は除外
		const stickyHandler = {
			app: {
				surfaceManager: {
					getSerikoStickyWindows: () => [0, 1],
				},
			},
		} as unknown as Parameters<typeof isStickyChildScope>[0];
		expect(isStickyChildScope(stickyHandler, 0)).toBe(false);
		expect(isStickyChildScope(stickyHandler, 1)).toBe(true);

		// ウィンドウモード切替で一時停止・再開
		handleWindowModeChanged(true);
		expect(isOsuwariPaused()).toBe(true);
		handleWindowModeChanged(false);
		expect(isOsuwariPaused()).toBe(false);
		setOsuwariPaused(false);
	});
});
