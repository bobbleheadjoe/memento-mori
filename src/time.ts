/**
 * How much of a year, and of a life, has gone by. Pure functions over plain calendar days, with no Obsidian
 * and no time zones in them: a day is a day, wherever you are.
 */

export interface Day {
	y: number;
	/** 1 to 12 */
	m: number;
	d: number;
}

export const WEEKS_PER_YEAR = 52;

export function isLeap(y: number): boolean {
	return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInYear(y: number): number {
	return isLeap(y) ? 366 : 365;
}

export function daysInMonth(y: number, m: number): number {
	return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

/** Days since 1970-01-01. A February 29 in a year without one counts as March 1. */
export function dayNumber(day: Day): number {
	return Math.round(Date.UTC(day.y, day.m - 1, day.d) / 86_400_000);
}

export function fromDayNumber(n: number): Day {
	const d = new Date(n * 86_400_000);
	return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}

/** "1987-03-14" (or anything that starts that way) as a day, or null when it isn't a real date. */
export function parseDay(value: unknown): Day | null {
	if (typeof value !== "string") return null;
	const m = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})/.exec(value);
	if (!m) return null;
	const day = { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
	if (day.m < 1 || day.m > 12 || day.d < 1 || day.d > daysInMonth(day.y, day.m)) return null;
	return day;
}

export function dayKey(day: Day): string {
	const two = (n: number) => (n < 10 ? "0" : "") + n;
	return `${day.y}-${two(day.m)}-${two(day.d)}`;
}

/** Today on this computer's calendar. */
export function todayOf(now: Date = new Date()): Day {
	return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

function clamp01(n: number): number {
	return Math.max(0, Math.min(1, n));
}

// ---------- the year ----------

export interface YearProgress {
	year: number;
	/** 1 on January 1 */
	dayOfYear: number;
	daysInYear: number;
	daysLeft: number;
	/** 0 to 1, counting today as spent: December 31 is 1 */
	fraction: number;
}

export function yearProgress(day: Day): YearProgress {
	const total = daysInYear(day.y);
	const dayOfYear = dayNumber(day) - dayNumber({ y: day.y, m: 1, d: 1 }) + 1;
	return { year: day.y, dayOfYear, daysInYear: total, daysLeft: total - dayOfYear, fraction: clamp01(dayOfYear / total) };
}

// ---------- a life ----------

export interface LifeProgress {
	/** Whole years lived */
	age: number;
	/** Days since the last birthday */
	daysIntoYear: number;
	livedDays: number;
	totalDays: number;
	weeksLived: number;
	weeksLeft: number;
	/** 0 to 1 */
	fraction: number;
	/** The box for this week in a grid of 52 weeks per year of life, counting from 0 */
	cell: number;
	cells: number;
	/** The years the life is measured against */
	years: number;
	/** Past the expected years */
	beyond: boolean;
	/** The day is before the birthday */
	unborn: boolean;
}

function birthdayIn(birthday: Day, year: number): number {
	return dayNumber({ y: year, m: birthday.m, d: birthday.d });
}

export function lifeProgress(day: Day, birthday: Day, years: number): LifeProgress {
	const span = Math.max(1, Math.round(years));
	const born = dayNumber(birthday);
	const now = dayNumber(day);
	const totalDays = birthdayIn(birthday, birthday.y + span) - born;
	const cells = span * WEEKS_PER_YEAR;
	if (now < born) {
		return { age: 0, daysIntoYear: 0, livedDays: 0, totalDays, weeksLived: 0, weeksLeft: Math.floor(totalDays / 7), fraction: 0, cell: -1, cells, years: span, beyond: false, unborn: true };
	}
	let age = day.y - birthday.y;
	if (now < birthdayIn(birthday, birthday.y + age)) age--;
	const daysIntoYear = now - birthdayIn(birthday, birthday.y + age);
	const livedDays = now - born;
	// 52 boxes a year: the year's last day or two share the 52nd box
	const week = Math.min(WEEKS_PER_YEAR - 1, Math.floor(daysIntoYear / 7));
	const cell = age * WEEKS_PER_YEAR + week;
	return {
		age,
		daysIntoYear,
		livedDays,
		totalDays,
		weeksLived: Math.floor(livedDays / 7),
		weeksLeft: Math.max(0, Math.floor((totalDays - livedDays) / 7)),
		fraction: clamp01(livedDays / totalDays),
		cell,
		cells,
		years: span,
		beyond: livedDays >= totalDays,
		unborn: false,
	};
}

/** The day a box in the weeks grid starts on. */
export function cellStart(birthday: Day, cell: number): Day {
	const year = Math.floor(cell / WEEKS_PER_YEAR);
	const week = cell % WEEKS_PER_YEAR;
	return fromDayNumber(birthdayIn(birthday, birthday.y + year) + week * 7);
}

/** "52%", "52.4%" or "52.38%". It never rounds up to 100% before the end, and the end is a plain "100%". */
export function percent(fraction: number, decimals: number): string {
	const places = Math.max(0, Math.min(2, Math.round(decimals)));
	const scale = 10 ** places;
	if (fraction >= 1) return "100%";
	const value = Math.min(Math.floor(fraction * 100 * scale) / scale, 100 - 1 / scale);
	return `${value.toFixed(places)}%`;
}

export function withCommas(n: number): string {
	return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
