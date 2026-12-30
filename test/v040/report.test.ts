import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { report } from "../../src/report.js";
import { awardFacts, cutoffs, leap, period, sceneFacts } from "./examples.js";

test.each(Object.entries(cutoffs))("v0.4.0 awards through %s", (end, rows) => {
  const expected = JSON.parse(readFileSync(new URL("./cutoffs.json", import.meta.url), "utf8"));
  expect(awardFacts(report(rows, { year: 2024, end }))).toStrictEqual(expected[end]);
});

test("v0.4.0 scene facts around leap day and the reporting cutoff", () => {
  const { insights } = report(leap, period);
  expect.assert(insights);
  const expected = JSON.parse(readFileSync(new URL("./scenes.json", import.meta.url), "utf8"));
  expect(sceneFacts(insights)).toStrictEqual(expected);
});
