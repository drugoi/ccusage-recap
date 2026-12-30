import { spawn, spawnSync } from "node:child_process";
import { isAbsolute, join } from "node:path";
import { pathToFileURL } from "node:url";

export async function windows(launcher: string, argv: string[]) {
  // Let the pinned launcher select its binary, but own the scanner directly.
  const { resolveCliRuntime } = await import(pathToFileURL(launcher).href);
  const runtime: unknown = resolveCliRuntime({ argv });
  if (!runtime || typeof runtime !== "object" || !("command" in runtime) || !("args" in runtime))
    throw new Error();
  const { command, args } = runtime;
  if (
    typeof command !== "string" ||
    !isAbsolute(command) ||
    !Array.isArray(args) ||
    !args.every((arg) => typeof arg === "string")
  )
    throw new Error();

  return () => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "ignore"] });
    function stop() {
      if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
      const taskkill = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe");
      spawnSync(taskkill, ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
      child.kill();
    }
    return { child, stop };
  };
}
