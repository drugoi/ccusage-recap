#!/usr/bin/env node
import { parseArgs } from "node:util";
import { InputError, Interrupted, readDaily } from "./input.js";
import { report } from "./report.js";
import { plain } from "./format.js";
import { play } from "./playback.js";
import { canAnimate, showScan, terminal } from "./terminal.js";
try {
  const { values: o } = parseArgs({
    options: {
      year: { type: "string" },
      json: { type: "boolean" },
      static: { type: "boolean" },
      stdin: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (o.help) {
    console.log(
      "ccusage-recap [--year YYYY] [--json | --static] [--stdin]\nReads local ccusage data offline. Use --stdin for daily --by-agent --json.",
    );
    process.exit(0);
  }
  const now = new Date(),
    year = Number(o.year ?? now.getFullYear());
  if (!Number.isInteger(year) || year < 1000 || year > 9999 || (o.year && String(year) !== o.year))
    throw new InputError("Expected --year YYYY (1000–9999)");
  const end =
    year === now.getFullYear() ? new Intl.DateTimeFormat("sv-SE").format(now) : year + "-12-31";

  const period = { year, end };
  const stop = !o.json && !o.static && !o.stdin && canAnimate() ? showScan() : undefined;
  const records = await readDaily(Boolean(o.stdin), period).finally(stop);
  const stats = report(records, period);
  if (o.json) console.log(JSON.stringify(stats.json, null, 2));
  else if (!stats.insights) console.log("No recorded usage in " + year);
  else if (o.static || o.stdin || !canAnimate()) console.log(plain(stats));
  else play(stats, terminal);
} catch (e) {
  if (e instanceof Interrupted) process.exit(e.status);
  const message =
    e instanceof InputError
      ? e.message
      : e instanceof TypeError && "code" in e && String(e.code).startsWith("ERR_PARSE_ARGS")
        ? "Invalid options. Use --year YYYY or see --help."
        : "Could not generate recap. Check input and try again.";
  console.error("ccusage-recap: " + message);
  process.exitCode = 1;
}
