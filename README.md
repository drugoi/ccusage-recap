# ccusage-recap

[![Snyk security](https://snyk.io/package/npm/ccusage-recap/badge.svg)](https://snyk.io/package/npm/ccusage-recap)

**Your year with AI coding agents, in the terminal.** Replay your activity day by day, see which agents you used most, and get a final card you can screenshot.

Thanks to [@ryoppippi](https://github.com/ryoppippi) for building [ccusage](https://github.com/ccusage/ccusage), which powers this recap.

```sh
npx ccusage-recap
```

![A scan indicator followed by six terminal scenes, a two-page ranking of seven coding agents and final cards at 25, 33, 42 and 56 rows](docs/assets/recap.gif)

_Accelerated demo using synthetic 2026 logs from seven agents. The scan is slowed to show the indicator. The ending compares four separate runs at different terminal heights. A normal run takes about 28 seconds and leaves one card on screen._

[Quick start](#quick-start) · [CLI options](#cli-options) · [How to read the recap](#how-to-read-the-recap) · [Awards](#personality-and-achievements) · [Troubleshooting](#troubleshooting) · [Contributing](CONTRIBUTING.md)

## Quick start

You'll need **Node.js 20+** and local usage logs from an agent supported by [ccusage](https://github.com/ccusage/ccusage). Run the command from any directory on the machine where you use your agents. This unofficial CLI includes ccusage as a dependency. No separate installation is needed.

```sh
# Current year through today
npx ccusage-recap

# A specific calendar year
npx ccusage-recap --year 2025
```

For animation, open a true-color terminal at least **76 columns × 25 rows**. A spinner appears after 300 ms if the local scan is still running and stderr is attached to a terminal. Press **Space** to pause or resume playback, **← / →** to change scenes, or **Q** to quit.

**Your Companions** shows every agent with recorded activity, including OpenCode, Pi and DeepSeek Harness when present. For more than five agents, the final ranking advances automatically in groups of five. Each additional page adds 1.5 seconds to the recap. Use `--static` to read the full ranking at once.

### What fits on the final card?

Resize the terminal before playback ends. The final card uses the height available at that moment. It keeps your title, key figures, weekly chart and highlights or replay command. Pressing **Q** exits early and skips the final card.

For example, with seven agents and three highlights, the first extra section appears at **33 rows**, the ranking at **42 rows** and monthly totals at **56 rows**.

| Terminal height | Extra sections on screen                      |
| --------------- | --------------------------------------------- |
| 25–32 rows      | None                                          |
| 33–41 rows      | Activity calendar                             |
| 42–55 rows      | Calendar and all seven agents                 |
| 56+ rows        | Calendar, monthly totals and all seven agents |

Fewer highlights or agents can lower the thresholds. The card always includes the entire ranking when it appears. Use `--static` to see every agent at any height.

Prefer a global install? Run `npm install -g ccusage-recap`, then use `ccusage-recap` without `npx`.

## CLI options

| Option         | What it does                                                                               |
| -------------- | ------------------------------------------------------------------------------------------ |
| `--year YYYY`  | Select a year from 1000 to 9999. Defaults to the current year in your local timezone.      |
| `--static`     | Print a text report with every achievement.                                                |
| `--json`       | Write the report as JSON. Takes precedence over `--static`.                                |
| `--stdin`      | Read a combined ccusage daily export instead of scanning local logs. Outputs text or JSON. |
| `-h`, `--help` | Show usage without reading logs.                                                           |

### Use the recap in a script

```sh
npx ccusage-recap --year 2025 --static
npx ccusage-recap --year 2025 --json > recap-2025.json

# Extract the final card's highlights with jq
jq '{year, title, days, total, highlights}' recap-2025.json
```

The scan indicator stays off for scripts, `--stdin`, `--static` and `--json`. The report includes agents ranked by active days in `ranking`, twelve monthly token totals in `sums`, and daily activity in `data`. For the current year, `data` ends today. Other years run through December 31.

### Try it without local logs

Pipe this synthetic example into the CLI. You should see **105 tokens**, a **two-day streak** across leap day and a **20% cache share**.

```sh
echo '{"daily":[
  {"period":"2024-02-29","totalTokens":5,"cacheReadTokens":1,"agents":[{"agent":"codex","totalTokens":2},{"agent":"claude","totalTokens":3}]},
  {"period":"2024-03-01","totalTokens":100,"cacheReadTokens":20,"agents":[{"agent":"codex","totalTokens":100}]}
]}' | npx ccusage-recap --stdin --year 2024
```

<details>
<summary>See the expected text report</summary>

```text
2024 / The Accelerator / through 2024-12-31
Tokens  105
Cache reads  20.0%
Active days  2
Longest streak  2 days   /   FEB 29 — MAR 01
Peak day  MAR 01   /   100
Top agent  codex on 2 of 2 active days
Multiple agents  1 day
MAR reached 20.0× the volume of FEB
codex  2 days
claude  1 day
That escalated quickly.

Achievements
The Multitasker  Multiple agents on 1 of 2 active days
The 10x Developer  MAR reached 20.0× the volume of FEB
The Friday Deployer  Fridays led with 100 tokens
```

</details>

### Import an existing ccusage export

If you already use the `ccusage` executable, generate a combined daily report with a per-agent breakdown. Use the same timezone for both commands.

```sh
ccusage daily --offline --by-agent --json --no-cost > daily.json
npx ccusage-recap --year 2025 --stdin --json < daily.json
```

`--stdin` expects a single JSON document with a `daily` array from **ccusage daily**. The recap's own JSON uses a different schema. Each daily row needs a unique date (`period` or `date` in `YYYY-MM-DD` format) and a nonnegative integer `totalTokens`. Active dates need at least one agent with a positive token count.

## How to read the recap

| Scene            | What to look for                                                                                                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Your Year in AI  | Total tokens, active days and the share of tokens read from cache.                                                                                                             |
| Your Rhythm      | A Monday-first calendar. Squares show four levels of token volume. Orange diamonds mark your longest streak. Dots mark days without records, and faint dots mark future dates. |
| Your Evolution   | Monthly totals on one scale. A later peak month is compared with the first active month. Otherwise you see the peak month's share.                                             |
| Your Companions  | All active agents ranked by active days and the number of days you used more than one.                                                                                         |
| Your Personality | Your title and the recorded activity that earned it.                                                                                                                           |
| Year in Review   | A screenshot-ready card with your key figures and up to three achievements. Tall windows add the activity calendar, monthly tokens and the full ranking.                       |

A day counts once when its combined token total is positive. Each active agent gets credit for that day, so agent counts can overlap. Missing days break streaks. Cache share is the sum of cache reads divided by total tokens. If any active day lacks cache data, the share is unavailable.

## Privacy

Installation and `npx` may contact npm. The installed CLI scans local logs with `ccusage daily --offline --no-cost`. The wrapper does not upload or store your logs and sends no telemetry. Reports omit prompts, project paths and costs.

**Review exports before sharing.** JSON includes daily token counts and agent names. The final card also reveals activity dates and usage totals.

## Troubleshooting

| Symptom           | What to check                                                                                                                                                                 |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I only see text   | Run directly in a terminal with interactive input and output. Check the window size, `TERM=dumb`, and whether `CI`, `NO_COLOR` or `NO_MOTION` is set, even to an empty value. |
| No recorded usage | Check the year and run on the machine that holds your logs. Empty history exits successfully. Try the synthetic example above to check the CLI itself.                        |
| ccusage failed    | Keep npm optional dependencies enabled. The local scan needs a native binary for your platform from ccusage 20.1.6. You can also import a daily export with `--stdin`.        |
| My import fails   | Use `daily --by-agent --json`, check for duplicate dates and inspect stderr. Invalid input and failed scans exit nonzero with empty stdout.                                   |

## Personality and achievements

The first matching title below wins. The rocket scene reveals the title, one supporting fact and a tagline. Other matches become achievements. The final card highlights up to three, skipping repeated categories including the winner’s. For instance, a Tokenmaxxer can show a billion-token day, a streak and monthly growth together.

Use `--static` for the full list. JSON keeps `title` and adds `personality` and `achievements` with a name, evidence and tagline for each award. `highlights` lists names in card order. With no activity the personality is null and both lists are empty.

These are playful descriptions of recorded usage. Token counts include cache reads. A day with multiple agents says nothing about whether they ran simultaneously. The data cannot establish productivity, actual deployments or time spent coding.

<details>
<summary>Personality rules in priority order</summary>

<!-- awards:start -->

<!-- Award conditions: 6d2af7f73b467fdac12f4cb9d0c4a30433b94ca3b7900e7736f3444c2e561545 -->

| Title                   | Recorded activity                                                                             |
| ----------------------- | --------------------------------------------------------------------------------------------- |
| The Final Boss          | At least 365 active days                                                                      |
| The Tokenmaxxer         | Over 10 billion tokens                                                                        |
| The Token Billionaire   | Over 1 billion tokens on one day                                                              |
| Touch Grass             | 100 consecutive active days                                                                   |
| Locked In               | 60 consecutive active days                                                                    |
| The Hockey Stick        | A later peak month reaches 100× the first active month                                        |
| We Are So Back          | 7 consecutive active days after a gap of 30+ days between records                             |
| The Orchestrator        | At least 3 agents on each of 5 or more days                                                   |
| The Model Tourist       | 5+ agents, each present on fewer than half the active days                                    |
| The Agent Whisperer     | At least 5 agents                                                                             |
| The AI Maximalist       | 200+ active days and 3+ agents                                                                |
| The Cache Me Outside    | At least 99% cache reads                                                                      |
| The Cache Lord          | Over 95% cache reads and at least 100 million tokens                                          |
| The Context Hoarder     | Over 1 billion cache-read tokens                                                              |
| The Side Quest Enjoyer  | 10+ distinct weekends and at least 80% of active days on weekends                             |
| The Weekend Warrior     | 20+ active days, more than half on weekends                                                   |
| The Comeback Kid        | Latest completed quarter reaches 10× the preceding nonzero quarter, both in the selected year |
| The Unhinged            | Peak day reaches 100× the median active day                                                   |
| The Pivot Master        | At least 3 changes of leader between consecutive months                                       |
| The Plot Twist          | Different leaders in the first and second halves of the year                                  |
| The Blitzscaler         | At least 3 consecutive month-to-month doublings from a positive base                          |
| The Stealth Founder     | No records in January–June and 100+ active days in July–December                              |
| The Endgame             | As of December, over 75% of tokens in November and December with earlier activity             |
| The Solo Founder        | One agent and 100+ active days                                                                |
| The Compounder          | 6 consecutive active months of strictly increasing volume                                     |
| The Consistency Enjoyer | At least 15 active days in every month                                                        |
| The Daily Driver        | 250+ active days                                                                              |
| The Power User          | 200+ active days and at least 1 billion tokens                                                |
| The Main Character      | 100+ active days, one agent on at least 95%                                                   |
| The Monogamist          | One agent and 50+ active days                                                                 |
| The Polyglot            | 3+ agents with 30+ active days each                                                           |
| The Accelerator         | A later peak month reaches 10× the first active month                                         |
| The Unstoppable         | 30 consecutive active days                                                                    |
| The Multitasker         | Multiple agents on more than a third of active days                                           |
| The Explorer            | At least 3 agents                                                                             |
| Year in Code            | Fallback for all other active histories                                                       |

Leader changes require a unique leader by active days in each period. Cache awards require cache counts on all active days. Weekends are Saturday and Sunday.

| Achievement only    | Recorded activity                                                     |
| ------------------- | --------------------------------------------------------------------- |
| The 10x Developer   | Uses the Accelerator threshold                                        |
| The Burst Mode      | 10+ active days and at least half the tokens on the five busiest days |
| The Friday Deployer | Friday leads all weekdays strictly by total tokens                    |

<!-- awards:end -->

</details>

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, synthetic fixtures, terminal tests and pull requests. [Open an issue](https://github.com/drugoi/ccusage-recap/issues/new) to report a bug or propose an idea.

## License

[MIT](LICENSE)
