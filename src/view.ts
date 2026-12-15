import { ItemView, WorkspaceLeaf } from "obsidian";
import type MementoMoriPlugin from "../main";
import { AGE_LABEL, GRID_W, Graphic, WEEK_LABEL, YEAR_H, YEAR_W, drawBar, drawLifeWeeks, drawYearDays, gridHeight } from "./draw";
import { lifeProgress, parseDay, percent, todayOf, withCommas, yearProgress } from "./time";

export const VIEW_TYPE = "memento-mori";

type Tab = "life" | "year";

/** Sizes that the stylesheet also uses. */
const MONTH_LABEL = 40;
/** The padding above and below the life poster. */
const EDGE = 12;
/** The gap between the poster and what's written beside it, and the least room that writing needs. */
const SIDE_GAP = 28;
const SIDE_MIN = 190;
/** A row of the poster may not get smaller than this many pixels (boxes of about 4): below it, the page scrolls instead. */
const MIN_STEP = 4.8;
/** When the page scrolls, the poster is at most this wide: boxes of about 7.5 pixels. */
const POSTER_MAX = 468;

export class MementoMoriView extends ItemView {
	private tab: Tab | null = null;
	private root!: HTMLElement;
	private stage: HTMLElement | null = null;
	private graphic: Graphic | null = null;
	private resize: ResizeObserver | null = null;

