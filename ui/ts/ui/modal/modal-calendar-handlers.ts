import { getProfileState, setProfileState } from "../../core/app-settings.js";
import {
	emit,
	invoke,
	isTauriAvailable,
	listen,
} from "../../core/tauri-helper.js";
import type { ModalManagerHost } from "../templates/modal-types.js";

export interface CalendarScheduleItem {
	id: string;
	date: string;
	time: string;
	title: string;
	memo: string;
	notified: boolean;
	ghost?: string | null;
}

export type DmyagMode = "D" | "M" | "Y" | "B" | "A" | "G";

export interface CalendarPrefs {
	alwaysOnTop: boolean;
	alwaysCenter: boolean;
	scale: number;
	skin: string;
}

const CALENDAR_PREFS_KEY = "nanai_calendar_prefs";
const CALENDAR_FALLBACK_SCHEDULES_KEY = "nanai_calendar_schedules_fallback";

function pad2(n: number): string {
	return String(n).padStart(2, "0");
}

export function formatYmd(
	year: number,
	monthIndex: number,
	day: number,
): string {
	return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

export function normalizeDateKey(raw: string): string {
	const cleaned = String(raw || "")
		.trim()
		.replace(/\//g, "-");
	const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(cleaned);
	if (!m) return cleaned;
	return `${m[1]}-${pad2(Number(m[2]))}-${pad2(Number(m[3]))}`;
}

export function filterSchedulesForDmyag(
	items: CalendarScheduleItem[],
	mode: DmyagMode,
	selectedDate: string,
	viewYear: number,
	viewMonthIndex: number,
	currentGhost: string,
): { keep: CalendarScheduleItem[]; removed: CalendarScheduleItem[] } {
	const dayKey = normalizeDateKey(selectedDate);
	const monthPrefix = `${viewYear}-${pad2(viewMonthIndex + 1)}-`;
	const yearPrefix = `${viewYear}-`;
	const keep: CalendarScheduleItem[] = [];
	const removed: CalendarScheduleItem[] = [];

	for (const item of items) {
		const itemDay = normalizeDateKey(item.date);
		let match = false;
		if (mode === "D") {
			match = itemDay === dayKey;
		} else if (mode === "M") {
			match = itemDay.startsWith(monthPrefix);
		} else if (mode === "Y") {
			match = itemDay.startsWith(yearPrefix);
		} else if (mode === "B") {
			match = itemDay < dayKey;
		} else if (mode === "A") {
			match = true;
		} else if (mode === "G") {
			match = Boolean(currentGhost) && (item.ghost || "") === currentGhost;
		}
		if (match) {
			removed.push(item);
		} else {
			keep.push(item);
		}
	}
	return { keep, removed };
}

function loadCalendarPrefs(): CalendarPrefs {
	const defaults: CalendarPrefs = {
		alwaysOnTop: false,
		alwaysCenter: true,
		scale: 1,
		skin: "default",
	};
	try {
		const raw = getProfileState(CALENDAR_PREFS_KEY);
		if (!raw) return defaults;
		const parsed = JSON.parse(raw) as Partial<CalendarPrefs>;
		return {
			alwaysOnTop: Boolean(parsed.alwaysOnTop),
			alwaysCenter:
				parsed.alwaysCenter !== undefined ? Boolean(parsed.alwaysCenter) : true,
			scale:
				typeof parsed.scale === "number" && parsed.scale > 0 ? parsed.scale : 1,
			skin:
				typeof parsed.skin === "string" && parsed.skin
					? parsed.skin
					: "default",
		};
	} catch {
		return defaults;
	}
}

function saveCalendarPrefs(prefs: CalendarPrefs): void {
	try {
		setProfileState(CALENDAR_PREFS_KEY, JSON.stringify(prefs));
	} catch {
		// Ignore persistence errors in restricted environments
	}
}

async function fetchSchedules(): Promise<CalendarScheduleItem[]> {
	if (isTauriAvailable()) {
		try {
			const res = await invoke<CalendarScheduleItem[]>("get_schedules");
			return Array.isArray(res) ? res : [];
		} catch {
			return [];
		}
	}
	try {
		const raw = getProfileState(CALENDAR_FALLBACK_SCHEDULES_KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw) as CalendarScheduleItem[];
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
}

async function persistAddSchedule(item: CalendarScheduleItem): Promise<void> {
	if (isTauriAvailable()) {
		await invoke("add_schedule", { item }).catch(() => {});
		return;
	}
	const list = await fetchSchedules();
	const next = list.filter((i) => i.id !== item.id);
	next.push(item);
	setProfileState(CALENDAR_FALLBACK_SCHEDULES_KEY, JSON.stringify(next));
}

async function persistDeleteSchedule(id: string): Promise<void> {
	if (isTauriAvailable()) {
		await invoke("delete_schedule", { id }).catch(() => {});
		return;
	}
	const list = await fetchSchedules();
	const next = list.filter((i) => i.id !== id);
	setProfileState(CALENDAR_FALLBACK_SCHEDULES_KEY, JSON.stringify(next));
}

let activeCalendarAbort: AbortController | null = null;

export function setupCalendarListeners(
	modalHost: ModalManagerHost,
	root: HTMLElement,
): void {
	activeCalendarAbort?.abort();
	activeCalendarAbort = new AbortController();
	const { signal } = activeCalendarAbort;
	const calWin = root.querySelector<HTMLElement>("#calendar-window");
	const gridEl = root.querySelector<HTMLElement>("#calendar-grid");
	const monthLabelEl = root.querySelector<HTMLElement>("#calendar-month-label");
	const selectedDateLabelEl = root.querySelector<HTMLElement>(
		"#calendar-selected-date-label",
	);
	const statusEl = root.querySelector<HTMLElement>("#calendar-status-text");
	const listEl = root.querySelector<HTMLElement>("#calendar-schedule-list");
	const editorForm = root.querySelector<HTMLFormElement>(
		"#calendar-editor-form",
	);
	const editTimeEl = root.querySelector<HTMLInputElement>(
		"#calendar-edit-time",
	);
	const editTitleEl = root.querySelector<HTMLInputElement>(
		"#calendar-edit-title",
	);
	const editMemoEl = root.querySelector<HTMLInputElement>(
		"#calendar-edit-memo",
	);
	const editCancelBtn = root.querySelector<HTMLButtonElement>(
		"#calendar-edit-cancel",
	);
	const closeTopBtn = root.querySelector<HTMLButtonElement>(
		"#calendar-close-top",
	);
	const menuOpenBtn = root.querySelector<HTMLButtonElement>(
		"#calendar-menu-open-btn",
	);
	const contextMenuEl = root.querySelector<HTMLElement>(
		"#calendar-context-menu",
	);

	const now = new Date();
	let viewYear = now.getFullYear();
	let viewMonth = now.getMonth();
	const todayStr = formatYmd(now.getFullYear(), now.getMonth(), now.getDate());
	let selectedDate = todayStr;
	let editingId: string | null = null;
	let schedules: CalendarScheduleItem[] = [];
	const prefs = loadCalendarPrefs();

	const setStatus = (msg: string) => {
		if (statusEl) statusEl.textContent = msg;
	};

	const closeAllSubmenus = () => {
		root.querySelectorAll<HTMLElement>(".calendar-submenu").forEach((el) => {
			el.hidden = true;
		});
		if (contextMenuEl) {
			contextMenuEl.hidden = true;
		}
	};

	const applyPrefsToUi = () => {
		const availableSkins = new Set([
			"default",
			...(modalHost.app?.calendarSkins ?? []),
		]);
		if (!availableSkins.has(prefs.skin)) {
			prefs.skin = "default";
		}
		if (calWin) {
			calWin.dataset.skin = prefs.skin || "default";
			calWin.style.setProperty("--calendar-scale", String(prefs.scale));
		}
		const modalEl = modalHost.overlay?.querySelector<HTMLElement>(".modal");
		if (modalEl && prefs.alwaysCenter) {
			modalEl.style.transform = "";
		}
		if (modalHost.overlay) {
			modalHost.overlay.style.zIndex = prefs.alwaysOnTop ? "10000" : "";
		}

		const topOpt = root.querySelector<HTMLElement>("#cal-opt-always-top");
		if (topOpt) {
			topOpt.textContent = `${prefs.alwaysOnTop ? "✓ " : ""}常に手前`;
		}
		const centerOpt = root.querySelector<HTMLElement>("#cal-opt-always-center");
		if (centerOpt) {
			centerOpt.textContent = `${prefs.alwaysCenter ? "✓ " : ""}常に中央`;
		}
		root.querySelectorAll<HTMLElement>("[data-cal-scale]").forEach((btn) => {
			const s = Number(btn.dataset.calScale || "1");
			btn.textContent = `${s === prefs.scale ? "✓ " : ""}${Math.round(s * 100)}%`;
		});
		root.querySelectorAll<HTMLElement>("[data-cal-skin]").forEach((btn) => {
			const skinName = btn.dataset.calSkin || "default";
			btn.textContent = `${skinName === prefs.skin ? "✓ " : ""}${skinName}`;
		});
	};

	const populateDynamicMenus = () => {
		const skinMenu = root.querySelector<HTMLElement>("#cal-submenu-skin");
		const extraSkins = modalHost.app?.calendarSkins ?? [];
		if (skinMenu && extraSkins.length > 0) {
			for (const skin of extraSkins) {
				if (
					!skinMenu.querySelector(
						`[data-cal-skin="${CSS?.escape ? CSS.escape(skin) : skin}"]`,
					)
				) {
					const btn = document.createElement("button");
					btn.type = "button";
					btn.className = "calendar-submenu-item";
					btn.dataset.calSkin = skin;
					btn.textContent = skin;
					skinMenu.appendChild(btn);
				}
			}
		}

		const sensorMenu = root.querySelector<HTMLElement>("#cal-submenu-sensor");
		const sensors = modalHost.app?.calendarPlugins ?? [];
		if (sensorMenu) {
			sensorMenu.replaceChildren();
			if (sensors.length === 0) {
				const emptyEl = document.createElement("div");
				emptyEl.className = "calendar-submenu-empty";
				emptyEl.textContent = "empty";
				sensorMenu.appendChild(emptyEl);
			} else {
				for (const sensor of sensors) {
					const btn = document.createElement("button");
					btn.type = "button";
					btn.className = "calendar-submenu-item";
					btn.textContent = sensor;
					btn.addEventListener("click", () => {
						closeAllSubmenus();
						void modalHost.app?.ghostController?.sendShioriNotify?.(
							"OnSchedulesenseBegin",
							[sensor],
						);
						setStatus(`センサ実行: ${sensor}`);
					});
					sensorMenu.appendChild(btn);
				}
			}
		}
	};

	const renderScheduleList = () => {
		if (selectedDateLabelEl) {
			selectedDateLabelEl.textContent = `${selectedDate} の予定`;
		}
		if (!listEl) return;
		listEl.replaceChildren();

		const dayItems = schedules
			.filter((s) => normalizeDateKey(s.date) === selectedDate)
			.sort((a, b) => (a.time || "").localeCompare(b.time || ""));

		if (dayItems.length === 0) {
			const empty = document.createElement("div");
			empty.className = "calendar-schedule-empty";
			empty.textContent = "この日の予定はありません";
			listEl.appendChild(empty);
			return;
		}

		for (const item of dayItems) {
			const row = document.createElement("div");
			row.className = "calendar-schedule-item";

			const info = document.createElement("div");
			info.className = "calendar-schedule-info";
			const titleSpan = document.createElement("span");
			titleSpan.className = "calendar-schedule-title";
			titleSpan.textContent = `${item.time ? `${item.time} ` : ""}${item.title}`;
			info.appendChild(titleSpan);
			if (item.memo) {
				const memoSpan = document.createElement("span");
				memoSpan.className = "calendar-schedule-memo";
				memoSpan.textContent = item.memo;
				info.appendChild(memoSpan);
			}

			const actions = document.createElement("div");
			actions.className = "calendar-schedule-actions";
			const editBtn = document.createElement("button");
			editBtn.type = "button";
			editBtn.className = "calendar-mini-btn";
			editBtn.textContent = "編集";
			editBtn.addEventListener("click", () => {
				editingId = item.id;
				if (editTimeEl) editTimeEl.value = item.time || "12:00";
				if (editTitleEl) editTitleEl.value = item.title;
				if (editMemoEl) editMemoEl.value = item.memo || "";
				if (editorForm) editorForm.hidden = false;
				editTitleEl?.focus?.();
			});

			const delBtn = document.createElement("button");
			delBtn.type = "button";
			delBtn.className = "calendar-mini-btn calendar-mini-danger";
			delBtn.textContent = "削除";
			delBtn.addEventListener("click", async () => {
				await persistDeleteSchedule(item.id);
				schedules = schedules.filter((s) => s.id !== item.id);
				renderCalendarGrid();
				renderScheduleList();
				setStatus("予定を削除しました");
			});

			actions.appendChild(editBtn);
			actions.appendChild(delBtn);
			row.appendChild(info);
			row.appendChild(actions);
			listEl.appendChild(row);
		}
	};

	const renderCalendarGrid = () => {
		if (monthLabelEl) {
			monthLabelEl.textContent = `${viewYear}年 ${viewMonth + 1}月`;
		}
		if (!gridEl) return;
		gridEl.replaceChildren();

		const countByDay = new Map<string, number>();
		for (const item of schedules) {
			const key = normalizeDateKey(item.date);
			countByDay.set(key, (countByDay.get(key) ?? 0) + 1);
		}

		const firstDow = new Date(viewYear, viewMonth, 1).getDay();
		const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

		for (let i = 0; i < firstDow; i++) {
			const pad = document.createElement("div");
			pad.className = "calendar-day calendar-day-empty";
			gridEl.appendChild(pad);
		}

		for (let d = 1; d <= daysInMonth; d++) {
			const dateStr = formatYmd(viewYear, viewMonth, d);
			const dow = new Date(viewYear, viewMonth, d).getDay();
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "calendar-day";
			if (dow === 0) btn.classList.add("cal-sun");
			if (dow === 6) btn.classList.add("cal-sat");
			if (dateStr === todayStr) btn.classList.add("is-today");
			if (dateStr === selectedDate) btn.classList.add("is-selected");
			btn.dataset.date = dateStr;

			const numSpan = document.createElement("span");
			numSpan.className = "calendar-day-num";
			numSpan.textContent = String(d);
			btn.appendChild(numSpan);

			const count = countByDay.get(dateStr) ?? 0;
			if (count > 0) {
				const dot = document.createElement("span");
				dot.className = "calendar-day-badge";
				dot.textContent = String(count);
				btn.appendChild(dot);
			}

			btn.addEventListener("click", () => {
				selectedDate = dateStr;
				renderCalendarGrid();
				renderScheduleList();
			});

			btn.addEventListener("dblclick", () => {
				selectedDate = dateStr;
				editingId = null;
				if (editTitleEl) editTitleEl.value = "";
				if (editMemoEl) editMemoEl.value = "";
				if (editorForm) editorForm.hidden = false;
				renderCalendarGrid();
				renderScheduleList();
				editTitleEl?.focus?.();
			});

			gridEl.appendChild(btn);
		}
	};

	const notifyScheduleEvent = async (
		eventName: "OnScheduleRead" | "OnScheduleTodayNotify",
		targetDate: string,
	) => {
		const matched = schedules.filter(
			(s) => normalizeDateKey(s.date) === targetDate,
		);
		const refs =
			matched.length > 0
				? matched.map(
						(s) =>
							`${s.date}${s.time ? ` ${s.time}` : ""} ${s.title}${s.memo ? ` (${s.memo})` : ""}`,
					)
				: [targetDate, "0"];
		const gc = modalHost.app?.ghostController;
		if (gc?.sendShioriEvent) {
			await gc.sendShioriEvent(eventName, refs);
		} else if (gc?.sendShioriNotify) {
			await gc.sendShioriNotify(eventName, refs);
		}
		setStatus(`${eventName}: ${matched.length}件 (${targetDate})`);
	};

	const handleDmyagDelete = async (mode: DmyagMode) => {
		const currentGhost =
			modalHost.app?.ghostController?.currentGhost?.name || "";
		const { keep, removed } = filterSchedulesForDmyag(
			schedules,
			mode,
			selectedDate,
			viewYear,
			viewMonth,
			currentGhost,
		);
		for (const item of removed) {
			await persistDeleteSchedule(item.id);
		}
		schedules = keep;
		renderCalendarGrid();
		renderScheduleList();
		setStatus(`削除(${mode}): ${removed.length}件`);
	};

	const executeAction = async (action: string) => {
		closeAllSubmenus();
		if (action === "edit-schedule") {
			editingId = null;
			if (editTitleEl) editTitleEl.value = "";
			if (editMemoEl) editMemoEl.value = "";
			if (editorForm) {
				editorForm.hidden = !editorForm.hidden;
				if (!editorForm.hidden) editTitleEl?.focus?.();
			}
		} else if (action === "read-schedule") {
			await notifyScheduleEvent("OnScheduleRead", selectedDate);
		} else if (action === "today-schedule") {
			await notifyScheduleEvent("OnScheduleTodayNotify", todayStr);
		} else if (action === "prev-month") {
			viewMonth -= 1;
			if (viewMonth < 0) {
				viewMonth = 11;
				viewYear -= 1;
			}
			renderCalendarGrid();
		} else if (action === "next-month") {
			viewMonth += 1;
			if (viewMonth > 11) {
				viewMonth = 0;
				viewYear += 1;
			}
			renderCalendarGrid();
		} else if (action === "this-month") {
			const current = new Date();
			viewYear = current.getFullYear();
			viewMonth = current.getMonth();
			selectedDate = todayStr;
			renderCalendarGrid();
			renderScheduleList();
		} else if (action === "toggle-always-top") {
			prefs.alwaysOnTop = !prefs.alwaysOnTop;
			saveCalendarPrefs(prefs);
			applyPrefsToUi();
		} else if (action === "toggle-always-center") {
			prefs.alwaysCenter = !prefs.alwaysCenter;
			saveCalendarPrefs(prefs);
			applyPrefsToUi();
		} else if (action === "close") {
			modalHost.hide();
		}
	};

	root.addEventListener(
		"click",
		(e: MouseEvent) => {
			const target = e.target as HTMLElement | null;
			if (!target) return;

			const submenuTrigger = target.closest<HTMLElement>("[data-cal-submenu]");
			if (submenuTrigger) {
				e.stopPropagation();
				const id = `cal-submenu-${submenuTrigger.dataset.calSubmenu}`;
				const menu = root.querySelector<HTMLElement>(`#${id}`);
				const wasHidden = menu?.hidden ?? true;
				closeAllSubmenus();
				if (menu) menu.hidden = !wasHidden;
				return;
			}

			const dmyagBtn = target.closest<HTMLElement>("[data-cal-dmyag]");
			if (dmyagBtn) {
				closeAllSubmenus();
				const mode = dmyagBtn.dataset.calDmyag as DmyagMode | undefined;
				if (mode) void handleDmyagDelete(mode);
				return;
			}

			const scaleBtn = target.closest<HTMLElement>("[data-cal-scale]");
			if (scaleBtn) {
				closeAllSubmenus();
				const nextScale = Number(scaleBtn.dataset.calScale || "1");
				if (Number.isFinite(nextScale) && nextScale > 0) {
					prefs.scale = nextScale;
					saveCalendarPrefs(prefs);
					applyPrefsToUi();
				}
				return;
			}

			const skinBtn = target.closest<HTMLElement>("[data-cal-skin]");
			if (skinBtn) {
				closeAllSubmenus();
				prefs.skin = skinBtn.dataset.calSkin || "default";
				saveCalendarPrefs(prefs);
				applyPrefsToUi();
				return;
			}

			const actionBtn = target.closest<HTMLElement>("[data-cal-action]");
			if (actionBtn?.dataset.calAction) {
				void executeAction(actionBtn.dataset.calAction);
				return;
			}

			if (
				!target.closest(".calendar-menu-dropdown") &&
				!target.closest("#calendar-context-menu") &&
				!target.closest("#calendar-menu-open-btn")
			) {
				closeAllSubmenus();
			}
		},
		{ signal },
	);

	closeTopBtn?.addEventListener(
		"click",
		() => {
			modalHost.hide();
		},
		{ signal },
	);

	editCancelBtn?.addEventListener(
		"click",
		() => {
			editingId = null;
			if (editorForm) editorForm.hidden = true;
		},
		{ signal },
	);

	editorForm?.addEventListener(
		"submit",
		async (e: SubmitEvent) => {
			e.preventDefault();
			const title = editTitleEl?.value?.trim() || "";
			if (!title) return;
			const item: CalendarScheduleItem = {
				id: editingId || `sch_${Date.now()}`,
				date: selectedDate,
				time: editTimeEl?.value || "12:00",
				title,
				memo: editMemoEl?.value?.trim() || "",
				notified: false,
				ghost: modalHost.app?.ghostController?.currentGhost?.name ?? null,
			};
			await persistAddSchedule(item);
			schedules = schedules.filter((s) => s.id !== item.id);
			schedules.push(item);
			editingId = null;
			editorForm.hidden = true;
			renderCalendarGrid();
			renderScheduleList();
			setStatus("予定を保存しました");
		},
		{ signal },
	);

	// 右クリック／メニューボタン共通のカレンダー専用ポップアップメニュー
	const openCalendarMenuAt = (clientX: number, clientY: number) => {
		if (!contextMenuEl) return;
		contextMenuEl.replaceChildren();
		contextMenuEl.className = "calendar-context-menu";

		const container = document.createElement("div");
		container.className = "calendar-context-list";
		container.setAttribute("role", "menu");

		const addMenuBtn = (
			parent: HTMLElement,
			label: string,
			onClick: () => void,
		) => {
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "calendar-context-item";
			btn.setAttribute("role", "menuitem");
			btn.textContent = label;
			btn.addEventListener("click", onClick);
			parent.appendChild(btn);
		};

		const addSep = () => {
			const hr = document.createElement("hr");
			hr.className = "calendar-submenu-sep";
			container.appendChild(hr);
		};

		const addNestedMenu = (
			label: string,
			buildChildren: (sub: HTMLElement) => void,
		) => {
			const wrap = document.createElement("div");
			wrap.className = "calendar-menu-item-wrap";
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "calendar-context-item has-submenu";
			btn.setAttribute("role", "menuitem");
			btn.setAttribute("aria-haspopup", "true");
			btn.textContent = label;

			const sub = document.createElement("div");
			sub.className = "calendar-nested-submenu";
			sub.setAttribute("role", "menu");
			sub.hidden = true;
			buildChildren(sub);

			const showSub = () => {
				container
					.querySelectorAll<HTMLElement>(".calendar-nested-submenu")
					.forEach((el) => {
						if (el !== sub) el.hidden = true;
					});
				sub.hidden = false;
			};

			wrap.addEventListener("mouseenter", showSub);
			btn.addEventListener("click", (ev) => {
				ev.stopPropagation();
				if (sub.hidden) {
					showSub();
				} else {
					sub.hidden = true;
				}
			});

			wrap.appendChild(btn);
			wrap.appendChild(sub);
			container.appendChild(wrap);
		};

		addMenuBtn(container, "スケジュール編集(E)", () => {
			void executeAction("edit-schedule");
		});
		addMenuBtn(container, "予定を読む(B)", () => {
			void executeAction("read-schedule");
		});
		addMenuBtn(container, "今日の予定(I)", () => {
			void executeAction("today-schedule");
		});
		addNestedMenu("すべて削除(D)", (sub) => {
			const dmyagItems: Array<{ label: string; mode: DmyagMode }> = [
				{ label: "D: この日の予定を削除", mode: "D" },
				{ label: "M: この月の予定を削除", mode: "M" },
				{ label: "Y: この年の予定を削除", mode: "Y" },
				{ label: "A: すべての予定を削除", mode: "A" },
				{ label: "G: このゴーストの予定を削除", mode: "G" },
			];
			for (const entry of dmyagItems) {
				addMenuBtn(sub, entry.label, () => {
					closeAllSubmenus();
					void handleDmyagDelete(entry.mode);
				});
			}
		});

		addSep();
		addMenuBtn(container, "前月(P)", () => {
			void executeAction("prev-month");
		});
		addMenuBtn(container, "次月(N)", () => {
			void executeAction("next-month");
		});
		addMenuBtn(container, "今月(H)", () => {
			void executeAction("this-month");
		});

		addSep();
		addNestedMenu("表示(V)", (sub) => {
			addMenuBtn(sub, `${prefs.alwaysOnTop ? "✓ " : ""}常に手前`, () => {
				void executeAction("toggle-always-top");
			});
			addMenuBtn(sub, `${prefs.alwaysCenter ? "✓ " : ""}常に中央`, () => {
				void executeAction("toggle-always-center");
			});
		});
		addNestedMenu("表示倍率(S)", (sub) => {
			for (const s of [0.75, 1, 1.25, 1.5, 2]) {
				addMenuBtn(
					sub,
					`${prefs.scale === s ? "✓ " : ""}${Math.round(s * 100)}%`,
					() => {
						closeAllSubmenus();
						prefs.scale = s;
						saveCalendarPrefs(prefs);
						applyPrefsToUi();
					},
				);
			}
		});
		addNestedMenu("スキン(K)", (sub) => {
			const skinList = Array.from(
				new Set(["default", ...(modalHost.app?.calendarSkins ?? [])]),
			);
			for (const skin of skinList) {
				addMenuBtn(sub, `${prefs.skin === skin ? "✓ " : ""}${skin}`, () => {
					closeAllSubmenus();
					prefs.skin = skin;
					saveCalendarPrefs(prefs);
					applyPrefsToUi();
				});
			}
		});
		addNestedMenu("スケジュールセンサ(P)", (sub) => {
			const sensors = modalHost.app?.calendarPlugins ?? [];
			if (sensors.length === 0) {
				const emptyBtn = document.createElement("button");
				emptyBtn.type = "button";
				emptyBtn.className = "calendar-context-item is-disabled";
				emptyBtn.disabled = true;
				emptyBtn.textContent = "empty";
				sub.appendChild(emptyBtn);
			} else {
				for (const sensor of sensors) {
					addMenuBtn(sub, sensor, () => {
						closeAllSubmenus();
						void modalHost.app?.ghostController?.sendShioriNotify?.(
							"OnSchedulesenseBegin",
							[sensor],
						);
						setStatus(`センサ実行: ${sensor}`);
					});
				}
			}
		});

		addSep();
		addMenuBtn(container, "閉じる(X)", () => {
			void executeAction("close");
		});

		contextMenuEl.appendChild(container);
		const winRect = calWin?.getBoundingClientRect();
		const relX = winRect ? clientX - winRect.left : clientX;
		const relY = winRect ? clientY - winRect.top : clientY;
		const maxW = winRect ? Math.max(8, winRect.width - 210) : 300;
		const maxH = winRect ? Math.max(8, winRect.height - 260) : 240;
		const clampedLeft = Math.max(8, Math.min(relX, maxW));
		const clampedTop = Math.max(8, Math.min(relY, maxH));
		contextMenuEl.style.left = `${clampedLeft}px`;
		contextMenuEl.style.top = `${clampedTop}px`;
		contextMenuEl.hidden = false;
	};

	const syncCalendarMenuPayload = () => ({
		alwaysOnTop: prefs.alwaysOnTop,
		alwaysCenter: prefs.alwaysCenter,
		scale: prefs.scale,
		skin: prefs.skin,
		skins: modalHost.app?.calendarSkins ?? [],
		sensors: modalHost.app?.calendarPlugins ?? [],
	});

	const openCalendarMenu = (
		clientX: number,
		clientY: number,
		screenX?: number,
		screenY?: number,
	) => {
		if (isTauriAvailable()) {
			void emit("sync-calendar-menu", syncCalendarMenuPayload()).catch(
				() => {},
			);
			void invoke("show_menu_window", {
				params: {
					x: screenX ?? clientX,
					y: screenY ?? clientY,
					scope: -1,
				},
			}).catch(() => {
				openCalendarMenuAt(clientX, clientY);
			});
			return;
		}
		openCalendarMenuAt(clientX, clientY);
	};

	if (isTauriAvailable()) {
		let unlistenMenuAction: (() => void) | null = null;
		void listen("menu-action", (rawEvent: unknown) => {
			if (signal.aborted) return;
			const ev = rawEvent as {
				payload?: { action?: string; payload?: Record<string, unknown> };
			};
			const action = ev?.payload?.action;
			const payload = ev?.payload?.payload;
			if (!action?.startsWith("calendar-")) return;
			if (action === "calendar-edit-schedule") {
				void executeAction("edit-schedule");
			} else if (action === "calendar-read-schedule") {
				void executeAction("read-schedule");
			} else if (action === "calendar-today-schedule") {
				void executeAction("today-schedule");
			} else if (action === "calendar-prev-month") {
				void executeAction("prev-month");
			} else if (action === "calendar-next-month") {
				void executeAction("next-month");
			} else if (action === "calendar-this-month") {
				void executeAction("this-month");
			} else if (action === "calendar-toggle-always-top") {
				void executeAction("toggle-always-top");
			} else if (action === "calendar-toggle-always-center") {
				void executeAction("toggle-always-center");
			} else if (action === "calendar-close") {
				void executeAction("close");
			} else if (action === "calendar-dmyag") {
				const mode = payload?.mode as DmyagMode | undefined;
				if (mode) void handleDmyagDelete(mode);
			} else if (action === "calendar-scale") {
				const nextScale = Number(payload?.scale);
				if (Number.isFinite(nextScale) && nextScale > 0) {
					prefs.scale = nextScale;
					saveCalendarPrefs(prefs);
					applyPrefsToUi();
				}
			} else if (action === "calendar-skin") {
				const nextSkin = payload?.skin;
				if (typeof nextSkin === "string" && nextSkin) {
					prefs.skin = nextSkin;
					saveCalendarPrefs(prefs);
					applyPrefsToUi();
				}
			} else if (action === "calendar-sensor") {
				const sensor = payload?.sensor;
				if (typeof sensor === "string" && sensor) {
					void modalHost.app?.ghostController?.sendShioriNotify?.(
						"OnSchedulesenseBegin",
						[sensor],
					);
					setStatus(`センサ実行: ${sensor}`);
				}
			}
		}).then((fn) => {
			if (signal.aborted) {
				fn();
			} else {
				unlistenMenuAction = fn;
			}
		});
		signal.addEventListener("abort", () => {
			unlistenMenuAction?.();
			unlistenMenuAction = null;
		});
	}

	menuOpenBtn?.addEventListener(
		"click",
		(e: MouseEvent) => {
			e.stopPropagation();
			if (!isTauriAvailable() && contextMenuEl && !contextMenuEl.hidden) {
				contextMenuEl.hidden = true;
				return;
			}
			const rect = menuOpenBtn.getBoundingClientRect();
			const sX = (globalThis as unknown as { screenX?: number }).screenX ?? 0;
			const sY = (globalThis as unknown as { screenY?: number }).screenY ?? 0;
			openCalendarMenu(
				rect.left,
				rect.bottom + 4,
				sX + rect.left,
				sY + rect.bottom + 4,
			);
		},
		{ signal },
	);

	calWin?.addEventListener(
		"contextmenu",
		(e: MouseEvent) => {
			if ((e.target as HTMLElement)?.closest("input, textarea")) return;
			e.preventDefault();
			e.stopPropagation();
			openCalendarMenu(e.clientX, e.clientY, e.screenX, e.screenY);
		},
		{ signal },
	);

	populateDynamicMenus();
	applyPrefsToUi();
	renderCalendarGrid();
	renderScheduleList();
	void fetchSchedules().then((items) => {
		schedules = items;
		renderCalendarGrid();
		renderScheduleList();
	});
}
