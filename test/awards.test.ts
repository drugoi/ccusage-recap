import { expect, test } from "vitest";
import { report, type DailyRecord } from "../src/report.js";
import { priority, rules, topics } from "../src/awards/catalog.js";

test("every award has a unique ID, name and one explicit priority", () => {
  expect(priority).toHaveLength(38);
  expect(topics.flatMap((topic) => Object.keys(topic)).sort()).toEqual([...priority].sort());
  expect([...priority].sort()).toEqual(Object.keys(rules).sort());
  const ordered = priority.map((id) => rules[id]);
  expect(new Set(ordered.map((rule) => rule.name)).size).toBe(38);
  expect(ordered.filter((rule) => !rule.personality).map((rule) => rule.name)).toEqual([
    "The 10x Developer",
    "The Burst Mode",
    "The Friday Deployer",
  ]);
  for (const rule of ordered) {
    for (const value of [rule.category, rule.name, rule.description, rule.tagline])
      expect(value.trim()).not.toBe("");
  }
});

const period = { year: 2024, end: "2024-12-31" };
function history(length: number, start = 1, step = 1): DailyRecord[] {
  return Array.from({ length }, (_, i) => ({
    date: new Date(Date.UTC(2024, 0, start + i * step)).toISOString().slice(0, 10),
    tokens: 1,
    cache: null,
    agents: ["a"],
  }));
}

test("the winner excludes only its category from highlights, while achievements keep all other matches", () => {
  const { json } = report(history(100), period);
  expect(json.title).toBe("Touch Grass");
  expect(json.achievements.map((a) => a.name)).toEqual([
    "Locked In",
    "The Solo Founder",
    "The Main Character",
    "The Monogamist",
    "The Unstoppable",
  ]);
  expect(json.highlights).toEqual(["The Solo Founder"]);
});

test("every rule can be earned with evidence and fits the card when highlighted", () => {
  const examples = [
    history(366),
    history(200).map((day) => ({
      ...day,
      agents: ["a", "b", "c"],
      tokens: 60_000_000,
      cache: 59_400_000,
    })),
    history(100, 183),
    history(20, 6, 7),
    [...history(1), ...history(7, 32)],
    history(5).map((day, i) => ({ ...day, agents: ["agent" + i] })),
    history(11).map((day, i) => ({ ...day, tokens: i === 4 ? 2_000_000_000 : 1 })),
    [1, 2, 4, 8, 16, 80, 1000, 1, 1, 1, 10018, 1].map((tokens, i) => ({
      date: "2024-" + String(i + 1).padStart(2, "0") + "-01",
      tokens,
      cache: null,
      agents: [i < 6 ? (i === 1 || i === 3 ? "b" : "a") : "b"],
    })),
  ];
  const earned = new Set<string>();
  for (const rows of examples) {
    const { json } = report(rows, period);
    if (!json.personality) throw Error("Expected an active report");
    for (const award of [json.personality, ...json.achievements]) {
      earned.add(award.name);
      expect(award.evidence.trim()).not.toBe("");
      expect(award.evidence).not.toMatch(/NaN|undefined|Infinity/);
      if (json.highlights.includes(award.name)) {
        // The card leaves three columns on either side and a space between fields.
        expect(award.name.length + award.evidence.length, award.name).toBeLessThan(70);
      }
    }
  }
  expect(priority.map((id) => rules[id].name).filter((name) => !earned.has(name))).toEqual([]);
});

test("a tied month interrupts changes between unique monthly leaders", () => {
  const months = ["a", "b", "a", "b"].map((agent, i) => ({
    date: "2024-0" + (i + 1) + "-01",
    agents: [agent],
    tokens: 1,
    cache: null,
  }));
  const names = (rows: DailyRecord[]) => {
    const { json } = report(rows, period);
    return [json.title, ...json.achievements.map((a) => a.name)];
  };
  expect(names(months)).toContain("The Pivot Master");
  expect(
    names([...months, { date: "2024-02-02", agents: ["a"], tokens: 1, cache: null }]),
  ).not.toContain("The Pivot Master");
});

test.each([
  [999, false],
  [1000, true],
  [1001, true],
] as const)("quarter volume %i compared to 100", (tokens, qualifies) => {
  const { json } = report(
    [
      { date: "2024-07-01", tokens: 100, agents: ["a"], cache: null },
      { date: "2024-11-01", tokens, agents: ["a"], cache: null },
    ],
    period,
  );
  expect([json.title, ...json.achievements.map((a) => a.name)].includes("The Comeback Kid")).toBe(
    qualifies,
  );
});
