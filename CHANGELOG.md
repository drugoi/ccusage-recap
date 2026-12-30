# Changelog

## 0.5.0

- Keep more of your recap on screen. As the terminal gets taller, the final card adds the calendar, the complete agent ranking and monthly totals. Resize before playback ends to change what fits.
- Keep agent colors and bar scales stable across pages in Your Companions. Pausing, jumping between scenes and resuming now follow the same schedule.
- Cancel local scans during startup and clean up the scanner and progress line on interruption.
- Generate the award reference from the catalog. Award priorities, thresholds, JSON and static reports stay compatible with v0.4.0.

## 0.4.0

- Show every active coding agent in Your Companions and on the expanded Year in Review card. Longer rankings page automatically during playback.
- Show a loading indicator during slow interactive scans of local usage logs. Text reports, JSON and stdin imports stay free of progress output.

## 0.3.0

- Finish the recap with an expanded card that adds the activity calendar, monthly tokens and active days by agent when the window is tall enough. Shorter windows keep the compact summary. Animation still needs 76×25.

## 0.2.0

- Add 31 new personality titles and 3 achievement-only badges. The original five titles remain available. The same history may now earn a different title.
- Reveal the winning title with a supporting fact and tagline. The final card shows up to three additional achievements from distinct categories.
- List every earned achievement in `--static` and `--json`. JSON keeps `title` and adds `personality`, `achievements` and `highlights`. With no activity, `personality` is null and both lists are empty.
- Document award thresholds, priority and tie handling in the README. All rules use local daily aggregates.

## 0.1.1

- Show January through December from the first frame of the activity calendar. Future dates appear as faint dots and stay out of statistics and JSON.
- Separate neighboring days with small squares, match the four token volume colors to the legend and mark the longest streak with orange diamonds.
- Use the terminal's foreground color for primary text so headings and dates stay readable on light and dark backgrounds.

## 0.1.0

Initial release of the standalone ccusage-recap CLI.

- Replay a year of local coding agent activity in six animated scenes with a final card for screenshots.
- Explore calendar streaks, monthly token totals, cache reads and days with multiple agents.
- Select a year with `--year`, use `--static` for text or export daily activity and agent names with `--json`.
- Import combined ccusage daily JSON with `--stdin`. Local scans run offline with cost calculations disabled.

Requires Node.js 20+ and a platform supported by ccusage 20.1.6. Animation needs a 76×25 color terminal. Other environments get a text report.
