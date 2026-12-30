import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function syntheticHome(env: NodeJS.ProcessEnv, cwd: string) {
  const HOME = mkdtempSync(join(cwd, "terminal-"));
  const home = join(HOME, ".codex");
  const sessions = join(home, "sessions/2024/02/29");
  mkdirSync(sessions, { recursive: true });
  const timestamp = "2024-02-29T12:00:00Z";
  const events = [
    { type: "session_meta", payload: { id: "synthetic" } },
    { type: "turn_context", payload: { model: "gpt-5" } },
    {
      type: "event_msg",
      payload: {
        type: "token_count",
        info: {
          last_token_usage: {
            input_tokens: 10,
            cached_input_tokens: 2,
            output_tokens: 5,
            total_tokens: 15,
          },
        },
      },
    },
  ];
  writeFileSync(
    join(sessions, "rollout-2024-02-29-synthetic.jsonl"),
    events.map((event) => JSON.stringify({ timestamp, ...event })).join("\n") + "\n",
  );
  return { ...env, HOME, CODEX_HOME: home };
}

export function plainTerminal(cwd: string, env: NodeJS.ProcessEnv, command: string) {
  return execFileSync(
    "python3",
    [
      "-c",
      "import os, pty, sys; sys.exit(os.waitstatus_to_exitcode(pty.spawn(sys.argv[1:])))",
      "sh",
      "-c",
      command,
    ],
    { cwd, env, encoding: "utf8", timeout: 6000 },
  );
}

// Bridge PTY keys, signals and window changes. Run a shell in the same terminal
// after the executable exits, preserving the exact mode left by the command.
const bridge = String.raw`
import fcntl, os, pty, select, signal, struct, subprocess, sys, termios

master, slave = pty.openpty()
def resize(rows, cols):
    fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))

resize(int(sys.argv[1]), 76)
before = termios.tcgetattr(slave)
tty = dict(stdin=slave, stdout=slave, stderr=slave)
with subprocess.Popen(sys.argv[3:], **tty) as child:
    while child.poll() is None:
        ready, _, _ = select.select([master, 0], [], [], 0.1)
        if master in ready:
            os.write(1, os.read(master, 65536))
        if 0 in ready:
            data = os.read(0, 256)
            if data == b"resize" or data.startswith(b"rows="):
                if data == b"resize":
                    resize(25, 75)
                else:
                    resize(int(data[5:]), 76)
                child.send_signal(signal.SIGWINCH)
            elif data in (b"SIGINT", b"SIGTERM", b"SIGHUP", b"SIGQUIT"):
                child.send_signal(getattr(signal, data.decode()))
            else:
                os.write(master, data)
    if child.returncode != int(sys.argv[2]):
        sys.exit("Unexpected CLI status " + str(child.returncode))
if termios.tcgetattr(slave) != before:
    sys.exit("terminal mode changed")
os.write(master, b"shell-ok\n")
subprocess.run(["sh", "-c", 'read reply && echo "received:$reply"'], **tty, timeout=3, check=True)
while select.select([master], [], [], 0.1)[0]:
    os.write(1, os.read(master, 65536))
`;

export function interactive(
  cwd: string,
  env: NodeJS.ProcessEnv,
  bin: string,
  steps: [visible: string, input: string, delaySeconds?: number][],
  {
    rows = 25,
    timeout = steps.length !== 1 ? 45000 : 6000,
    expectedStatus = 0,
  }: { rows?: number; timeout?: number; expectedStatus?: number } = {},
) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(
      "python3",
      ["-c", bridge, String(rows), String(expectedStatus), bin, "--year", "2024"],
      {
        cwd,
        env,
        timeout,
      },
    );
    let text = "",
      offset = 0;
    let pending: NodeJS.Timeout | undefined;
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      text += chunk;
      const step = steps[0];
      if (!pending && step && text.indexOf(step[0], offset) >= 0) {
        pending = setTimeout(
          () => {
            offset = text.length;
            child.stdin.write(step[1]);
            steps.shift();
            pending = undefined;
          },
          (step[2] ?? 0) * 1000,
        );
      }
    });
    child.stderr.on("data", (chunk) => {
      text += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(pending);
      if (code === 0 && !steps.length) resolve(text);
      else
        reject(
          Error(
            "Exit " + code + " waiting for " + (steps[0]?.[0] ?? "shell") + "\n" + text.slice(-500),
          ),
        );
    });
  });
}

// Track terminal state across the full stream, independently of write boundaries.
export function terminalState(output: string) {
  let visible = true,
    colored = false;
  for (const sequence of output.split("\x1b[").slice(1)) {
    const [, params, op] = /^([?;\d]*)([hlm])/.exec(sequence) ?? [];
    if (params === "?25") visible = op === "h";
    if (op === "m") colored = !["", "0", "39"].includes(params ?? "");
  }
  return { visible, colored };
}
