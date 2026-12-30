import { EventEmitter, once } from "node:events";
import { PassThrough } from "node:stream";
import { expect, test, vi } from "vitest";
import { scan } from "../src/scan/index.js";

const period = { year: 2024, end: "2024-12-31" };

function scanner() {
  const signals = new EventEmitter();
  const child = Object.assign(new EventEmitter(), { stdout: new PassThrough() });
  const stop = vi.fn();
  const ready = once(child, "started");
  const result = scan(
    period,
    async () => () => {
      child.emit("started");
      return { child, stop };
    },
    signals,
  );
  return { signals, child, stop, result, ready };
}

test("stops one byte beyond 128 MiB, preserving overflow through repeated signals", async () => {
  const { signals, child, stop, result, ready } = scanner();
  await ready;
  // Reuse the same 1 MiB block so this never allocates a full report.
  const block = Buffer.alloc(1024 * 1024);
  for (let i = 0; i < 128; i++) child.stdout.write(block);
  expect(stop).not.toHaveBeenCalled();
  child.stdout.write("x");
  expect(stop).toHaveBeenCalledTimes(1);
  signals.emit("SIGINT", "SIGINT");
  signals.emit("SIGTERM", "SIGTERM");
  child.emit("close", null);
  await expect(result).rejects.toMatchObject({ kind: "output-limit" });
  expect(stop).toHaveBeenCalledTimes(1);
  expect(child.stdout.destroyed).toBe(true);
  expect(signals.eventNames()).toEqual([]);
});

test("decodes split UTF-8 and releases scan listeners", async () => {
  const { signals, child, stop, result, ready } = scanner();
  await ready;
  child.stdout.write(Buffer.from([0xc3]));
  child.stdout.end(Buffer.from([0xa9]));
  await once(child.stdout, "close");
  child.emit("close", 0);
  await expect(result).resolves.toBe("é");
  expect(stop).not.toHaveBeenCalled();
  expect(signals.eventNames()).toEqual([]);
  expect(child.stdout.listenerCount("data")).toBe(0);
});

test.each(["unavailable", "spawn-failed"] as const)(
  "classifies %s without leaking private data",
  async (kind) => {
    const signals = new EventEmitter();
    const fail = (): never => {
      throw new Error("secret path");
    };
    const result = scan(period, async () => (kind === "unavailable" ? fail() : fail), signals);
    await expect(result).rejects.toMatchObject({ kind, message: kind });
    expect(signals.eventNames()).toEqual([]);
  },
);

test("classifies asynchronous spawn failures", async () => {
  const { signals, child, result, ready } = scanner();
  await ready;
  child.emit("error", new Error("secret"));
  child.emit("close", -1);
  await expect(result).rejects.toMatchObject({ kind: "spawn-failed" });
  expect(signals.eventNames()).toEqual([]);
  expect(child.stdout.destroyed).toBe(true);
});

test("a broken scanner pipe stops the scanner and hides diagnostics", async () => {
  const { signals, child, stop, result, ready } = scanner();
  await ready;
  child.stdout.emit("error", new Error("private"));
  child.emit("close", 1);
  await expect(result).rejects.toMatchObject({ kind: "scan-failed", message: "scan-failed" });
  expect(stop).toHaveBeenCalledTimes(1);
  expect(signals.eventNames()).toEqual([]);
});

test("cancelling a delayed resolver prevents any later launch", async () => {
  const signals = new EventEmitter();
  const launch = vi.fn();
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const result = scan(
    period,
    async () => {
      await pending;
      return launch;
    },
    signals,
  );
  signals.emit("SIGQUIT", "SIGQUIT");
  await expect(result).rejects.toMatchObject({ kind: "interrupted", status: 131 });
  expect(signals.eventNames()).toEqual([]);
  finish();
  await new Promise<void>((resolve) => setImmediate(resolve));
  expect(launch).not.toHaveBeenCalled();
});

test("the first signal owns cancellation through cleanup", async () => {
  const { signals, child, stop, result, ready } = scanner();
  await ready;
  signals.emit("SIGHUP", "SIGHUP");
  signals.emit("SIGTERM", "SIGTERM");
  expect(stop).toHaveBeenCalledTimes(1);
  expect(child.stdout.destroyed).toBe(true);
  child.emit("close", null);
  await expect(result).rejects.toMatchObject({ kind: "interrupted", status: 129 });
  expect(signals.eventNames()).toEqual([]);
});
