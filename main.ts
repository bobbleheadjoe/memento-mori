import { App, Editor, MarkdownPostProcessorContext, MarkdownRenderChild, Plugin, PluginSettingTab } from "obsidian";
import type { Setting, SettingDefinitionItem } from "obsidian";
import { moment } from "./src/moment";
import { drawBar, drawLifeWeeks, drawTimeline, drawYearDays } from "./src/draw";
import { BlockOptions, Style, blockText, parseOptions } from "./src/options";
import { Day, dayKey, lifeProgress, parseDay, percent, todayOf, yearProgress } from "./src/time";
import { MementoMoriView, VIEW_TYPE } from "./src/view";

type StatusBar = "off" | "year" | "life" | "both";

interface Settings {
	/** YYYY-MM-DD, or empty until the user adds it */
	birthday: string;
	/** The years a life is measured against */
	years: number;
	statusBar: StatusBar;
	/** What a block in a note draws when it doesn't say */
	blockStyle: "bar" | "grid";
	/** Decimal places in percentages */
	decimals: number;
}

const DEFAULTS: Settings = { birthday: "", years: 80, statusBar: "year", blockStyle: "bar", decimals: 1 };

/** The parts of Obsidian this plugin reads that aren't in its public types. All optional, so a change there can't break it. */
interface DailySettings {
	enabled?: boolean;
	format?: string;
}
interface CalendarSet {
	id?: string;
	day?: DailySettings;
}
interface PeriodicNotesSettings {
	daily?: DailySettings;
	calendarSets?: CalendarSet[];
	activeCalendarSet?: string;
}
interface InternalApp extends App {
	setting?: { open?: () => void; openTabById?: (id: string) => void };
	plugins?: { getPlugin?: (id: string) => { settings?: PeriodicNotesSettings } | null | undefined };
	internalPlugins?: {
		getPluginById?: (id: string) => { enabled?: boolean; instance?: { options?: { format?: string } } } | null | undefined;
	};
}

export default class MementoMoriPlugin extends Plugin {
	settings: Settings = { ...DEFAULTS };
	private statusEl: HTMLElement | null = null;
	private blocks = new Set<MementoBlock>();
	private shownDay = "";

	async onload(): Promise<void> {
		this.settings = sanitize(await this.loadData());
		this.registerView(VIEW_TYPE, (leaf) => new MementoMoriView(leaf, this));
		this.addRibbonIcon("hourglass", "Memento Mori", () => void this.open());
		this.addCommand({ id: "open", name: "Open Memento Mori", callback: () => void this.open() });
		this.addCommand({
			id: "add-to-note",
			name: "Add to this note",
			editorCallback: (editor: Editor) => {
				const show = parseDay(this.settings.birthday) ? "both" : "year";
				editor.replaceSelection(blockText({ show, style: this.settings.blockStyle }) + "\n");
			},
		});
		this.registerMarkdownCodeBlockProcessor("memento-mori", (source, el, ctx) => {
			const block = new MementoBlock(el, this, parseOptions(source), ctx);
			ctx.addChild(block);
		});
		this.statusEl = this.addStatusBarItem();
		this.statusEl.addClass("mm-status", "mod-clickable");
		this.statusEl.setAttr("aria-label", "Memento Mori");
		this.statusEl.addEventListener("click", () => void this.open());
		this.addSettingTab(new MementoMoriSettingTab(this.app, this));
		// A new day changes every number, so everything on screen is redrawn when the date rolls over.
		this.registerInterval(
			window.setInterval(() => {
				if (dayKey(todayOf()) !== this.shownDay) this.refresh();
			}, 60_000),
		);
		this.refresh();
	}

	async saveSettings(): Promise<void> {
		// Cleaned in place, never replaced: the settings page holds on to this object, so a new one would lose every change after the first.
		Object.assign(this.settings, sanitize(this.settings));
		await this.saveData(this.settings);
		this.refresh();
	}

