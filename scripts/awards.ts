import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";

const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || args[0] !== "--check"))
  throw Error("Usage: pnpm docs:awards [--check]");

// Read the current TypeScript catalog even when dist is absent or stale.
// NodeNext imports in src use the compiled .js extension.
const source = new URL("../src/", import.meta.url).href;
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (
      (context.parentURL === import.meta.url || context.parentURL?.startsWith(source)) &&
      specifier.startsWith(".") &&
      specifier.endsWith(".js")
    )
      return next(specifier.slice(0, -3) + ".ts", context);
    return next(specifier, context);
  },
});
const { priority, rules } = await import("../src/awards/catalog.js");
hook.deregister();

function cell(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/[\\|`*_~[\]]/g, (ch) => "&#" + ch.charCodeAt(0) + ";")
    .replace(/\r\n?|\n/g, "<br>");
}

type Row = [string, string];
function table(label: string, rows: Row[]) {
  const header: Row = [label, "Recorded activity"];
  const width = (i: 0 | 1) => Math.max(header[i].length, ...rows.map((row) => row[i].length));
  const left = width(0),
    right = width(1);
  const separator: Row = ["-".repeat(left), "-".repeat(right)];
  return [header, separator, ...rows]
    .map(([a, b]) => `| ${a.padEnd(left)} | ${b.padEnd(right)} |`)
    .join("\n");
}

const titles: Row[] = [],
  badges: Row[] = [];
for (const id of priority) {
  const rule = rules[id];
  (rule.personality ? titles : badges).push([cell(rule.name), cell(rule.description)]);
}
titles.push(["Year in Code", "Fallback for all other active histories"]);
// A predicate edit needs a description review even when the visible text is unchanged.
const conditions = priority.map((id) => {
  const { category, matches } = rules[id];
  return [category, matches.toString().replaceAll("\r\n", "\n")];
});
const digest = createHash("sha256").update(JSON.stringify(conditions)).digest("hex");
const reference = [
  `<!-- Award conditions: ${digest} -->`,
  table("Title", titles),
  "Leader changes require a unique leader by active days in each period. Cache awards require cache counts on all active days. Weekends are Saturday and Sunday.",
  table("Achievement only", badges),
].join("\n\n");

const file = new URL("../README.md", import.meta.url);
const original = readFileSync(file, "utf8");
const start = "<!-- awards:start -->",
  end = "<!-- awards:end -->";
const from = original.indexOf(start),
  to = original.indexOf(end);
if (
  from < 0 ||
  to < from ||
  original.lastIndexOf(start) !== from ||
  original.lastIndexOf(end) !== to
)
  throw Error("Restore the README award markers before running pnpm docs:awards.");
const eol = original.startsWith("\r\n", from + start.length) ? "\r\n" : "\n";
const block = ("\n\n" + reference + "\n\n").replaceAll("\n", eol);
const next = original.slice(0, from + start.length) + block + original.slice(to);
if (next !== original) {
  if (args[0] === "--check") {
    console.error(
      "README award reference is stale. Review rule descriptions and run pnpm docs:awards.",
    );
    process.exitCode = 1;
  } else writeFileSync(file, next);
}
