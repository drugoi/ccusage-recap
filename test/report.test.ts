import { test } from "vitest";
import assert from "node:assert/strict";
import { report as aggregate } from "../src/report.js";
import { playback } from "../src/playback.js";
import { parseDaily } from "../src/input.js";
function report(daily: unknown, year: number) {
  const period = { year, end: year + "-12-31" };
  return aggregate(parseDaily(JSON.stringify({ daily }), period), period);
}
const row = (period: string, n = 5) => ({
  period,
  totalTokens: n,
  cacheReadTokens: 1,
  agents: [
    { agent: "a", totalTokens: 2 },
    { agent: "b", totalTokens: 3 },
  ],
});
test("empty and other years", () => assert.equal(report([row("2022-01-01")], 2024).json.days, 0));
test("leap day, overlap, gaps, ties", () => {
  const r = report(
    ["2024-03-01", "2024-02-28", "2024-02-29", "2024-03-03"].map((x) => row(x)),
    2024,
  ).json;
  assert.equal(r.days, 4);
  assert.equal(r.total, 20);
  assert.equal(r.multi, 4);
  assert.equal(r.cacheShare, 0.2);
  assert.equal(r.streak?.days, 3);
  assert.equal(r.peak, "2024-02-28");
  assert.equal(r.data.length, 366);
  assert.equal(r.ranking[0]?.[1], 4);
});
test("duplicate dates", () =>
  assert.throws(() => report([row("2024-01-01"), row("2024-01-01")], 2024)));
test("all frames for sparse data", () => {
  const stats = report([row("2024-02-29")], 2024);
  assert.ok(stats.insights);
  const p = playback(stats, { width: 76, height: 25 });
  for (let i = 0; i < 390; i++) {
    const f = p.frame();
    p.advance(1 / 15);
    assert.equal(f.length, 25);
    assert.ok(f.every((r) => r.length === 76));
  }
});

test("the cutoff excludes later activity from totals, cache, awards and scene facts", () => {
  const period = { year: 2024, end: "2024-02-29" };
  const today = { date: period.end, tokens: 5, agents: ["first"], cache: 0 };
  const later = { date: "2024-03-01", tokens: 2e9, agents: ["second"], cache: null };
  const result = aggregate([later, today], period);
  assert.deepEqual(result, aggregate([today], period));
});