	/** Redraws the status bar, every block in an open note, and the view. */
	refresh(): void {
		this.shownDay = dayKey(todayOf());
		this.drawStatus();
		for (const b of this.blocks) b.render();
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
			if (leaf.view instanceof MementoMoriView) leaf.view.render();
		}
	}

	track(block: MementoBlock, on: boolean): void {
		if (on) this.blocks.add(block);
		else this.blocks.delete(block);
	}

	async open(): Promise<void> {
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(VIEW_TYPE)[0];
		if (!leaf) {
			leaf = workspace.getLeaf("tab");
			await leaf.setViewState({ type: VIEW_TYPE, active: true });
		}
		await workspace.revealLeaf(leaf);
	}

	openSettings(): void {
		const setting = (this.app as InternalApp).setting;
		setting?.open?.();
		setting?.openTabById?.(this.manifest.id);
	}

	private drawStatus(): void {
		const el = this.statusEl;
		if (!el) return;
		const s = this.settings;
		const today = todayOf();
		const birthday = parseDay(s.birthday);
		const parts: string[] = [];
		if (s.statusBar === "year" || s.statusBar === "both") {
			const y = yearProgress(today);
			parts.push(`${y.year} · Day ${y.dayOfYear} · ${percent(y.fraction, s.decimals)}`);
		}
		if ((s.statusBar === "life" || s.statusBar === "both") && birthday) {
			parts.push(`Life · ${percent(lifeProgress(today, birthday, s.years).fraction, s.decimals)}`);
		}
		el.setText(parts.join("   "));
		el.toggle(parts.length > 0);
	}

	/**
	 * The day a block is about: the date it names, else the day of the daily note it sits in, else today.
	 * So the bar in last March's daily note still shows last March.
	 */
	dayFor(sourcePath: string, named?: string): { day: Day; fixed: boolean } {
		const given = parseDay(named);
		if (given) return { day: given, fixed: true };
		const base = sourcePath.split("/").pop()?.replace(/\.md$/i, "") ?? "";
		const format = this.dailyFormat().split("/").pop() ?? "YYYY-MM-DD";
		const m = moment(base, format, true);
		if (m.isValid()) return { day: { y: m.year(), m: m.month() + 1, d: m.date() }, fixed: true };
		const iso = parseDay(/^\d{4}-\d{2}-\d{2}$/.test(base) ? base : null);
		if (iso) return { day: iso, fixed: true };
		return { day: todayOf(), fixed: false };
	}

	private dailyFormat(): string {
		const app = this.app as InternalApp;
		const periodic = app.plugins?.getPlugin?.("periodic-notes")?.settings;
		const set = periodic?.calendarSets?.find((c) => c.id === periodic.activeCalendarSet) ?? periodic?.calendarSets?.[0];
		const daily = periodic?.daily ?? set?.day;
		if (daily?.enabled && daily.format) return daily.format;
		const core = app.internalPlugins?.getPluginById?.("daily-notes");
		return (core?.enabled && core.instance?.options?.format) || "YYYY-MM-DD";
	}
}

function sanitize(raw: unknown): Settings {
	const r = (raw ?? {}) as Partial<Settings>;
	const years = Math.round(Number(r.years));
	const decimals = Math.round(Number(r.decimals));
	return {
		birthday: parseDay(r.birthday) ? dayKey(parseDay(r.birthday) as Day) : "",
		years: years >= 1 && years <= 130 ? years : DEFAULTS.years,
		statusBar: r.statusBar === "off" || r.statusBar === "life" || r.statusBar === "both" || r.statusBar === "year" ? r.statusBar : DEFAULTS.statusBar,
		blockStyle: r.blockStyle === "grid" ? "grid" : "bar",
		decimals: decimals >= 0 && decimals <= 2 ? decimals : DEFAULTS.decimals,
	};
}

/** One ```memento-mori block in a note. It redraws when the settings or the date change. */
class MementoBlock extends MarkdownRenderChild {
	constructor(
		el: HTMLElement,
		private plugin: MementoMoriPlugin,
		private options: BlockOptions,
		private ctx: MarkdownPostProcessorContext,
	) {
		super(el);
	}

	onload(): void {
		this.plugin.track(this, true);
		this.render();
	}

	onunload(): void {
		this.plugin.track(this, false);
	}

	render(): void {
		const el = this.containerEl;
		const s = this.plugin.settings;
		const o = this.options;
		el.empty();
		el.addClass("mm-block");
		const { day } = this.plugin.dayFor(this.ctx.sourcePath, o.date);
		const birthday = parseDay(s.birthday);
		const show = o.show ?? "both";
		const style: Style = o.style ?? s.blockStyle;
		const both = show === "both";
		const named = o.label ?? both;

		if (show !== "life") {
			const y = yearProgress(day);
			const text = percent(y.fraction, s.decimals);
			const title = `Day ${y.dayOfYear} of ${y.daysInYear} in ${y.year}: ${text}`;
			if (style === "timeline") {
				drawTimeline(el, y, title);
			} else if (style === "grid") {
				if (named) el.createDiv({ cls: "mm-heading", text: `${y.year} · day ${y.dayOfYear} of ${y.daysInYear} · ${text}` });
				drawYearDays(el, y);
			} else {
				drawBar(el, { name: named ? String(y.year) : "", fraction: y.fraction, text, title });
			}
		}

		if (show !== "year") {
			if (!birthday) {
				const hint = el.createDiv({ cls: "mm-hint" });
				hint.createSpan({ text: both ? "Add your birthday to see your life here too. " : "Add your birthday to see how much of your life has gone by. " });
				const link = hint.createEl("a", { text: "Open the settings", href: "#" });
				link.addEventListener("click", (e) => {
					e.preventDefault();
					this.plugin.openSettings();
				});
				return;
			}
			const life = lifeProgress(day, birthday, s.years);
			const text = percent(life.fraction, s.decimals);
			const title = life.unborn ? "Before your birthday" : `${life.age} years, ${life.daysIntoYear} days old: ${text} of ${life.years} years`;
			if (style === "grid") {
				if (named) el.createDiv({ cls: "mm-heading", text: `Life · ${text} of ${life.years} years` });
				// In a note nothing limits the height, so the grid is capped: boxes of 6 to 8 pixels, well under a thousand tall.
				drawLifeWeeks(el, life, birthday, { maxHeight: 900 });
			} else {
				drawBar(el, { name: named ? "Life" : "", fraction: life.fraction, text, title });
			}
		}
	}
}

class MementoMoriSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private plugin: MementoMoriPlugin,
	) {
		super(app, plugin);
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		// Always read the settings through the plugin, never from a copy taken here: Obsidian keeps what this returns.
		const plugin = this.plugin;
		const fullLife = () => `The bar and the weeks are measured against ${plugin.settings.years} years. 80 is the usual choice.`;

		return [
			{
				name: "Your birthday",
				desc: "Used to work out how much of your life has gone by. It's kept in this vault's settings and never sent anywhere. Leave it empty and the plugin only shows the year.",
				render: (setting: Setting) => {
					setting
						.addText((t) => {
							t.inputEl.type = "date";
							t.inputEl.max = "9999-12-31";
							t.setValue(plugin.settings.birthday).onChange(async (v) => {
								if (v && !parseDay(v)) return;
								plugin.settings.birthday = v;
								await plugin.saveSettings();
							});
						})
						.addExtraButton((b) =>
							b
								.setIcon("x")
								.setTooltip("Clear")
								.onClick(async () => {
									plugin.settings.birthday = "";
									await plugin.saveSettings();
									this.update();
								}),
						);
				},
			},
			{
				name: "A full life",
				desc: fullLife(),
				render: (years: Setting) => {
					const describe = () => years.setDesc(fullLife());
					describe();
					years.addSlider((sl) =>
						sl
							.setLimits(50, 110, 1)
							.setValue(plugin.settings.years)
							.setDynamicTooltip()
							.onChange(async (v) => {
								plugin.settings.years = v;
								describe();
								await plugin.saveSettings();
							}),
					);
				},
			},
			{
				name: "In notes, show",
				desc: "What a memento-mori block draws when it doesn't say. Any block can ask for its own with a style line.",
				render: (setting: Setting) => {
					setting.addDropdown((d) =>
						d
							.addOption("bar", "A bar")
							.addOption("grid", "Boxes (weeks and days)")
							.setValue(plugin.settings.blockStyle)
							.onChange(async (v) => {
								plugin.settings.blockStyle = v === "grid" ? "grid" : "bar";
								await plugin.saveSettings();
							}),
					);
				},
			},
			{
				name: "Status bar",
				desc: "What to show at the bottom of the window. Click it to open Memento Mori.",
				render: (setting: Setting) => {
					setting.addDropdown((d) =>
						d
							.addOption("off", "Nothing")
							.addOption("year", "This year")
							.addOption("life", "My life")
							.addOption("both", "Both")
							.setValue(plugin.settings.statusBar)
							.onChange(async (v) => {
								plugin.settings.statusBar = v as StatusBar;
								await plugin.saveSettings();
							}),
					);
				},
			},
			{
				name: "Percentages",
				desc: "How precisely to show them.",
				render: (setting: Setting) => {
					setting.addDropdown((d) =>
						d
							.addOption("0", "52%")
							.addOption("1", "52.4%")
							.addOption("2", "52.38%")
							.setValue(String(plugin.settings.decimals))
							.onChange(async (v) => {
								plugin.settings.decimals = Number(v);
								await plugin.saveSettings();
							}),
					);
				},
			},
			{
				type: "group",
				heading: "Adding it to a note",
				items: [
					{
						// Not a setting: the how-to text, drawn as a row with no title.
						name: " ",
						id: "how",
						searchable: false,
						render: (setting: Setting) => {
							const how = setting.infoEl.createDiv({ cls: "mm-how" });
							how.createEl("p", { text: "Run “Practical PKM Memento Mori: Add to this note”, or type a block like this one. In a daily note it shows that note's day; anywhere else it shows today." });
							how.createEl("pre").createEl("code", { text: blockText({ show: "both", style: "bar" }) });
							const list = how.createEl("ul");
							list.createEl("li", { text: "show: life, year or both" });
							list.createEl("li", { text: "style: bar, grid (weeks of your life, days of the year) or timeline (the year as months)" });
							list.createEl("li", { text: "date: 2027-01-01 to show a fixed day" });
							list.createEl("li", { text: "label: no to leave the name off a bar" });
						},
					},
				],
			},
		];
	}
}
