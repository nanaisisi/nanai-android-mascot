import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import { renderSubmenuContent } from "../../../ui/ts/ui/menu/submenu-renderer.js";
import {
	hitTestSspCalendar,
	parseSspCalendarSkinSpec,
} from "../../../ui/ts/ui/modal/calendar-skin-renderer.js";
import {
	applyCalendarSkinDescript,
	type CalendarScheduleItem,
	filterSchedulesForDmyag,
	formatYmd,
	normalizeDateKey,
} from "../../../ui/ts/ui/modal/modal-calendar-handlers.js";
import { modalTemplates } from "../../../ui/ts/ui/modal/modal-templates.js";

describe("SSP Calendar modifiable window & DMYAG schedule operations", () => {
	it("provides calendar-modal-content template as chromeless SSP skin stage with context menu", () => {
		const html = (modalTemplates as Record<string, string>)[
			"calendar-modal-content"
		];
		assert.ok(html);
		assert.ok(html.includes('id="calendar-window"'));
		assert.ok(html.includes('id="calendar-stage"'));
		assert.ok(html.includes('id="calendar-canvas"'));
		assert.ok(html.includes('id="calendar-schedule-section"'));
		assert.ok(html.includes('id="calendar-context-menu"'));
		assert.equal(html.includes("calendar-titlebar"), false);
		assert.equal(html.includes("calendar-menubar"), false);
	});

	it("parses SSP calendar descript.txt coordinates and hit-tests prev/next/days", () => {
		const spec = parseSspCalendarSkinSpec({
			"background.filename": "base\\bg",
			"table.left": "25",
			"table.top": "82",
			"table.right": "375",
			"table.bottom": "292",
			"day.filename": "num\\num",
			"prev.left": "349",
			"prev.top": "26",
			"prev.right": "360",
			"prev.bottom": "38",
			"next.left": "364",
			"next.top": "26",
			"next.right": "375",
			"next.bottom": "38",
		});
		assert.equal(spec.backgroundFilename, "base\\bg");
		assert.equal(spec.day.filename, "num\\num");
		assert.deepEqual(hitTestSspCalendar(spec, 355, 32, 2026, 11), {
			kind: "prev",
		});
		assert.deepEqual(hitTestSspCalendar(spec, 370, 32, 2026, 11), {
			kind: "next",
		});
		// 2026-12-01 is Tuesday (col 2, row 0)
		const cellW = (375 - 25) / 7;
		const cellH = (292 - 82) / 6;
		const hit = hitTestSspCalendar(
			spec,
			25 + cellW * 2.5,
			82 + cellH * 0.5,
			2026,
			11,
		);
		assert.deepEqual(hit, {
			kind: "day",
			day: 1,
			dateStr: "2026-12-01",
		});
	});

	it("bundles standard SSP calendar skin files under assets/calendar/skin/default", () => {
		const baseDir = path.resolve("assets/calendar/skin/default");
		assert.ok(fs.existsSync(path.join(baseDir, "descript.txt")));
		assert.ok(fs.existsSync(path.join(baseDir, "bg.png")));
		assert.ok(fs.existsSync(path.join(baseDir, "num0.png")));
		assert.ok(fs.existsSync(path.join(baseDir, "month1.png")));
		assert.ok(fs.existsSync(path.join(baseDir, "today.png")));
		assert.ok(fs.existsSync(path.join(baseDir, "current.png")));
		assert.ok(fs.existsSync(path.join(baseDir, "evt0.png")));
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
		const menuModalCss = fs.readFileSync(
			path.resolve("ui/css/menu-modal.css"),
			"utf8",
		);
		assert.ok(menuModalCss.includes('url("../assets/menu_sidebar.svg")'));
		assert.ok(fs.existsSync(path.resolve("ui/assets/menu_sidebar.svg")));
		assert.ok(menuModalCss.includes('url("../assets/menu_background.svg")'));
		assert.ok(fs.existsSync(path.resolve("ui/assets/menu_background.svg")));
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

		// B: Before selected date
		const beforeRes = filterSchedulesForDmyag(
			items,
			"B",
			"2026-12-05",
			2026,
			11,
			"Sakura",
		);
		assert.deepEqual(
			beforeRes.removed.map((i) => i.id),
			["3", "4"],
		);
		assert.deepEqual(
			beforeRes.keep.map((i) => i.id),
			["1", "2"],
		);
	});

	it("provides calendar-only baseware menu items in menu-iframe.html", () => {
		const html = fs.readFileSync(path.resolve("ui/menu-iframe.html"), "utf8");
		assert.ok(html.includes('id="cal-edit-schedule-btn"'));
		assert.ok(html.includes('id="cal-delete-btn"'));
		assert.ok(html.includes('id="cal-view-btn"'));
		assert.ok(html.includes('id="cal-scale-btn"'));
		assert.ok(html.includes('id="cal-skin-btn"'));
		assert.ok(html.includes('id="cal-sensor-btn"'));
		assert.ok(html.includes('id="cal-close-btn"'));
	});

	it("renders calendar submenus via renderSubmenuContent", () => {
		const origDoc = globalThis.document;
		const items: Array<{ text: string; cls: string }> = [];
		const mockContainer = {
			innerHTML: "",
			appendChild(el: { innerHTML?: string; className?: string }) {
				items.push({ text: el.innerHTML || "", cls: el.className || "" });
			},
		} as unknown as HTMLElement;
		globalThis.document = {
			createElement: (tag: string) => ({
				tagName: tag.toUpperCase(),
				type: "",
				className: "",
				innerHTML: "",
				disabled: false,
				addEventListener: () => {},
			}),
		} as unknown as Document;

		try {
			for (const subType of [
				"cal-delete",
				"cal-view",
				"cal-scale",
				"cal-skin",
				"cal-sensor",
			]) {
				items.length = 0;
				renderSubmenuContent({
					currentSubmenuType: subType,
					cachedGhosts: [],
					currentGhostName: null,
					cachedShells: [],
					currentShellName: null,
					cachedDressup: null,
					dressupScope: 0,
					cachedBalloons: [],
					currentBalloonTheme: null,
					cachedRecentGhosts: [],
					calendarState: {
						alwaysOnTop: true,
						alwaysCenter: false,
						scale: 1.25,
						skin: "default",
						skins: ["custom-skin"],
						sensors: ["TestSensor"],
					},
					container: mockContainer,
					dispatchSubmenuAction: () => {},
				});
				assert.ok(items.length > 0, `Expected items for ${subType}`);
			}
		} finally {
			globalThis.document = origDoc;
		}
	});

	it("applies and clears calendar.skin descript.txt CSS variables", () => {
		const props = new Map<string, string>();
		const mockEl = {
			style: {
				setProperty: (k: string, v: string) => props.set(k, v),
				removeProperty: (k: string) => props.delete(k),
			},
		} as unknown as HTMLElement;

		applyCalendarSkinDescript(mockEl, {
			"background.color.r": "240",
			"background.color.g": "245",
			"background.color.b": "255",
			"font.name": "Meiryo",
			"font.color.r": "20",
			"font.color.g": "30",
			"font.color.b": "40",
			"sunday.font.color.r": "200",
			"sunday.font.color.g": "30",
			"sunday.font.color.b": "30",
		});

		assert.equal(props.get("--cal-skin-bg"), "rgb(240, 245, 255)");
		assert.equal(props.get("--cal-skin-color"), "rgb(20, 30, 40)");
		assert.equal(props.get("--cal-skin-sun-color"), "rgb(200, 30, 30)");
		assert.equal(props.get("--cal-skin-font"), '"Meiryo", sans-serif');

		applyCalendarSkinDescript(mockEl, null);
		assert.equal(props.size, 0);
	});
});
