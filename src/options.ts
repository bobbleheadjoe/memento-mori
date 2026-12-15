/**
 * What a ```memento-mori block in a note asks for. Pure, so it can be tested with plain Node.
 *
 *   show: life | year | both      what to show
 *   style: bar | grid | timeline  a simple bar, the boxes (weeks of a life, days of a year), or the year as months
 *   date: 2026-12-31              a fixed day, instead of the note's own day or today
 *   label: no                     leave the name off a bar
 *
 * Every line is optional, and loose wording is fine: "life, bar" works too.
 */

export type Show = "life" | "year" | "both";
export type Style = "bar" | "grid" | "timeline";

export interface BlockOptions {
	show?: Show;
	style?: Style;
	date?: string;
	label?: boolean;
}

const SHOW: Record<string, Show> = { life: "life", lifetime: "life", year: "year", both: "both", all: "both" };
const STYLE: Record<string, Style> = { bar: "bar", bars: "bar", progress: "bar", grid: "grid", weeks: "grid", days: "grid", boxes: "grid", timeline: "timeline", months: "timeline" };
const NO = /^(no|false|off|hide|hidden|none)$/i;

export function parseOptions(source: string): BlockOptions {
	const out: BlockOptions = {};
	for (const raw of source.split(/\r?\n/)) {
		const line = raw.trim();
		if (!line || line.startsWith("#") || line.startsWith("//")) continue;
		const pair = /^([a-z]+)\s*[:=]\s*(.*)$/i.exec(line);
		const key = pair?.[1].toLowerCase();
		const value = (pair ? pair[2] : line).trim();
		if (key === "date") {
			const d = /\d{4}-\d{1,2}-\d{1,2}/.exec(value);
			if (d) out.date = d[0];
			continue;
		}
		if (key === "label" || key === "labels") {
			out.label = !NO.test(value);
			continue;
		}
		for (const word of value.toLowerCase().split(/[^a-z]+/).filter(Boolean)) {
			if (key !== "style" && word in SHOW) out.show = SHOW[word];
			if (key !== "show" && word in STYLE) out.style = STYLE[word];
		}
	}
	return out;
}

/** The block as text, for the "add to this note" command. */
export function blockText(o: BlockOptions): string {
	const lines = ["```memento-mori"];
	if (o.show) lines.push(`show: ${o.show}`);
	if (o.style) lines.push(`style: ${o.style}`);
	if (o.date) lines.push(`date: ${o.date}`);
	if (o.label === false) lines.push("label: no");
	lines.push("```");
	return lines.join("\n");
}
