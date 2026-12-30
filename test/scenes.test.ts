import { frameText } from "./frame-text.js";
import { playback } from "../src/playback.js";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parseDaily } from "../src/input.js";
import { report } from "../src/report.js";
import { finalCard } from "../src/final-card.js";
import { scenes } from "../src/scenes.js";
const raw = readFileSync(new URL("./fixtures/daily.json", import.meta.url), "utf8");
const period = { year: 2024, end: "2024-12-31" };
const stats = report(parseDaily(raw, period), period);

const viewport = { width: 76, height: 25 };
test("all six scenes replay the prototype with sparse history", () => {
  if (!stats.insights) throw Error("Expected activity");
  expect(scenes.map((s) => s.id)).toEqual([
    "intro",
    "rhythm",
    "evolution",
    "companions",
    "personality",
    "summary",
  ]);
  const early: Record<string, number> = {
    intro: 0.25,
    rhythm: 0.16,
    evolution: 0.12,
    companions: 0.1,
    personality: 0.1,
    summary: 0.07,
  };
  for (const scene of scenes) {
    for (const [suffix, progress] of [
      ["-early", early[scene.id]],
      ["", 0.9],
    ] as const) {
      if (progress === undefined) throw Error("Missing sample for " + scene.id);
      const frame = scene.render(stats, progress, viewport);
      expect(scene.render(stats, progress, viewport)).toEqual(frame);
      const text =
        frame
          .map((row) =>
            row
              .map((cell) => cell[1])
              .join("")
              .trimEnd(),
          )
          .join("\n") + "\n";
      expect(text).toEqual(
        readFileSync(new URL("./golden/" + scene.id + suffix + ".txt", import.meta.url), "utf8"),
      );
      if (scene.id === "rhythm")
        expect(
          frame
            .slice(8, 15)
            .flat()
            .filter(([color, char]) => color === "orange" && char === "◆"),
        ).toHaveLength(suffix ? 0 : 2);
    }
  }
});

test("a partial-year timeline reveals only agents and overlap reached so far", () => {
  const cutoff = { year: 2024, end: "2024-03-01" };
  const partial = report(parseDaily(raw, cutoff), cutoff);
  if (!partial.insights) throw Error("Expected activity");
  const scene = scenes.find((scene) => scene.id === "companions");
  if (!scene) throw Error("Missing companions");
  const visible = (progress: number) =>
    scene
      .render(partial, progress, viewport)
      .map((row) => row.map(([, glyph]) => glyph).join(""))
      .join("\n");
  const final = visible(0.9);
  expect(final).toContain("codex on 2 of 2 active days");
  expect(final).toMatch(/1 days? with more than one agent/);
  const early = visible(0.25);
  expect(early).not.toContain("codex");
  expect(early).toContain("0 days with more than one agent");
  expect(visible(0.9)).toEqual(final);
});

test("right from the final card wraps to the intro even when paused", () => {
  if (!stats.insights) throw Error("Expected activity");
  const player = playback(stats, viewport);
  player.control("pause");
  const start = player.frame();
  for (let i = 1; i < scenes.length; i++) player.control("next");
  expect(player.frame()).not.toEqual(start);
  player.control("next");
  player.advance(2);
  expect(player.frame()).toEqual(start);
});

test("four distinct active days occupy all four intensity bands before the streak highlight", () => {
  const daily = [1, 2, 3, 4].map((n) => ({
    period: "2024-01-0" + n,
    totalTokens: n,
    agents: [{ agent: "codex", totalTokens: n }],
  }));
  const sample = report(parseDaily(JSON.stringify({ daily }), period), period);
  const rhythm = scenes.find((s) => s.id === "rhythm");
  if (!sample.insights || !rhythm) throw Error("Missing calendar");
  const frame = rhythm.render(sample, 0.4, viewport);
  const days = frame.slice(8, 12).map((row) => row[13]);
  expect(days.map((cell) => cell?.[1]).join("")).toBe("▪▪▪▪");
  expect(new Set(days.map((cell) => cell?.[0])).size).toBe(4);
  expect(frame[16]?.slice(27, 31)).toEqual(days);
});

