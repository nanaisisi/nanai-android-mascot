export interface SspRect {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

export interface SspCalendarSkinSpec {
	backgroundFilename: string;
	table: SspRect;
	firstDayOffset: number; // 0 = Sun, 1 = Mon, ...
	year: {
		x: number;
		y: number;
		spacing: number;
		filename: string;
	};
	month: {
		x: number;
		y: number;
		filename: string;
	};
	day: {
		x: number;
		y: number;
		spacing: number;
		filename: string;
		saturdayFilename: string;
		saturdaySpacing: number;
		holidayFilename: string;
		holidaySpacing: number;
	};
	today: {
		x: number;
		y: number;
		filename: string;
	};
	current: {
		x: number;
		y: number;
		filename: string;
	};
	prev: SspRect;
	next: SspRect;
	icon: SspRect & { width: number; height: number };
}

export interface SspCalendarRenderState {
	viewYear: number;
	viewMonth: number; // 0-11
	selectedDate: string; // YYYY-MM-DD
	todayDate: string; // YYYY-MM-DD
	scheduledDates: Set<string>;
}

export type SspCalendarHitResult =
	| { kind: "prev" }
	| { kind: "next" }
	| { kind: "day"; day: number; dateStr: string }
	| { kind: "bg" };

export type SkinImageLoader = (
	relPath: string,
) => Promise<HTMLImageElement | null>;

const MONTH_NAMES = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
] as const;

const WEEKDAY_NAMES = [
	"Sun",
	"Mon",
	"Tue",
	"Wed",
	"Thu",
	"Fri",
	"Sat",
] as const;

function parseNum(
	descript: Record<string, string> | undefined | null,
	key: string,
	fallback: number,
): number {
	const raw = descript?.[key];
	if (raw === undefined) return fallback;
	const n = Number.parseFloat(raw.trim());
	return Number.isFinite(n) ? n : fallback;
}

function parseStr(
	descript: Record<string, string> | undefined | null,
	key: string,
	fallback: string,
): string {
	const raw = descript?.[key]?.trim();
	return raw ? raw : fallback;
}

function parseFirstDayOffset(raw: string | undefined): number {
	const v = (raw || "Sun").trim().toLowerCase();
	const idx = WEEKDAY_NAMES.findIndex((d) => d.toLowerCase() === v);
	return idx >= 0 ? idx : 0;
}

export function parseSspCalendarSkinSpec(
	descript?: Record<string, string> | null,
): SspCalendarSkinSpec {
	const dayFilename = parseStr(descript, "day.filename", "num");
	const daySpacing = parseNum(descript, "day.spacing", -2);
	return {
		backgroundFilename: parseStr(
			descript,
			"background.filename",
			parseStr(descript, "background.bitmap.filename", "bg"),
		),
		table: {
			left: parseNum(descript, "table.left", 10),
			top: parseNum(descript, "table.top", 48),
			right: parseNum(descript, "table.right", 290),
			bottom: parseNum(descript, "table.bottom", 228),
		},
		firstDayOffset: parseFirstDayOffset(descript?.["table.firstday"]),
		year: {
			x: parseNum(descript, "year.pos.x", 10),
			y: parseNum(descript, "year.pos.y", 8),
			spacing: parseNum(descript, "year.spacing", 0),
			filename: parseStr(descript, "year.filename", "num"),
		},
		month: {
			x: parseNum(descript, "month.pos.x", 50),
			y: parseNum(descript, "month.pos.y", 6),
			filename: parseStr(descript, "month.filename", "month"),
		},
		day: {
			x: parseNum(descript, "day.pos.x", 4),
			y: parseNum(descript, "day.pos.y", 3),
			spacing: daySpacing,
			filename: dayFilename,
			saturdayFilename: parseStr(descript, "saturday.filename", "nums"),
			saturdaySpacing: parseNum(descript, "saturday.spacing", daySpacing),
			holidayFilename: parseStr(descript, "holiday.filename", "numh"),
			holidaySpacing: parseNum(descript, "holiday.spacing", daySpacing),
		},
		today: {
			x: parseNum(descript, "today.pos.x", 1),
			y: parseNum(descript, "today.pos.y", 1),
			filename: parseStr(descript, "today.filename", "today"),
		},
		current: {
			x: parseNum(descript, "current.pos.x", 1),
			y: parseNum(descript, "current.pos.y", 1),
			filename: parseStr(descript, "current.filename", "current"),
		},
		prev: {
			left: parseNum(descript, "prev.left", 258),
			top: parseNum(descript, "prev.top", 7),
			right: parseNum(descript, "prev.right", 272),
			bottom: parseNum(descript, "prev.bottom", 22),
		},
		next: {
			left: parseNum(descript, "next.left", 276),
			top: parseNum(descript, "next.top", 7),
			right: parseNum(descript, "next.right", 290),
			bottom: parseNum(descript, "next.bottom", 22),
		},
		icon: {
			left: parseNum(descript, "icon.left", 28),
			top: parseNum(descript, "icon.top", 18),
			right: parseNum(descript, "icon.right", 38),
			bottom: parseNum(descript, "icon.bottom", 28),
			width: parseNum(descript, "icon.width", 10),
			height: parseNum(descript, "icon.height", 10),
		},
	};
}