	constructor(
		leaf: WorkspaceLeaf,
		private plugin: MementoMoriPlugin,
	) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE;
	}

	getDisplayText(): string {
		return "Memento Mori";
	}

	getIcon(): string {
		return "hourglass";
	}

	async onOpen(): Promise<void> {
		this.contentEl.empty();
		this.contentEl.addClass("mm-view");
		this.root = this.contentEl.createDiv({ cls: "mm-root" });
		this.resize = new ResizeObserver(() => this.fit());
		this.resize.observe(this.contentEl);
		this.render();
	}

	async onClose(): Promise<void> {
		this.resize?.disconnect();
	}

	/** Shows one of the two views; used by the commands and by the tests. */
	show(tab: Tab): void {
		this.tab = tab;
		this.render();
	}

	render(): void {
		const s = this.plugin.settings;
		const birthday = parseDay(s.birthday);
		const tab: Tab = this.tab ?? (birthday ? "life" : "year");
		const today = todayOf();
		this.root.empty();
		this.root.removeClass("is-life", "is-poster");
		this.stage = null;
		this.graphic = null;

		const life = tab === "life" && birthday ? lifeProgress(today, birthday, s.years) : null;

		// A life in weeks is a tall poster, so it gets the pane's full height and everything else sits beside it.
		let side: HTMLElement = this.root;
		if (life) {
			this.root.addClass("is-life");
			this.stage = this.root.createDiv({ cls: "mm-stage" });
			side = this.root.createDiv({ cls: "mm-side" });
		}

		const head = side.createDiv({ cls: "mm-head" });
		head.createDiv({ cls: "mm-eyebrow", text: "Memento Mori" });
		const tabs = head.createDiv({ cls: "mm-tabs" });
		for (const [id, label] of [
			["life", "My life"],
			["year", "This year"],
		] as const) {
			const b = tabs.createEl("button", { cls: "mm-tab" + (id === tab ? " is-current" : ""), text: label });
			b.setAttr("aria-pressed", String(id === tab));
			b.addEventListener("click", () => this.show(id));
		}

		if (tab === "life" && !birthday) {
			this.renderAsk();
			return;
		}

		const hero = side.createDiv({ cls: "mm-hero" });
		const number = hero.createDiv({ cls: "mm-number" });
		const facts = side.createDiv({ cls: "mm-facts" });

		if (life && birthday && this.stage) {
			number.createSpan({ cls: "mm-big", text: percent(life.fraction, s.decimals) });
			number.createSpan({ cls: "mm-of", text: `of ${life.years} years` });
			drawBar(hero, { fraction: life.fraction, text: "", title: `${percent(life.fraction, s.decimals)} of ${life.years} years` });
			const parts = life.unborn
				? ["Not born yet"]
				: life.beyond
					? [`${life.age} years old`, `${withCommas(life.weeksLived)} weeks lived`, "every week now is a bonus"]
					: [`${life.age} years, ${life.daysIntoYear} ${life.daysIntoYear === 1 ? "day" : "days"} old`, `${withCommas(life.weeksLived)} weeks lived`, `${withCommas(life.weeksLeft)} weeks left`];
			for (const p of parts) facts.createSpan({ text: p });
			// Which week the pointer is on goes beside the poster too, so the poster keeps every pixel of height.
			const caption = side.createDiv({ cls: "mm-caption" });
			this.graphic = drawLifeWeeks(this.stage, life, birthday, { caption });
		} else {
			this.stage = this.root.createDiv({ cls: "mm-stage" });
			const year = yearProgress(today);
			number.createSpan({ cls: "mm-big", text: percent(year.fraction, s.decimals) });
			number.createSpan({ cls: "mm-of", text: `of ${year.year}` });
			drawBar(hero, { fraction: year.fraction, text: "", title: `${percent(year.fraction, s.decimals)} of ${year.year}` });
			const parts = [`Day ${year.dayOfYear} of ${year.daysInYear}`, year.daysLeft === 0 ? "the last day of the year" : `${year.daysLeft} ${year.daysLeft === 1 ? "day" : "days"} left`];
			for (const p of parts) facts.createSpan({ text: p });
			this.graphic = drawYearDays(this.stage, year);
		}
		this.stage.dataset.kind = tab;
		this.fit();
	}

	/** The life view needs a birthday. Nothing else in the plugin does. */
	private renderAsk(): void {
		const el = this.root.createDiv({ cls: "mm-ask" });
		el.createEl("h2", { text: "When were you born?" });
		el.createEl("p", { text: "Add your birthday to see your life in weeks. It stays in this vault's settings and is never sent anywhere." });
		const row = el.createDiv({ cls: "mm-ask-row" });
		const input = row.createEl("input", { type: "date" });
		input.setAttr("aria-label", "Your birthday");
		input.max = "9999-12-31";
		const go = row.createEl("button", { cls: "mod-cta", text: "Show my life in weeks" });
		const save = async () => {
			if (!parseDay(input.value)) {
				input.focus();
				return;
			}
			this.plugin.settings.birthday = input.value;
			await this.plugin.saveSettings();
		};
		go.addEventListener("click", () => void save());
		input.addEventListener("keydown", (e) => {
			if (e.key === "Enter") void save();
		});
		const skip = el.createEl("button", { cls: "mm-link", text: "Just show me this year" });
		skip.addEventListener("click", () => this.show("year"));
	}

	/** Makes the boxes as large as the pane allows, with the whole year or the whole life in view. */
	private fit(): void {
		const stage = this.stage;
		const g = this.graphic;
		if (!stage || !g) return;
		if (stage.dataset.kind === "year") {
			const caption = g.el.querySelector<HTMLElement>(".mm-caption");
			const room = stage.clientHeight - (caption ? caption.offsetHeight + 10 : 0);
			const width = stage.clientWidth;
			if (width <= 0) return;
			const fromHeight = (room * YEAR_W) / YEAR_H + MONTH_LABEL;
			g.el.style.width = `${Math.round(Math.max(260, Math.min(width, fromHeight)))}px`;
			return;
		}
		const poster = g.el.querySelector<HTMLElement>(".mm-poster");
		if (!poster) return;
		const style = getComputedStyle(this.root);
		const innerW = Math.min(this.contentEl.clientWidth, parseFloat(style.maxWidth) || Infinity) - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
		const innerH = this.contentEl.clientHeight - 2 * EDGE;
		if (innerW <= 0 || innerH <= 0) return;
		// The poster is as tall as the pane, unless the writing beside it would be squeezed out.
		const fromHeight = ((innerH - WEEK_LABEL) * GRID_W) / gridHeight(g.rows);
		const fromWidth = innerW - SIDE_GAP - SIDE_MIN - AGE_LABEL;
		const width = Math.min(fromHeight, fromWidth);
		if ((width / GRID_W) * 12 >= MIN_STEP) {
			this.root.removeClass("is-poster");
			poster.style.width = `${Math.floor(width) + AGE_LABEL}px`;
			// Obsidian's status bar floats over the bottom corner of the window. When it's long enough to reach the
			// poster, the poster stops above it rather than hiding its last rows underneath.
			const bar = this.containerEl.ownerDocument.querySelector(".status-bar")?.getBoundingClientRect();
			const at = poster.getBoundingClientRect();
			if (bar && bar.width > 0 && bar.left < at.right && bar.right > at.left && bar.top < at.bottom) {
				const lower = ((innerH - WEEK_LABEL - (at.bottom - bar.top) - 4) * GRID_W) / gridHeight(g.rows);
				const narrower = Math.min(lower, fromWidth);
				if ((narrower / GRID_W) * 12 >= MIN_STEP) poster.style.width = `${Math.floor(narrower) + AGE_LABEL}px`;
			}
			return;
		}
		// No room to show a whole life at a size worth looking at: keep the boxes a decent size and let the page scroll.
		this.root.addClass("is-poster");
		poster.style.width = `${Math.floor(Math.min(innerW - AGE_LABEL, POSTER_MAX)) + AGE_LABEL}px`;
	}
}