test("a partial February reports the two available months and the exact cutoff", () => {
  const period = { year: 2024, end: "2024-02-19" };
  const daily = ["2024-01-01", "2024-02-19", "2024-02-20"].map((date) => ({
    date,
    totalTokens: 7,
    agents: [{ agent: "codex", totalTokens: 7 }],
  }));
  const sample = report(parseDaily(JSON.stringify({ daily }), period), period);
  if (!sample.insights) throw Error("Missing data");
  const evolution = scenes.find((s) => s.id === "evolution");
  if (!evolution) throw Error("Missing evolution");
  const text = evolution
    .render(sample, 0.92, viewport)
    .map((row) => row.map((cell) => cell[1]).join(""))
    .join("\n");
  expect(text).toContain("JAN + FEB accounted for 100.0%");
  expect(text).toContain("JAN accounted for 50.0%");
  expect(text).toContain("THROUGH 2024-02-19");
});

test.each([
  [2026, 365, 65, 11], // Dec 31 is Thursday.
  [2024, 366, 65, 9],
  [2012, 366, 66, 8], // Leap year starting on Sunday spans 54 columns.
] as const)("the %s calendar fills the year without extending usage", (year, length, x, y) => {
  const range = { year, end: year + "-03-01" };
  const sample = report([{ date: range.end, tokens: 10, agents: ["codex"], cache: 1 }], range);
  const scene = scenes.find((s) => s.id === "rhythm");
  if (!scene || !sample.insights) throw Error("Missing calendar");
  expect(sample.json.data).toHaveLength(length - 305);
  expect(sample.json.data.at(-1)?.date).toBe(range.end);
  expect(sample.json).toMatchObject({ days: 1, total: 10, cacheShare: 0.1, streak: { days: 1 } });
  for (const progress of [0, 0.9]) {
    const frame = scene.render(sample, progress, viewport);
    expect(
      frame[6]
        ?.map((c) => c[1])
        .join("")
        .trim()
        .split(/ +/),
    ).toEqual("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" "));
    const cells = frame.slice(8, 15).flatMap((row) => row.slice(13).filter((c) => c[1] !== " "));
    expect(cells).toHaveLength(length);
    expect(cells.filter((c) => c[0] === "future")).toHaveLength(305);
    expect(frame[y]?.[x]).toEqual(["future", "·"]);
    expect(cells.filter((c) => c[1] === "◆")).toHaveLength(progress ? 1 : 0);
  }
});

const cardLines = (sample: ReturnType<typeof report>, rows: number) => {
  if (!sample.insights) throw Error("Expected activity");
  return finalCard(sample, rows).map((row) =>
    row
      .map((cell) => cell[1])
      .join("")
      .trimEnd(),
  );
};

test("the final card gathers the figures and all three finished charts", () => {
  expect(cardLines(stats, 50).join("\n") + "\n").toBe(
    readFileSync(new URL("./golden/card.txt", import.meta.url), "utf8"),
  );
});

test("a partial year with five agents and three achievements fills a 53-row card", () => {
  const cutoff = { year: 2024, end: "2024-12-03" };
  const agents = ["codex", "claude", "amp", "agent-with-a-long-identifier", "pi"].map((agent) => ({
    agent,
    totalTokens: 1,
  }));
  const daily = [
    { period: "2024-01-01", totalTokens: 100_000_000, agents },
    ...Array.from({ length: 64 }, (_, i) => ({
      period: new Date(Date.UTC(2024, 9, 1 + i)).toISOString().slice(0, 10),
      totalTokens: 1_100_000_000,
      agents,
    })),
  ];
  const sample = report(parseDaily(JSON.stringify({ daily }), cutoff), cutoff);
  if (!sample.insights) throw Error("Expected activity");
  const lines = cardLines(sample, 54);
  expect(lines).toHaveLength(53);
  expect(sample.json.highlights).toHaveLength(3);
  sample.json.highlights.forEach((name, i) => expect(lines[48 + i]).toContain(name));
  expect(lines.slice(41, 46).map((line) => line.trim().split(" ")[0])).toEqual([
    "codex",
    "claude",
    "amp",
    "agent-with-a-long-identifier",
    "pi",
  ]);
  expect(lines[24]).toMatch(/longest streak +· future$/);
  const calendar = finalCard(sample, 54).slice(17, 24).flat();
  expect(calendar.filter(([color]) => color === "future")).toHaveLength(28);
  expect(calendar.filter(([, glyph]) => glyph === "◆")).toHaveLength(64);
  expect(lines[52]).toBe(" LOCAL LOGS THROUGH 2024-12-03");
});

test("the final card shows the command when there are no achievements", () => {
  const daily = [
    { period: "2024-02-29", totalTokens: 15, agents: [{ agent: "codex", totalTokens: 15 }] },
  ];
  const sample = report(parseDaily(JSON.stringify({ daily }), period), period);
  expect(sample.json.highlights).toEqual([]);
  const lines = cardLines(sample, 47);
  expect(lines).toHaveLength(46);
  expect(lines[43]?.trim()).toBe("$ npx ccusage-recap --year 2024");
});

test("the last card fits three distinct achievements at 76 columns", () => {
  const daily = Array.from({ length: 64 }, (_, i) => ({
    period: new Date(Date.UTC(2024, 9, 1 + i)).toISOString().slice(0, 10),
    totalTokens: 1_100_000_000,
    agents: [{ agent: "codex", totalTokens: 1_100_000_000 }],
  }));
  daily.unshift({
    period: "2024-01-01",
    totalTokens: 100_000_000,
    agents: [{ agent: "codex", totalTokens: 100_000_000 }],
  });
  const sample = report(parseDaily(JSON.stringify({ daily }), period), period);
  const scene = scenes.find((s) => s.id === "summary");
  if (!scene || !sample.insights) throw Error("No summary");
  const lines = scene.render(sample, 1, viewport).map((row) =>
    row
      .map((c) => c[1])
      .join("")
      .trim()
      .replace(/ +/g, " "),
  );
  expect(lines).toContain("2024 / THE TOKENMAXXER");
  expect(lines.slice(19, 23)).toEqual([
    "ACHIEVEMENTS UNLOCKED",
    "The Token Billionaire 64 days over 1B tokens",
    "Locked In 64 consecutive active days / OCT 01 — DEC 03",
    "The Hockey Stick OCT reached 341.0× the volume of JAN",
  ]);
});

test("growing the terminal keeps complete sections in the final card", () => {
  const agents = Array.from({ length: 7 }, (_, i) => ({ agent: "agent" + i, totalTokens: 1 }));
  const daily = Array.from({ length: 65 }, (_, i) => ({
    period: new Date(Date.UTC(2024, 9, 1 + i)).toISOString().slice(0, 10),
    totalTokens: 1_100_000_000,
    agents,
  }));
  const sample = report(parseDaily(JSON.stringify({ daily }), period), period);
  if (!sample.insights) throw Error("Expected activity");
  expect(sample.json.highlights).toHaveLength(3);
  for (let rows = 25; rows <= 65; rows++) {
    const frame = finalCard(sample, rows);
    expect(frame.length).toBeLessThan(rows);
    expect(frame.every((row) => row.length === 76)).toBe(true);
    const text = frameText(frame);
    expect(text.includes("DAYS WITH RECORDED ACTIVITY")).toBe(rows >= 33);
    expect(text.includes("ACTIVE DAYS BY AGENT")).toBe(rows >= 42);
    expect(text.includes("agent6")).toBe(rows >= 42);
    expect(text.includes("TOKENS BY MONTH")).toBe(rows >= 56);
    for (const name of sample.json.highlights) expect(text).toContain(name);
    expect(text).toContain("LOCAL LOGS THROUGH 2024-12-31");
  }
});

test("the final card retains both active day counts for a 40-character agent", () => {
  const name = "a".repeat(40);
  const sample = report([{ date: "2024-01-01", tokens: 1, agents: [name], cache: null }], period);
  expect(cardLines(sample, 25).join("\n")).toContain(name + " 1/1 day");
});