function inRect(x: number, y: number, r: SspRect): boolean {
	return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

function pad2(n: number): string {
	return String(n).padStart(2, "0");
}

export function hitTestSspCalendar(
	spec: SspCalendarSkinSpec,
	x: number,
	y: number,
	viewYear: number,
	viewMonth: number,
): SspCalendarHitResult {
	if (inRect(x, y, spec.prev)) {
		return { kind: "prev" };
	}
	if (inRect(x, y, spec.next)) {
		return { kind: "next" };
	}
	if (!inRect(x, y, spec.table)) {
		return { kind: "bg" };
	}
	const tableW = spec.table.right - spec.table.left;
	const tableH = spec.table.bottom - spec.table.top;
	if (tableW <= 0 || tableH <= 0) {
		return { kind: "bg" };
	}
	const col = Math.min(
		6,
		Math.max(0, Math.floor(((x - spec.table.left) / tableW) * 7)),
	);
	const row = Math.min(
		5,
		Math.max(0, Math.floor(((y - spec.table.top) / tableH) * 6)),
	);
	const rawFirst = new Date(viewYear, viewMonth, 1).getDay();
	const startCol = (rawFirst - spec.firstDayOffset + 7) % 7;
	const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
	const day = row * 7 + col - startCol + 1;
	if (day >= 1 && day <= daysInMonth) {
		return {
			kind: "day",
			day,
			dateStr: `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`,
		};
	}
	return { kind: "bg" };
}

function drawDigitRun(
	ctx: CanvasRenderingContext2D,
	digits: string,
	startX: number,
	startY: number,
	spacing: number,
	digitImgs: Array<HTMLImageElement | null>,
): void {
	let cursorX = startX;
	for (const ch of digits) {
		const idx = Number.parseInt(ch, 10);
		const img = Number.isFinite(idx) ? digitImgs[idx] : null;
		if (!img) continue;
		ctx.drawImage(img, cursorX, startY);
		cursorX += img.naturalWidth + spacing;
	}
}

function renderFallbackSspCalendar(
	ctx: CanvasRenderingContext2D,
	spec: SspCalendarSkinSpec,
	state: SspCalendarRenderState,
): { width: number; height: number } {
	const width = 300;
	const height = 240;

	// Classic SSP standard skin background
	ctx.fillStyle = "#f4f6f9";
	ctx.fillRect(0, 0, width, height);
	ctx.strokeStyle = "#8a94a6";
	ctx.lineWidth = 1;
	ctx.strokeRect(0.5, 0.5, width - 1, height - 1);

	// Header strip (0..22) + weekday strip (22..32) above spec.table.top (32)
	ctx.fillStyle = "#e3e8f0";
	ctx.fillRect(1, 1, width - 2, 31);
	ctx.fillStyle = "#b8c2d1";
	ctx.fillRect(1, 31, width - 2, 1);

	// Year & English Month
	ctx.fillStyle = "#1f2937";
	ctx.font = "bold 12px sans-serif";
	ctx.textBaseline = "middle";
	ctx.textAlign = "left";
	ctx.fillText(
		`${state.viewYear}  ${MONTH_NAMES[state.viewMonth] ?? ""}`,
		10,
		11,
	);

	// Prev / Next buttons matching spec.prev / spec.next
	const drawNavBtn = (r: SspRect, label: string) => {
		const w = r.right - r.left;
		const h = r.bottom - r.top;
		ctx.fillStyle = "#ffffff";
		ctx.fillRect(r.left, r.top, w, h);
		ctx.strokeStyle = "#94a3b8";
		ctx.strokeRect(r.left + 0.5, r.top + 0.5, w - 1, h - 1);
		ctx.fillStyle = "#334155";
		ctx.font = "10px sans-serif";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(label, r.left + w / 2, r.top + h / 2 + 0.5);
	};
	drawNavBtn(spec.prev, "<");
	drawNavBtn(spec.next, ">");

	const tableW = spec.table.right - spec.table.left;
	const tableH = spec.table.bottom - spec.table.top;
	const cellW = tableW / 7;
	const gridTop = spec.table.top;
	const cellH = tableH / 6;

	ctx.font = "bold 9px sans-serif";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	for (let c = 0; c < 7; c++) {
		const wd = (c + spec.firstDayOffset) % 7;
		ctx.fillStyle = wd === 0 ? "#c81e1e" : wd === 6 ? "#1d4ed8" : "#475569";
		ctx.fillText(
			WEEKDAY_NAMES[wd],
			spec.table.left + c * cellW + cellW / 2,
			25,
		);
	}

	// Grid lines
	ctx.strokeStyle = "#d1d5db";
	ctx.lineWidth = 1;
	ctx.strokeRect(spec.table.left + 0.5, gridTop + 0.5, tableW - 1, tableH - 1);
	for (let c = 1; c < 7; c++) {
		const x = Math.round(spec.table.left + c * cellW) + 0.5;
		ctx.beginPath();
		ctx.moveTo(x, gridTop);
		ctx.lineTo(x, spec.table.bottom);
		ctx.stroke();
	}
	for (let r = 1; r < 6; r++) {
		const y = Math.round(gridTop + r * cellH) + 0.5;
		ctx.beginPath();
		ctx.moveTo(spec.table.left, y);
		ctx.lineTo(spec.table.right, y);
		ctx.stroke();
	}

	const rawFirst = new Date(state.viewYear, state.viewMonth, 1).getDay();
	const startCol = (rawFirst - spec.firstDayOffset + 7) % 7;
	const daysInMonth = new Date(
		state.viewYear,
		state.viewMonth + 1,
		0,
	).getDate();

	ctx.font = "12px sans-serif";
	ctx.textAlign = "left";
	ctx.textBaseline = "top";
	for (let day = 1; day <= daysInMonth; day++) {
		const idx = startCol + day - 1;
		const col = idx % 7;
		const row = Math.floor(idx / 7);
		const cx = spec.table.left + col * cellW;
		const cy = gridTop + row * cellH;
		const dateStr = `${state.viewYear}-${pad2(state.viewMonth + 1)}-${pad2(day)}`;
		const wd = (col + spec.firstDayOffset) % 7;

		if (dateStr === state.todayDate) {
			ctx.fillStyle = "rgba(37, 99, 235, 0.14)";
			ctx.fillRect(cx + 1, cy + 1, cellW - 2, cellH - 2);
		}
		if (dateStr === state.selectedDate) {
			ctx.strokeStyle = "#2563eb";
			ctx.lineWidth = 1.5;
			ctx.strokeRect(cx + 1.5, cy + 1.5, cellW - 3, cellH - 3);
		}

		ctx.fillStyle = wd === 0 ? "#c81e1e" : wd === 6 ? "#1d4ed8" : "#111827";
		ctx.fillText(String(day), cx + 4, cy + 3);

		if (state.scheduledDates.has(dateStr)) {
			ctx.fillStyle = "#2563eb";
			ctx.fillRect(cx + 4, cy + cellH - 6, 8, 3);
		}
	}

	return { width, height };
}

export async function renderSspCalendarCanvas(
	canvas: HTMLCanvasElement,
	spec: SspCalendarSkinSpec,
	state: SspCalendarRenderState,
	loadImage: SkinImageLoader,
): Promise<{ width: number; height: number }> {
	const bgImg = await loadImage(spec.backgroundFilename);
	const dpr =
		typeof window !== "undefined" && window.devicePixelRatio > 0
			? window.devicePixelRatio
			: 1;

	if (!bgImg || bgImg.naturalWidth <= 0 || bgImg.naturalHeight <= 0) {
		const width = 300;
		const height = 240;
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		canvas.style.width = `${width}px`;
		canvas.style.height = `${height}px`;
		const ctx = canvas.getContext("2d");
		if (ctx) {
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, width, height);
			renderFallbackSspCalendar(ctx, spec, state);
		}
		return { width, height };
	}

	const width = bgImg.naturalWidth;
	const height = bgImg.naturalHeight;

	const loadDigitSet = (prefix: string) =>
		Promise.all(
			Array.from({ length: 10 }, (_, d) => loadImage(`${prefix}${d}`)),
		);

	const [
		yearDigits,
		dayDigits,
		satDigits,
		holDigits,
		monthImg,
		todayImg,
		currentImg,
		evtImg,
	] = await Promise.all([
		spec.year.filename === spec.day.filename
			? Promise.resolve(null)
			: loadDigitSet(spec.year.filename),
		loadDigitSet(spec.day.filename),
		loadDigitSet(spec.day.saturdayFilename),
		loadDigitSet(spec.day.holidayFilename),
		loadImage(`${spec.month.filename}${state.viewMonth + 1}`),
		loadImage(spec.today.filename),
		loadImage(spec.current.filename),
		loadImage("evt0").then((img) => img ?? loadImage("ic_etc0")),
	]);

	canvas.width = Math.round(width * dpr);
	canvas.height = Math.round(height * dpr);
	canvas.style.width = `${width}px`;
	canvas.style.height = `${height}px`;

	const ctx = canvas.getContext("2d");
	if (!ctx) return { width, height };
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	ctx.clearRect(0, 0, width, height);
	ctx.drawImage(bgImg, 0, 0);

	// Year
	drawDigitRun(
		ctx,
		String(state.viewYear),
		spec.year.x,
		spec.year.y,
		spec.year.spacing,
		yearDigits ?? dayDigits,
	);

	// Month
	if (monthImg) {
		ctx.drawImage(monthImg, spec.month.x, spec.month.y);
	}

	// Days (7 columns x 6 rows)
	const tableW = spec.table.right - spec.table.left;
	const tableH = spec.table.bottom - spec.table.top;
	const cellW = tableW / 7;
	const cellH = tableH / 6;
	const rawFirst = new Date(state.viewYear, state.viewMonth, 1).getDay();
	const startCol = (rawFirst - spec.firstDayOffset + 7) % 7;
	const daysInMonth = new Date(
		state.viewYear,
		state.viewMonth + 1,
		0,
	).getDate();

	for (let day = 1; day <= daysInMonth; day++) {
		const idx = startCol + day - 1;
		const col = idx % 7;
		const row = Math.floor(idx / 7);
		const cellX = spec.table.left + col * cellW;
		const cellY = spec.table.top + row * cellH;
		const dateStr = `${state.viewYear}-${pad2(state.viewMonth + 1)}-${pad2(day)}`;
		const wd = (col + spec.firstDayOffset) % 7;

		if (dateStr === state.todayDate && todayImg) {
			ctx.drawImage(todayImg, cellX + spec.today.x, cellY + spec.today.y);
		}
		if (dateStr === state.selectedDate && currentImg) {
			ctx.drawImage(currentImg, cellX + spec.current.x, cellY + spec.current.y);
		}

		let digits = dayDigits;
		let spacing = spec.day.spacing;
		if (wd === 0 && holDigits.some(Boolean)) {
			digits = holDigits;
			spacing = spec.day.holidaySpacing;
		} else if (wd === 6 && satDigits.some(Boolean)) {
			digits = satDigits;
			spacing = spec.day.saturdaySpacing;
		}

		drawDigitRun(
			ctx,
			String(day),
			cellX + spec.day.x,
			cellY + spec.day.y,
			spacing,
			digits,
		);

		if (state.scheduledDates.has(dateStr)) {
			if (evtImg) {
				ctx.drawImage(
					evtImg,
					cellX + spec.icon.left,
					cellY + spec.icon.top,
					spec.icon.width,
					spec.icon.height,
				);
			} else {
				ctx.fillStyle = "#2563eb";
				ctx.fillRect(cellX + spec.icon.left, cellY + spec.icon.top, 6, 4);
			}
		}
	}

	return { width, height };
}
