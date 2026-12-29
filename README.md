# Memento Mori

See how much of the year, and of your life, has gone by. As a simple bar, as a year of days, or as your life in weeks.

It works the moment it's installed: the year needs nothing from you. Add your birthday and it shows your life too.

## What you get

- **A view of its own** (the hourglass in the ribbon, or **Practical PKM Memento Mori: Open Memento Mori**) with two tabs:
  - **My life:** one box for every week of an 80-year life, as on the "Your Life in Weeks" poster: 52 to a row,
    a row for each year, in one continuous grid. The weeks you've lived are filled in, this week stands out, the
    rest are still empty. Ages run down the side and week numbers across the top. Point at a box to see which
    week it is. The poster takes the full height of the pane, with the percentage, bar and numbers beside it.
  - **This year:** one box for every day, a row for each month, with the day number and how many days are left.
- **A block for your notes**, such as your daily note, in the look you choose: a bar, the boxes, or the year as
  months on a line.
- **The status bar:** `2027 · Day 4 · 1.0%`. Click it to open the view.

## In a note

Run **Practical PKM Memento Mori: Add to this note**, or type a block:

````markdown
```memento-mori
show: both
style: bar
```
````

Every line is optional.

| Line | Choices | What it does |
| --- | --- | --- |
| `show:` | `life`, `year`, `both` | What to show. With nothing, it shows both. |
| `style:` | `bar`, `grid`, `timeline` | A plain bar with its percentage; the boxes (weeks of your life, days of the year); or the year as twelve months on a line. With nothing, it uses the look picked in settings. A life has no timeline, so it's drawn as a bar. In a note the weeks grid stops at about 500 pixels wide, so it stays under 750 tall for an 80-year life. |
| `date:` | `2027-01-01` | A fixed day. With nothing, a daily note shows its own day and any other note shows today. |
| `label:` | `no` | Leaves the name ("2027", "Life") off a bar. |

So a bar for your life inside a callout in your daily note template looks like this:

````markdown
> [!quote]+ Memento Mori
> ```memento-mori
> show: life
> ```
````

Because a daily note shows its own day, last March's note still shows last March.

## Settings

- **Your birthday.** Only needed for the life views. Clear it and the plugin goes back to showing just the year.
- **A full life.** The number of years the bar and the weeks are measured against. 80 by default.
- **In notes, show.** A bar or the boxes, for blocks that don't say.
- **Status bar.** Nothing, this year, my life, or both.
- **Percentages.** 52%, 52.4% or 52.38%.

## Privacy

Your birthday is saved in this vault's plugin settings (`.obsidian/plugins/practical-pkm-memento-mori/data.json`) and nowhere
else. The plugin makes no network requests. If you share a copy of your vault, that file goes with it, so clear the
birthday first.

## Install

**With BRAT:** in the BRAT plugin's settings, click **Add beta plugin**, paste in `https://github.com/bobbleheadjoe/memento-mori`, and click **Add plugin**.

**By hand:** download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/bobbleheadjoe/memento-mori/releases/latest) into a new folder in your vault at `.obsidian/plugins/practical-pkm-memento-mori/`, then turn on **Practical PKM Memento Mori** in Settings → Community plugins.

## About

Memento Mori is a gift from [Practical PKM](https://practicalpkm.com). MIT License.
