import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import {
	type CalendarScheduleItem,
	filterSchedulesForDmyag,
	formatYmd,
	normalizeDateKey,
} from "../../../ui/ts/ui/modal/modal-calendar-handlers.js";
import { modalTemplates } from "../../../ui/ts/ui/modal/modal-templates.js";

describe("SSP Calendar modifiable window & DMYAG schedule operations", () => {
	it("provides calendar-modal-content template with SSP menu structure", () => {
		const html = (modalTemplates as Record<string, string>)[
			"calendar-modal-content"
		];
		assert.ok(html);
		assert.ok(html.includes("SSP"));
		assert.ok(html.includes("LightSpeed MATERIA-Compatib"));
		assert.ok(html.includes("スケジュール編集(E)"));
		assert.ok(html.includes("予定を読む(B)"));
		assert.ok(html.includes("今日の予定(I)"));
		assert.ok(html.includes("すべて削除(D)"));
		assert.ok(html.includes("前月(P)"));
		assert.ok(html.includes("次月(N)"));
		assert.ok(html.includes("今月(H)"));
		assert.ok(html.includes("表示(V)"));
		assert.ok(html.includes("表示倍率(S)"));
		assert.ok(html.includes("スキン(K)"));
		assert.ok(html.includes("スケジュールセンサ(S)"));
		assert.ok(html.includes("閉じる(X)"));
	});

	it("normalizes date keys and formats YMD", () => {
		assert.equal(formatYmd(2026, 11, 5), "2026-12-05");
		assert.equal(normalizeDateKey("2026/2/3"), "2026-02-03");
		assert.equal(normalizeDateKey("2026-12-05"), "2026-12-05");
	});

	it("renders baseware sidebar (not ghost sidebar) inside calendar context menu", () => {
		const html = (modalTemplates as Record<string, string>)[
			"calendar-modal-content"
		];
		assert.ok(html.includes('id="calendar-context-menu"'));
		const css = fs.readFileSync(path.resolve("ui/css/menu-modal.css"), "utf8");
		assert.ok(css.includes('url("../assets/menu_sidebar.svg")'));
		assert.ok(fs.existsSync(path.resolve("ui/assets/menu_sidebar.svg")));
		const css = fs.readFileSync(
			path.resolve("ui/css/menu-modal.css"),
			"utf8",
		);
		assert.ok(css.includes('url("../assets/menu_sidebar.svg")'));
		assert.ok(fs.existsSync(path.resolve("ui/assets/menu_sidebar.svg")));
	});

	it("filters schedules accurately for DMYAG modes (Day/Month/Year/All/Ghost)", () => {
		const items: CalendarScheduleItem[] = [
			{
				id: "1",
				date: "2026-12-05",
				time: "10:00",
				title: "Today Sakura",
				memo: "",
				notified: false,
				ghost: "Sakura",
			},
			{
				id: "2",
				date: "2026-12-20",
				time: "15:00",
				title: "This Month Other",
				memo: "",
				notified: false,
				ghost: "Other",
			},
			{
				id: "3",
				date: "2026-05-01",
				time: "09:00",
				title: "This Year Sakura",
				memo: "",
				notified: false,
				ghost: "Sakura",
			},
			{
				id: "4",
				date: "2025-12-05",
				time: "12:00",
				title: "Last Year",
				memo: "",
				notified: false,
				ghost: "Other",
			},
		];

		// D: Day
		const dayRes = filterSchedulesForDmyag(
			items,
			"D",
			"2026-12-05",
			2026,
			11,
			"Sakura",
		);
		assert.deepEqual(
			dayRes.removed.map((i) => i.id),
			["1"],
		);
		assert.deepEqual(
			dayRes.keep.map((i) => i.id),
			["2", "3", "4"],
		);

		// M: Month
		const monthRes = filterSchedulesForDmyag(
			items,
			"M",
			"2026-12-05",
			2026,
			11,
			"Sakura",
		);
		assert.deepEqual(
			monthRes.removed.map((i) => i.id),
			["1", "2"],
		);
		assert.deepEqual(
			monthRes.keep.map((i) => i.id),
			["3", "4"],
		);

		// Y: Year
		const yearRes = filterSchedulesForDmyag(
			items,
			"Y",
			"2026-12-05",
			2026,
			11,
			"Sakura",
		);
		assert.deepEqual(
			yearRes.removed.map((i) => i.id),
			["1", "2", "3"],
		);
		assert.deepEqual(
			yearRes.keep.map((i) => i.id),
			["4"],
		);

		// A: All
		const allRes = filterSchedulesForDmyag(
			items,
			"A",
			"2026-12-05",
			2026,
			11,
			"Sakura",
		);
		assert.equal(allRes.removed.length, 4);
		assert.equal(allRes.keep.length, 0);

		// G: Ghost
		const ghostRes = filterSchedulesForDmyag(
			items,
			"G",
			"2026-12-05",
			2026,
			11,
			"Sakura",
		);
		assert.deepEqual(
			ghostRes.removed.map((i) => i.id),
			["1", "3"],
		);
		assert.deepEqual(
			ghostRes.keep.map((i) => i.id),
			["2", "4"],
		);
	});
});
