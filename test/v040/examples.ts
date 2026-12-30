function day(period: string, totalTokens: number, names: string[], cacheReadTokens?: number) {
  return {
    period,
    totalTokens,
    cacheReadTokens,
    agents: names.map((agent) => ({ agent, totalTokens: totalTokens / names.length })),
  };
}

const exports2024 = {
  empty: [],
  // Friday is achievement-only. Exactly 1B tokens and 95% cache reads keep the fallback.
  friday: [day("2024-03-01", 1_000_000_000, ["codex"], 950_000_000)],
  above: [day("2024-03-01", 1_000_000_001, ["codex"], 950_000_001)],
  // Reverse input, two equal streaks, tied peaks and tied agents. One missing cache count.
  ties: [
    day("2024-03-04", 2, ["claude"], 2),
    day("2024-03-03", 8, ["codex"], 8),
    day("2024-02-29", 8, ["claude"]),
    day("2024-02-28", 2, ["codex"], 2),
  ],
  // Cache and growth each earn several awards. Only three distinct groups make highlights.
  overlap: [
    day("2024-01-01", 100_000_000, ["codex", "amp"], 99_000_000),
    day("2024-03-01", 2_000_000_000, ["claude", "codex"], 1_980_000_000),
  ],
};

export const cliExamples = Object.entries(exports2024).map(([name, daily]) => ({
  name,
  args: ["--stdin", "--year", "2024"],
  input: JSON.stringify({ daily }),
}));

// Match the monthly growth example in title-cases, with Q2 exactly ten times Q1.
const growth = [1, 2, 4, 8, 16, 46].map((tokens, i) => ({
  date: "2024-0" + (i + 1) + "-01",
  tokens,
  agents: ["codex"],
  cache: 0,
}));

// Only Jan → Feb and Feb → Mar are adjacent changes. H1 has a unique leader
// and August changes the lead for H2. November alone supplies over 75%.
const switches = [
  ["01", "codex"],
  ["02", "claude"],
  ["03", "codex"],
  ["05", "claude"],
  ["06", "claude"],
  ["08", "codex"],
  ["11", "codex"],
] as const;
const leaders = switches.map(([month, agent]) => ({
  date: "2024-" + month + "-01",
  tokens: month === "11" ? 19 : 1,
  agents: [agent],
  cache: null,
}));

export const cutoffs = {
  "2024-06-29": growth,
  "2024-06-30": growth,
  "2024-07-01": growth,
  "2024-08-01": leaders.slice(0, 6),
  "2024-11-30": leaders,
  "2024-12-01": leaders,
};

// The two-day leap-year example from test/fixtures/daily.json.
export const leap = [
  { date: "2024-02-29", tokens: 5, agents: ["codex", "claude"], cache: 1 },
  { date: "2024-03-01", tokens: 100, agents: ["codex"], cache: 20 },
];
export const period = { year: 2024, end: "2024-03-02" };

export function sceneFacts({
  timeline,
  calendar,
  weeks,
  ...facts
}: import("../../src/report.js").ActiveReport["insights"]) {
  return {
    ...facts,
    timelineDays: timeline.length,
    calendarDays: calendar.length,
    weekCount: weeks.length,
    // Feb 28 through cutoff, plus the first future calendar cell.
    timeline: timeline.slice(58),
    calendar: calendar.slice(58, 63),
    activeWeeks: Object.fromEntries(Array.from(weeks.entries()).filter(([, tokens]) => tokens)),
  };
}

export function awardFacts({
  json,
  insights,
}: ReturnType<typeof import("../../src/report.js").report>) {
  if (!insights) throw Error("Expected activity in the cutoff example");
  const { personality, achievements, highlights } = json;
  return { personality, achievements, highlights, recent: insights.recent };
}
