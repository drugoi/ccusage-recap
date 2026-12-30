import { spawn } from "node:child_process";

export function posix(launcher: string, argv: string[]) {
  return () => {
    const child = spawn(process.execPath, [launcher, ...argv], {
      detached: true,
      stdio: ["ignore", "pipe", "ignore"],
    });
    function stop() {
      if (!child.pid) return;
      try {
        // The group can outlive its leader while a descendant holds stdout open.
        process.kill(-child.pid, "SIGKILL");
      } catch {
        // The group may already have exited.
      }
    }
    return { child, stop };
  };
}
