import { createRequire } from "node:module";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { isAbsolute, join } from "node:path";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";

import type { Period, DailyRecord } from "./report.js";
export class InputError extends Error {}
export class Interrupted extends Error {
  constructor(readonly status: number) {
    super();
  }
}

const maxBuffer = 128 * 1024 * 1024;

function stopScan(child: ChildProcess) {
  if (!child.pid) return;
  // On Windows the child is the scanner itself. Never target a stale PID.
  if (process.platform === "win32") {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const taskkill = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe");
    spawnSync(taskkill, ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    child.kill();
  } else {
    try {
      // The group can outlive its leader while a descendant holds stdout open.
      process.kill(-child.pid, "SIGKILL");
    } catch {
      // The process group may have already exited.
    }
  }
}

export async function readDaily(stdin: boolean, period: Period) {
  return parseDaily(stdin ? readFileSync(0, "utf8") : await localDaily(period), period);
}

async function scanCommand(argv: string[]) {
  const launcher = createRequire(import.meta.url).resolve("ccusage/src/cli.js");
  if (process.platform !== "win32") return { command: process.execPath, args: [launcher, ...argv] };

  // Let the pinned ccusage launcher select its binary, but own the scanner
  // process directly so cancellation never depends on a surviving wrapper.
  const { resolveCliRuntime } = await import(pathToFileURL(launcher).href);
  const runtime: unknown = resolveCliRuntime({ argv });
  if (
    !record(runtime) ||
    typeof runtime.command !== "string" ||
    !isAbsolute(runtime.command) ||
    !Array.isArray(runtime.args) ||
    !runtime.args.every((arg) => typeof arg === "string")
  )
    throw new Error("Could not resolve the ccusage scanner");
  return { command: runtime.command, args: runtime.args };
}

async function localDaily({ year, end }: Period) {
  try {
    const { command, args } = await scanCommand([
      "daily",
      "--by-agent",
      "--offline",
      "--no-cost",
      "--json",
      "--since",
      year + "-01-01",
      "--until",
      end,
      "--timezone",
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    ]);
    const child = spawn(command, args, {
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const signals = ["SIGINT", "SIGTERM", "SIGHUP", "SIGQUIT", "SIGBREAK"] as const;
    let interrupted: Interrupted | undefined;
    let stopping = false;
    const stop = () => {
      if (stopping) return;
      stopping = true;
      stopScan(child);
      // Cancellation must not wait for an inherited pipe to reach EOF.
      child.stdout.destroy();
    };
    const cancel = (signal: (typeof signals)[number]) => {
      interrupted ??= new Interrupted(
        { SIGINT: 130, SIGTERM: 143, SIGHUP: 129, SIGQUIT: 131, SIGBREAK: 149 }[signal],
      );
      stop();
    };
    for (const signal of signals) process.on(signal, cancel);
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      child.stdout.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > maxBuffer) stop();
        else chunks.push(chunk);
      });
      const [code] = await once(child, "close");
      if (interrupted) throw interrupted;
      if (code !== 0 || size > maxBuffer) throw new Error();
      return Buffer.concat(chunks).toString();
    } finally {
      for (const signal of signals) process.off(signal, cancel);
    }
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
