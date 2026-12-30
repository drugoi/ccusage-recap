import { once, type EventEmitter } from "node:events";
import { createRequire } from "node:module";
import type { Readable } from "node:stream";
import type { Period } from "../report.js";
import { posix } from "./posix.js";
import { windows } from "./windows.js";

type Failure = "unavailable" | "spawn-failed" | "scan-failed" | "output-limit" | "interrupted";
export class ScanError extends Error {
  constructor(readonly kind: Failure) {
    super(kind);
  }
}
export class Interrupted extends ScanError {
  constructor(readonly status: number) {
    super("interrupted");
  }
}
const statuses = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129, SIGQUIT: 131, SIGBREAK: 149 };

type Launch = () => { child: EventEmitter & { stdout: Readable }; stop(): void };

async function prepare({ year, end }: Period): Promise<Launch> {
  const launcher = createRequire(import.meta.url).resolve("ccusage/src/cli.js");
  const argv = [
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
  ];
  return process.platform === "win32" ? windows(launcher, argv) : posix(launcher, argv);
}

export async function scan(period: Period, resolve = prepare, signals: EventEmitter = process) {
  const controller = new AbortController();
  const { signal } = controller;
  const cancel = (name: keyof typeof statuses) => controller.abort(new Interrupted(statuses[name]));
  for (const name of Object.keys(statuses)) signals.on(name, cancel);
  let failure: Failure = "unavailable";
  try {
    const cancelled = new Promise<never>((_, reject) => {
      signal.onabort = () => reject(signal.reason);
    });
    const launch = await Promise.race([cancelled, resolve(period)]);
    signal.throwIfAborted();
    failure = "spawn-failed";
    return await collect(launch(), controller);
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof ScanError) throw error;
    throw new ScanError(failure);
  } finally {
    signal.onabort = null;
    for (const name of Object.keys(statuses)) signals.off(name, cancel);
  }
}

async function collect({ child, stop }: ReturnType<Launch>, controller: AbortController) {
  const { signal } = controller;
  const { stdout } = child;
  signal.onabort = () => {
    stop();
    // Don't wait for a descendant's copy of the pipe to close.
    stdout.destroy();
  };
  const chunks: Buffer[] = [];
  let size = 0;
  const append = (chunk: Buffer) => {
    size += chunk.length;
    if (size > 128 * 1024 * 1024) controller.abort(new ScanError("output-limit"));
    else chunks.push(chunk);
  };
  const brokenPipe = () => controller.abort(new ScanError("scan-failed"));
  stdout.on("error", brokenPipe);
  stdout.on("data", append);
  try {
    const [code] = await once(child, "close");
    signal.throwIfAborted();
    if (code !== 0) throw new ScanError("scan-failed");
    return Buffer.concat(chunks).toString();
  } finally {
    stdout.off("data", append);
    stdout.off("error", brokenPipe);
    if (!stdout.destroyed) stdout.destroy();
  }
}
