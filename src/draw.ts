import { Day, LifeProgress, WEEKS_PER_YEAR, YearProgress, cellStart, dayNumber, daysInMonth, fromDayNumber } from "./time";

/** Practical PKM purple to blue. Time that has passed is drawn along this, oldest to newest. */
const FROM = [195, 34, 255];
const TO = [36, 105, 255];

function shade(t: number): string {
	const k = Math.max(0, Math.min(1, t));
	const c = FROM.map((a, i) => Math.round(a + (TO[i] - a) * k));
	return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

const CELL = 10;
const GAP = 2;
const STEP = CELL + GAP;
/** Width of the weeks grid in the drawing's own units: 52 boxes and the gaps between them. */
export const GRID_W = WEEKS_PER_YEAR * STEP - GAP;

/** Height of the weeks grid for a life of that many years, in the same units. */
export function gridHeight(years: number): number {
	return years * STEP - GAP;
}

/** Room the labels take beside and above the weeks, in pixels; the stylesheet uses the same numbers. */
export const AGE_LABEL = 28;
export const WEEK_LABEL = 18;

/** In a note the grid stops growing here, so its boxes stay around 6 to 8 pixels. */
const NOTE_GRID_W = 468;

/** The space between months on the timeline; the stylesheet uses the same number. */
const TRACK_GAP = 2;

const DAY_CELL = 20;
const DAY_GAP = 4;
const DAY_STEP = DAY_CELL + DAY_GAP;
export const YEAR_W = 31 * DAY_STEP - DAY_GAP;
export const YEAR_H = 12 * DAY_STEP - DAY_GAP;

const monthName = (m: number, style: "short" | "long" | "narrow") => new Intl.DateTimeFormat(undefined, { month: style, timeZone: "UTC" }).format(new Date(Date.UTC(2024, m - 1, 1)));

function dateText(day: Day, withWeekday = false): string {
	return new Intl.DateTimeFormat(undefined, { ...(withWeekday ? { weekday: "long" } : {}), month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
		new Date(Date.UTC(day.y, day.m - 1, day.d)),
	);
}

// ---------- the bar ----------

export interface BarOptions {
	/** Shown in front of the bar, such as "2027" or "Life". Left out when empty. */
	name?: string;
	fraction: number;
	/** The percentage, already formatted */
	text: string;
	/** A fuller description for the tooltip and for screen readers */
	title: string;
}

/** A plain progress bar with its percentage, like the one the old daily-note snippet drew. */
export function drawBar(parent: HTMLElement, o: BarOptions): HTMLElement {
	const row = parent.createDiv({ cls: "mm-bar-row" });
	row.setAttr("title", o.title);
	if (o.name) row.createSpan({ cls: "mm-bar-name", text: o.name });
	const bar = row.createDiv({ cls: "mm-bar" });
	bar.setAttr("role", "progressbar");
	bar.setAttr("aria-valuemin", "0");
	bar.setAttr("aria-valuemax", "100");
	bar.setAttr("aria-valuenow", String(Math.floor(o.fraction * 100)));
	bar.setAttr("aria-label", o.title);
	const fill = bar.createDiv({ cls: "mm-bar-fill" });
	fill.style.width = `${Math.max(0, Math.min(100, o.fraction * 100))}%`;
	row.createSpan({ cls: "mm-bar-pct", text: o.text });
	return row;
}

// ---------- a life in weeks ----------

export interface Graphic {
	el: HTMLElement;
	/** Rows of boxes: years of life, or months of the year */
	rows: number;
}

export interface LifeOptions {
	/** Where to write which week the pointer is on. Without it, a line is added under the grid. */
	caption?: HTMLElement;
	/** The tallest the grid may get, in pixels, when nothing else limits it (a note). */
	maxHeight?: number;
}

/**
 * One box for every week of a life, as on the "Your Life in Weeks" poster: 52 across, one row for each year,
 * in a single grid with even spacing. Weeks already lived are filled in, this week stands out, and the rest
 * are still empty.
 */
export function drawLifeWeeks(parent: HTMLElement, life: LifeProgress, birthday: Day, options: LifeOptions = {}): Graphic {
	const wrap = parent.createDiv({ cls: "mm-life" });
	const poster = wrap.createDiv({ cls: "mm-poster" });
	const height = gridHeight(life.years);
	if (options.maxHeight) {
		const width = Math.min(NOTE_GRID_W, (options.maxHeight / height) * GRID_W);
		poster.style.maxWidth = `${Math.floor(width) + AGE_LABEL}px`;
	}

	// Week numbers across the top and ages down the side. They are ordinary text, so they never scale with the boxes.
	const weeks = poster.createDiv({ cls: "mm-week-marks" });
	weeks.setAttr("aria-hidden", "true");
	for (const w of [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50]) {
		const mark = weeks.createSpan({ text: String(w) });
		mark.style.left = `${(((w - 1) * STEP + CELL / 2) / GRID_W) * 100}%`;
	}
	const ages = poster.createDiv({ cls: "mm-age-marks" });
	ages.setAttr("aria-hidden", "true");
	for (let a = 0; a < life.years; a += 5) {
		const mark = ages.createSpan({ text: String(a) });
		mark.style.top = `${((a * STEP + CELL / 2) / height) * 100}%`;
	}

	// The description is a hidden line of text, not an aria-label: Obsidian's tooltips only work on HTML elements and fail on an SVG.
	poster.createSpan({ cls: "mm-sr", text: `A life of ${life.years} years, one box per week` });
	const svg = poster.createSvg("svg", { cls: "mm-weeks", attr: { viewBox: `0 0 ${GRID_W} ${height}`, "aria-hidden": "true" } });
	const livedYears = Math.max(1, Math.min(life.years, life.age + 1));
	for (let year = 0; year < life.years; year++) {
		const fill = shade(year / Math.max(1, livedYears - 1));
		for (let w = 0; w < WEEKS_PER_YEAR; w++) {
			const cell = year * WEEKS_PER_YEAR + w;
			const state = cell < life.cell ? "is-lived" : cell === life.cell ? "is-now" : "is-ahead";
			const rect = svg.createSvg("rect", { cls: ["mm-box", state], attr: { x: w * STEP, y: year * STEP, width: CELL, height: CELL, rx: 2 } });
			if (state === "is-lived") rect.setAttr("fill", fill);
		}
	}

	const idle = life.unborn
		? "Each box is one week. None of them have started yet."
		: life.beyond
			? `Every box is filled. Each week past ${life.years} is a bonus.`
			: "Each box is one week: 52 to a row, one row for each year.";
	const caption = options.caption ?? wrap.createDiv({ cls: "mm-caption" });
	caption.setText(idle);
	svg.addEventListener("pointermove", (e: PointerEvent) => {
		const box = svg.getBoundingClientRect();
		if (!box.width) return;
		const w = Math.min(WEEKS_PER_YEAR - 1, Math.max(0, Math.floor((((e.clientX - box.left) / box.width) * GRID_W) / STEP)));
		const year = Math.min(life.years - 1, Math.max(0, Math.floor((((e.clientY - box.top) / box.height) * height) / STEP)));
		const cell = year * WEEKS_PER_YEAR + w;
		const when = cell === life.cell ? "this week" : cell < life.cell ? "lived" : "still ahead";
		caption.setText(`Age ${year}, week ${w + 1} · the week of ${dateText(cellStart(birthday, cell))} · ${when}`);
	});
	svg.addEventListener("pointerleave", () => caption.setText(idle));
	return { el: wrap, rows: life.years };
}

// ---------- a year in days ----------

/** One box for every day of the year, a row for each month. */
export function drawYearDays(parent: HTMLElement, year: YearProgress): Graphic {
	const wrap = parent.createDiv({ cls: "mm-year" });
	const body = wrap.createDiv({ cls: "mm-months" });
	const labels = body.createDiv({ cls: "mm-month-names" });
	for (let m = 1; m <= 12; m++) labels.createSpan({ text: monthName(m, "short") });
	body.createSpan({ cls: "mm-sr", text: `${year.year}, one box per day` });
	const svg = body.createSvg("svg", { cls: "mm-days", attr: { viewBox: `0 0 ${YEAR_W} ${YEAR_H}`, "aria-hidden": "true" } });
	const idle = "Each box is one day, a row for each month.";
	const caption = wrap.createDiv({ cls: "mm-caption", text: idle });
	const jan1 = dayNumber({ y: year.year, m: 1, d: 1 });
	let n = 0;
	for (let m = 1; m <= 12; m++) {
		for (let d = 1; d <= daysInMonth(year.year, m); d++) {
			n++;
			const state = n < year.dayOfYear ? "is-lived" : n === year.dayOfYear ? "is-now" : "is-ahead";
			const rect = svg.createSvg("rect", { cls: ["mm-box", state], attr: { x: (d - 1) * DAY_STEP, y: (m - 1) * DAY_STEP, width: DAY_CELL, height: DAY_CELL, rx: 4 } });
			rect.dataset.month = String(m);
			if (state === "is-lived") rect.setAttr("fill", shade((n - 1) / Math.max(1, year.dayOfYear - 2)));
		}
	}
	// Each month name sits beside its own row. Where the boxes are smaller than the names (a phone, a narrow pane),
	// the rows move apart to make room, so a name never drifts onto its neighbor's row.
	let pitch = DAY_STEP;
	const layout = () => {
		const width = svg.clientWidth;
		const name = labels.firstElementChild as HTMLElement | null;
		if (!width || !name) return;
		const scale = width / YEAR_W;
		const want = Math.max(DAY_STEP, (name.offsetHeight + 2) / scale);
		if (Math.abs(want - pitch) > 0.01) {
			pitch = want;
			svg.setAttr("viewBox", `0 0 ${YEAR_W} ${11 * pitch + DAY_CELL}`);
			svg.querySelectorAll<SVGRectElement>("rect").forEach((r) => r.setAttr("y", (Number(r.dataset.month) - 1) * pitch));
		}
		labels.style.top = `${(-(pitch - DAY_CELL) / 2) * scale}px`;
		labels.style.height = `${12 * pitch * scale}px`;
	};
	new ResizeObserver(layout).observe(svg);
	svg.addEventListener("pointermove", (e: PointerEvent) => {
		const box = svg.getBoundingClientRect();
		if (!box.width) return;
		const m = Math.min(12, Math.max(1, Math.floor((((e.clientY - box.top) / box.height) * (11 * pitch + DAY_CELL)) / pitch) + 1));
		const d = Math.min(daysInMonth(year.year, m), Math.max(1, Math.floor((((e.clientX - box.left) / box.width) * YEAR_W) / DAY_STEP) + 1));
		const number = dayNumber({ y: year.year, m, d });
		const of = number - jan1 + 1;
		const when = of === year.dayOfYear ? "today" : of < year.dayOfYear ? "gone" : "still ahead";
		caption.setText(`${dateText(fromDayNumber(number), true)} · day ${of} of ${year.daysInYear} · ${when}`);
	});
	svg.addEventListener("pointerleave", () => caption.setText(idle));
	return { el: wrap, rows: 12 };
}

// ---------- a year as months on a line ----------

/** The twelve months side by side, filled up to today, with a marker where today is. */
export function drawTimeline(parent: HTMLElement, year: YearProgress, title: string): HTMLElement {
	const wrap = parent.createDiv({ cls: "mm-timeline" });
	wrap.setAttr("title", title);
	wrap.setAttr("role", "img");
	wrap.setAttr("aria-label", title);
	const track = wrap.createDiv({ cls: "mm-track" });
	const names = wrap.createDiv({ cls: "mm-track-names" });
	let before = 0;
	let monthsBefore = 0;
	for (let m = 1; m <= 12; m++) {
		const days = daysInMonth(year.year, m);
		const gone = Math.max(0, Math.min(days, year.dayOfYear - before));
		const current = year.dayOfYear > before && year.dayOfYear <= before + days;
		if (current) monthsBefore = m - 1;
		const seg = track.createDiv({ cls: "mm-month" });
		seg.style.flexGrow = String(days);
		const fill = seg.createDiv({ cls: "mm-month-fill" });
		fill.style.width = `${(gone / days) * 100}%`;
		fill.style.background = `linear-gradient(90deg, ${shade(before / year.daysInYear)}, ${shade((before + days) / year.daysInYear)})`;
		// stretch the color over the whole month, so a half-gone month shows the first half of its colors
		fill.style.backgroundSize = `${gone ? (days / gone) * 100 : 100}% 100%`;
		const name = names.createDiv({ cls: "mm-track-name" + (current ? " is-now" : "") });
		name.style.flexGrow = String(days);
		name.createSpan({ cls: "mm-name-long", text: monthName(m, "short") });
		name.createSpan({ cls: "mm-name-short", text: monthName(m, "narrow") });
		before += days;
	}
	// The months have small gaps between them, so today's marker counts the gaps it has passed.
	const marker = track.createDiv({ cls: "mm-marker" });
	marker.style.left = `calc((100% - ${11 * TRACK_GAP}px) * ${year.fraction} + ${monthsBefore * TRACK_GAP}px)`;
	return wrap;
}
