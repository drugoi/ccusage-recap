import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { cliExamples } from "./examples.js";

export function compatibilityCases(bin: string, cwd: string, env: NodeJS.ProcessEnv) {
  test.each(cliExamples)("v0.4.0 installed output for $name", ({ name, args, input }) => {
    const fixture = (extension: string) =>
      readFileSync(new URL(name + extension, import.meta.url), "utf8");
    const run = (mode: string) =>
      execFileSync(bin, [...args, mode], {
        cwd,
        env,
        encoding: "utf8",
        input,
      });
    expect(run("--static")).toBe(fixture(".txt"));
    const actual = JSON.parse(run("--json"));
    const expected = JSON.parse(fixture(".json"));
    // Restore omitted quiet dates so a shifted, missing or malformed day still fails.
    const active = new Map(expected.data.map((day: { date: string }) => [day.date, day]));
    expected.data = Array.from({ length: 366 }, (_, index) => {
      const date = new Date(Date.UTC(2024, 0, index + 1)).toISOString().slice(0, 10);
      return active.get(date) ?? { date, tokens: 0, agents: [] };
    });
    expect(actual).toStrictEqual(expected);
  });
}
