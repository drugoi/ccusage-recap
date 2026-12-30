import { playback } from "../src/playback.js";
import { expect, test } from "vitest";
import { viewport, type Frame } from "../src/frame.js";
import { report } from "../src/report.js";
import { scenes } from "../src/scenes.js";

const companions = scenes.find((s) => s.id === "companions");
if (!companions) throw Error("Missing Your Companions");
const text = (frame: Frame) =>
  frame.map((row) => row.map(([, glyph]) => glyph).join("")).join("\n");
const longest = "a".repeat(40);
function recap(count: number) {
  const end = "2024-01-03";
  const agents = Array.from({ length: count }, (_, i) => (i === 5 ? longest : "agent-" + (i + 1)));
  const sample = report(
    [
      { date: "2024-01-02", tokens: 1, agents: ["agent-1"], cache: 0 },
      { date: end, tokens: count, agents, cache: 0 },
    ],
    { year: 2024, end },
  );
  if (!sample.insights) throw Error("Expected activity");
  return sample;
}

test("a settled ranking changes page at each exact boundary, even rendering backwards", () => {
  const sample = recap(21);
  const render = (t: number) => companions.render(sample, t / 10.8, viewport);
  const last = render(9.12);
  expect(text(last)).toContain("PAGE 5/5");
  expect(text(last)).toContain("agent-21");
  for (const [i, start] of [4.62, 6.12, 7.62, 9.12].entries()) {
    expect(text(render(start - 0.001))).toContain("PAGE " + (i + 1) + "/5");
    expect(text(render(start))).toContain("PAGE " + (i + 2) + "/5");
  }
  expect(render(9.12)).toEqual(last);
});

test.each([
  [1, 4.8],
  [5, 4.8],
  [6, 6.3],
  [10, 6.3],
  [11, 7.8],
  [21, 10.8],
] as const)(
  "%i agents get a 3.12s reveal, a full hold on each page and a single wipe",
  (count, seconds) => {
    const sample = recap(count);
    expect(companions.duration(sample)).toBe(seconds);
    const render = (t: number) => text(companions.render(sample, t / seconds, viewport));
    const empty = render(0);
    expect(empty).toContain("THROUGH JAN 01");
    expect(empty).not.toMatch(/PAGE|agent-1/);
    const early = render(3.119);
    expect(early).toContain("THROUGH JAN 02");
    expect(early).toMatch(/agent-1 .* 1 *$/m);
    expect(early).toContain("0 days with more than one agent");
    expect(early).not.toMatch(/PAGE|agent-2/);
    expect(render(3.12)).toContain("THROUGH JAN 03");
    const final = render(seconds - 0.181);
    expect(final).toContain(count === 6 ? longest : "agent-" + count);
    expect(final).toContain(count === 1 ? "0 days with" : "1 day with");
    expect(render(seconds - 0.09)).not.toContain("THROUGH JAN 03");
  },
);

test("the longest identifier and final leader set stable bar geometry across pages", () => {
  const sample = recap(6);
  const render = (t: number) => companions.render(sample, t / 6.3, viewport);
  const early = render(2);
  const first = render(4);
  const second = render(5);
  expect(text(second)).toContain(longest + " " + "█".repeat(9) + "▌");
  expect(second).toHaveLength(25);
  expect(second.every((row) => row.length === 76)).toBe(true);
  expect(early[7]?.slice(45)).toEqual(first[15]?.slice(45));
  expect(first[9]?.slice(45)).toEqual(second[7]?.slice(45));
  expect(first[7]?.[45]).toEqual(["mint", "█"]);
  expect(second[7]?.[45]).toEqual(["orange", "█"]);
  expect(text(first).indexOf("agent-2")).toBeLessThan(text(first).indexOf("agent-3"));
});

test("pause holds page two, scene arrows reset the clock, and delayed ticks skip missed pages", () => {
  const player = playback(recap(21), viewport);
  for (let i = 0; i < 3; i++) player.control("next");
  const start = player.frame();
  player.advance(5);
  const second = player.frame();
  expect(text(second)).toContain("PAGE 2/5");
  player.control("pause");
  player.advance(120);
  expect(player.frame()).toEqual(second);
  player.control("next");
  expect(text(player.frame())).toContain("YOUR PERSONALITY");
  player.control("previous");
  expect(player.frame()).toEqual(start);
  player.control("pause");
  player.advance(9.5);
  expect(text(player.frame())).toContain("PAGE 5/5");
  player.advance(1.31);
  expect(text(player.frame())).toContain("YOUR PERSONALITY");
});
