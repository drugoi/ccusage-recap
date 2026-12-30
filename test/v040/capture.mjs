// Offline capture from the published archive only. Never import the working tree's runtime.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { cutoffs, exports2024, leap, period, sceneFacts } from "./examples.ts";

const archive = readFileSync(process.argv[2]);
if (
  createHash("sha512").update(archive).digest("base64") !==
  "CqG6ksyexSPcgQFBIaOj6qCiodJ2wfuQejrsdFqTFAuWiaZ8RSUNwtOTigPy4V/jwhi+UxFPEkHdtDCU5Qpb5A=="
)
  throw Error("Expected the published ccusage-recap@0.4.0 archive");

const save = (name, value) => writeFileSync(new URL(name, import.meta.url), value);
const cwd = mkdtempSync(join(tmpdir(), "recap-040-"));
try {
  execFileSync("tar", ["-xzf", "-"], { cwd, input: archive });
  for (const [name, daily] of Object.entries(exports2024)) {
    const run = (mode) =>
      execFileSync(process.execPath, ["package/dist/cli.js", "--stdin", "--year", "2024", mode], {
        cwd,
        env: { HOME: cwd, TZ: "UTC" },
        encoding: "utf8",
        input: JSON.stringify({ daily }),
      });
    save(name + ".txt", run("--static"));
    const json = JSON.parse(run("--json"));
    json.data = json.data.filter((day) => day.tokens);
    save(name + ".json", JSON.stringify(json, null, 2) + "\n");
  }
  const { report } = await import(pathToFileURL(join(cwd, "package/dist/report.js")));
  save("scenes.json", JSON.stringify(sceneFacts(report(leap, period).insights), null, 2) + "\n");
  const awards = {};
  for (const [end, rows] of Object.entries(cutoffs)) {
    const { json, insights } = report(rows, { year: 2024, end });
    awards[end] = {
      personality: json.personality,
      achievements: json.achievements,
      highlights: json.highlights,
      recent: insights.recent,
    };
  }
  save("cutoffs.json", JSON.stringify(awards, null, 2) + "\n");
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
