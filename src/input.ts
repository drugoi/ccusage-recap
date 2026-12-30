import { buffer } from "node:stream/consumers";
import { scan, Interrupted } from "./scan/index.js";
import type { Period, DailyRecord } from "./report.js";
export class InputError extends Error {}

export async function readDaily(stdin: boolean, period: Period) {
  const raw = stdin ? (await buffer(process.stdin)).toString("utf8") : await localDaily(period);
  return parseDaily(raw, period);
}

async function localDaily(period: Period) {
  try {
    return await scan(period);
  } catch (error) {
    if (error instanceof Interrupted) throw error;
    throw new InputError(
      "ccusage failed. Reinstall ccusage-recap with optional dependencies or use --stdin.",
    );
  }
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function list(value: unknown): value is unknown[] {
  return Array.isArray(value);
}
function count(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function activeAgents(value: unknown): string[] {
  if (!list(value)) throw new InputError("Use ccusage daily --by-agent --json");
  const names = new Set<string>();
  for (const item of value) {
    if (!record(item)) throw new InputError("Invalid agent entry");
    if (item.totalTokens == null) continue;
    if (!count(item.totalTokens)) throw new InputError("Invalid agent token count");
    if (!item.totalTokens) continue;
    if (typeof item.agent !== "string" || !/^[a-z0-9_-]{1,40}$/i.test(item.agent))
      throw new InputError("Invalid agent name");
    names.add(item.agent);
  }
  if (!names.size) throw new InputError("Use ccusage daily --by-agent --json with active agents");
  return [...names];
}

export function parseDaily(raw: string, { year, end }: Period): DailyRecord[] {
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    throw new InputError("Expected one JSON document from ccusage daily --by-agent --json");
  }
  if (!record(input) || !list(input.daily)) throw new InputError("Expected a daily array");
  const records: DailyRecord[] = [];
  let total = 0;
  const seen = new Set<string>();
  for (const row of input.daily) {
    if (!record(row)) throw new InputError("Expected daily rows with ISO dates and token counts");
    const { period, date = period, totalTokens: n, agents, cacheReadTokens: c } = row;
    if (typeof date !== "string" || !/^\d{4}-\d\d-\d\d$/.test(date) || !count(n))
      throw new InputError("Expected daily rows with ISO dates and token counts");

    const stamp = Date.parse(date);
    if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== date)
      throw new InputError("Invalid calendar day. Use YYYY-MM-DD");
    if (!date.startsWith(year + "-") || date > end) continue;
    if (seen.has(date)) throw new InputError("Remove duplicate calendar days");
    seen.add(date);
    if (c != null && (!count(c) || c > n))
      throw new InputError("Expected cache reads from zero through the daily token count");
    total += n;
    if (!Number.isSafeInteger(total))
      throw new InputError("Yearly token count exceeds the safe integer limit");
    if (n) records.push({ date, tokens: n, agents: activeAgents(agents), cache: c ?? null });
  }
  return records;
}
