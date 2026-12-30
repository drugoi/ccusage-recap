import { analyticsCases } from "./analytics-cases.js";
import { stripVTControlCharacters } from "node:util";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { text } from "node:stream/consumers";
import { setTimeout as delay } from "node:timers/promises";
import {
  copyFileSync,
  existsSync,
  renameSync,
  readdirSync,
  symlinkSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, sep } from "node:path";
import { onTestFinished, test, expect, afterAll, beforeAll } from "vitest";
import { titleCases } from "./title-cases.js";
import { compatibilityCases } from "./v040/installed.js";

import { syntheticHome, plainTerminal, interactive, terminalState } from "./terminal.js";

const cwd = mkdtempSync(join(tmpdir(), "recap-install-"));
const bin = join(cwd, "node_modules/.bin/ccusage-recap");
const fixture = (name: string) =>
  readFileSync(new URL("./fixtures/" + name, import.meta.url), "utf8");
const env = {
  HOME: cwd,
  CODEX_HOME: join(cwd, ".codex"),
  TZ: "UTC",
  TERM: "xterm-256color",
  PATH: dirname(process.env.RECAP_NODE || process.execPath) + ":" + process.env.PATH,
};
function runNpm(args: string[], directory: string) {
  // npm.cmd cannot be launched by execFileSync without a shell.
  const windows = process.platform === "win32";
  const npm = windows ? process.execPath : "npm";
  const prefix = windows
    ? [join(dirname(process.execPath), "node_modules/npm/bin/npm-cli.js")]
    : [];
  return execFileSync(npm, [...prefix, ...args], { cwd: directory, encoding: "utf8" });
}

function pack(directory: string, destination: string) {
  const archive = runNpm(["pack", "--silent", "--pack-destination", destination], directory)
    .trim()
    .split("\n")
    .pop();
  if (!archive) throw Error("No packed archive");
  return join(destination, archive);
}

beforeAll(() => {
  const archive = pack(process.cwd(), cwd);
  runNpm(["install", "--ignore-scripts", "--no-audit", "--no-fund", archive], cwd);
}, 60000);
afterAll(() => rmSync(cwd, { recursive: true, force: true }));
analyticsCases(bin, cwd, env.PATH);
titleCases(bin, cwd, env);
compatibilityCases(bin, cwd, env);
test("the installed command matches the 2024 reference recap", () => {
  const run = (...args: string[]) =>
    spawnSync(bin, args, { input: fixture("daily.json"), cwd, env, encoding: "utf8" });
  const args = ["--stdin", "--year", "2024"];
  const help = run("--help");
  expect(help.status).toBe(0);
  expect(help.stdout).toContain("ccusage-recap [--year YYYY]");
  const result = run(...args, "--static");
  expect(result.status).toBe(0);
  expect(result.stdout).toBe(fixture("recap.txt"));
  const json = run(...args, "--json");
  expect(json.status).toBe(0);
  const actual: unknown = JSON.parse(json.stdout);
  const expected: unknown = JSON.parse(fixture("recap.json"));
  if (!actual || typeof actual !== "object" || !("data" in actual) || !Array.isArray(actual.data))
    throw Error("Missing calendar");
  const calendar: unknown[] = actual.data;
  expect(calendar).toHaveLength(366);
  const active = calendar.filter((day) => {
    if (!day || typeof day !== "object" || !("tokens" in day) || typeof day.tokens !== "number")
      throw Error("Invalid calendar day");
    return day.tokens > 0;
  });
  expect({ ...actual, data: active }).toEqual(expected);
  expect(run("--year", "bad").status).toBe(1);
});

const ptyTest = test.skipIf(!["linux", "darwin"].includes(process.platform));
ptyTest(
  "prints plain text immediately without interaction or motion",
  () => {
    // Keep the real installed launcher, but make every opt-out outlast the loading delay.
    const launcher = readFileSync(join(cwd, "node_modules/ccusage/src/cli.js"), "utf8");
    scanLauncher(
      "await new Promise(resolve => setTimeout(resolve, 450));\n" + launcher.replace(/^#!.*/, ""),
    );
    const local = syntheticHome(env, cwd);
    const command = "./node_modules/.bin/ccusage-recap --year 2024";
    for (const [flags, size, extra] of [
      ["--static", "25 cols 76", {}],
      ["< /dev/null", "25 cols 76", {}],
      ["| cat", "25 cols 76", {}],
      ["", "25 cols 75", {}],
      ["", "24 cols 76", {}],
      ["", "25 cols 76", { CI: "1" }],
      ["", "25 cols 76", { TERM: "dumb" }],
      ["", "25 cols 76", { NO_COLOR: "" }],
      ["", "25 cols 76", { NO_MOTION: "" }],
    ] as const) {
      const output = plainTerminal(
        cwd,
        { ...local, ...extra },
        `stty rows ${size} && ${command} ${flags}`,
      );
      expect(output).toContain("Tokens  15");
      expect(output).toMatch(/codex on 1 of 1 active day$/m);
      expect(output).not.toContain("\x1b");
    }
    for (const flags of ["--json", "--static --json"]) {
      const json = plainTerminal(cwd, local, `stty rows 25 cols 76 && ${command} ${flags}`);
      expect(JSON.parse(json)).toMatchObject({ total: 15 });
    }
  },
  30000,
);

function expectRestored(output: string) {
  expect(output).toMatch(/shell-ok\s+received:shell-ok/);
  expect(terminalState(output)).toEqual({ visible: true, colored: false });
}
ptyTest.each(["Q", "\x03", "SIGINT", "SIGTERM", "SIGHUP", "resize"])(
  "restores the terminal after %s",
  async (action) => {
    const output = await interactive(cwd, syntheticHome(env, cwd), bin, [["SPACE pause", action]]);
    expectRestored(output);
  },
  10000,
);

ptyTest(
  "plays the six scenes from synthetic local history",
  async () => {
    const local = syntheticHome(env, cwd);
    const json: unknown = JSON.parse(
      execFileSync(bin, ["--year", "2024", "--json"], { cwd, env: local, encoding: "utf8" }),
    );
    expect(json).toMatchObject({
      total: 15,
      days: 1,
      peak: "2024-02-29",
      ranking: [["codex", 1]],
      multi: 0,
    });
    const output = await interactive(cwd, local, bin, [
      ["YOUR YEAR IN AI", " \x1b[C"],
      // Hold longer than Rhythm would play. Left must still return to the intro.
      ["YOUR RHYTHM", "\x1b[D", 6],
      ["YOUR YEAR IN AI", " "],
    ]);
    expectRestored(output);
    const visible = stripVTControlCharacters(output);
    const rows = visible.split(/[\r\n]+/);
    expect(rows.every((row) => row.length <= 76)).toBe(true);
    let previous = -1;
    for (const title of [
      "YOUR YEAR IN AI",
      "YOUR RHYTHM",
      "YOUR YEAR IN AI",
      "YOUR RHYTHM",
      "YOUR EVOLUTION",
      "YOUR COMPANIONS",
      "YOUR PERSONALITY",
      "YEAR IN REVIEW",
    ]) {
      const position = visible.indexOf(title, previous + 1);
      expect(position, output.slice(-350)).toBeGreaterThan(previous);
      previous = position;
    }
    const reveal = visible.slice(
      visible.indexOf("YOUR PERSONALITY"),
      visible.indexOf("YEAR IN REVIEW"),
    );
    expect(reveal).toContain("Y E A R   I N   C O D E");
    expect(reveal).toContain("1 active day   /   15 tokens");
    const card = visible.slice(visible.lastIndexOf("YEAR IN REVIEW"));
    expect(card).toMatch(/2024 +\/ +YEAR IN CODE/);
    expect(card).toMatch(/Tokens +15/);
    expect(card).toMatch(/Active days +1/);
    expect(card).toMatch(/Peak day +FEB 29 +\/ +15/);
    expect(card).toContain("codex on 1 of 1 active day");
    expect(card).toMatch(/Multiple agents +0 days/);
  },
  50000,
);

test("a missing agent count does not discard the recorded agents", () => {
  const result = spawnSync(bin, ["--stdin", "--year", "2024"], {
    cwd,
    env,
    encoding: "utf8",
    input: JSON.stringify({
      daily: [
        {
          period: "2024-01-01",
          totalTokens: 5,
          agents: [{ agent: "codex", totalTokens: 5 }, { agent: "claude" }],
        },
      ],
    }),
  });
  expect(result.status).toBe(0);
  expect(result.stdout).toContain("codex on 1 of 1 active day");
  expect(result.stdout).not.toContain("claude");
});

const privateMarker = "SECRET-PROJECT";
test("installed stdin waits for delayed writes through EOF", async () => {
  const cli = join(cwd, "node_modules/ccusage-recap/dist/cli.js");
  const input = Buffer.from(
    `{"note":"é${privateMarker}${"x".repeat(65536)}",${fixture("daily.json").slice(1)}`,
  );
  const split = input.indexOf("é") + 1;
  for (const complete of [true, false]) {
    const child = spawn(
      process.env.RECAP_NODE || process.execPath,
      [cli, "--stdin", "--year", "2024", "--static"],
      { cwd, env, timeout: 3000 },
    );
    const result = Promise.all([once(child, "close"), text(child.stdout), text(child.stderr)]);
    child.stdin.write(input.subarray(0, split));
    await delay(400);
    child.stdin.end(input.subarray(split, complete ? input.length : input.lastIndexOf("}")));
    const [[code], stdout, stderr] = await result;
    expect(code).toBe(complete ? 0 : 1);
    expect(stdout).toBe(complete ? fixture("recap.txt") : "");
    if (complete) expect(stderr).toBe("");
    else {
      expect(stderr).toContain("Expected one JSON document");
      expect(stderr).not.toContain(privateMarker);
    }
  }
});

test("installed stdin keeps a stream error private", () => {
  const cli = join(cwd, "node_modules/ccusage-recap/dist/cli.js");
  writeFileSync(
    join(cwd, "failed-input.cjs"),
    `const { Readable } = require("node:stream");
     const stream = new Readable({ read() { this.destroy(new Error("${privateMarker}")); } });
     Object.defineProperty(process, "stdin", { value: stream });`,
  );
  const run = spawnSync(
    process.env.RECAP_NODE || process.execPath,
    ["--require", "./failed-input.cjs", cli, "--stdin", "--static"],
    { cwd, env, input: fixture("daily.json"), encoding: "utf8", timeout: 3000 },
  );
  expectFailure(run, /Could not generate recap/);
});

function runInstalled(args: string[], input = "") {
  return spawnSync(bin, args, { cwd, env, encoding: "utf8", input });
}

function expectFailure(result: ReturnType<typeof runInstalled>, message: RegExp) {
  expect(result.status).toBe(1);
  expect(result.stdout).toBe("");
  expect(result.stderr).toMatch(message);
  expect(result.stderr).not.toContain(privateMarker);
  expect(result.stderr).not.toContain(cwd);
}

test("invalid documents and arguments never echo private input", () => {
  for (const input of [privateMarker, '{"daily":[]} {}', "{}"]) {
    expectFailure(runInstalled(["--stdin", "--json"], input), /JSON|daily/);
  }
  for (const year of ["0999", "10000", "2e3", "2024 ", "--" + privateMarker]) {
    expectFailure(runInstalled(["--year", year]), /--year/);
  }
});

const importedDay = {
  period: "2024-02-29",
  totalTokens: 5,
  agents: [{ agent: "codex", totalTokens: 5 }],
};
test("invalid dates, totals and breakdowns fail before writing a report", () => {
  const invalid: [unknown[], RegExp][] = [
    [[{ ...importedDay, period: "2024-02-30" }], /calendar/],
    [[{ ...importedDay, period: "2023-02-29" }], /calendar/],
    [[importedDay, importedDay], /duplicate/],
    [[{ ...importedDay, totalTokens: -1 }], /token/],
    [[{ ...importedDay, totalTokens: "5" }], /token/],
    [[{ ...importedDay, totalTokens: 1.5 }], /token/],
    [[{ ...importedDay, totalTokens: Number.MAX_SAFE_INTEGER + 1 }], /token/],
    [
      [importedDay, { ...importedDay, period: "2024-04-01", totalTokens: Number.MAX_SAFE_INTEGER }],
      /token/,
    ],
    [[{ ...importedDay, cacheReadTokens: 6 }], /cache/],
    [[{ ...importedDay, cacheReadTokens: -1 }], /cache/],
    [[{ ...importedDay, agents: undefined }], /--by-agent/],
    [[{ ...importedDay, agents: [] }], /--by-agent/],
    [[{ ...importedDay, agents: [{}] }], /--by-agent/],
    [[{ ...importedDay, agents: [{ agent: "codex", totalTokens: 0 }] }], /--by-agent/],
    [[{ ...importedDay, agents: [{ agent: "codex", totalTokens: -1 }] }], /token/],
    [[{ ...importedDay, agents: [{ agent: privateMarker + "\n", totalTokens: 1 }] }], /agent/],
  ];
  for (const [daily, error] of invalid) {
    expectFailure(
      runInstalled(
        ["--stdin", "--year", "2024", "--json"],
        JSON.stringify({ daily, privateMarker }),
      ),
      error,
    );
  }
});

test("help and stdin bypass ccusage and dependency failures stay private", () => {
  const launcher = join(cwd, "node_modules/ccusage/src/cli.js");
  const backup = launcher + ".saved";
  renameSync(launcher, backup);
  try {
    const args = ["--year", "2024", "--json"];
    expectFailure(runInstalled(args), /reinstall/i);
    const imported = runInstalled([...args, "--stdin"], fixture("daily.json"));
    expect(imported.status).toBe(0);
    expect(JSON.parse(imported.stdout)).toMatchObject({ total: 105 });
    const marker = join(cwd, "launched");
    writeFileSync(
      launcher,
      `import { writeFileSync } from "node:fs";
      writeFileSync("launched","");
      console.error("${privateMarker}");
      console.log("${privateMarker}");
      process.exitCode = 1;`,
    );
    expect(runInstalled(["--help"]).status).toBe(0);
    expect(runInstalled([...args, "--stdin"], fixture("daily.json")).stdout).toBe(imported.stdout);
    expect(readdirSync(cwd)).not.toContain("launched");
    expectFailure(runInstalled(args), /ccusage failed/i);
    expect(readFileSync(marker, "utf8")).toBe("");
  } finally {
    renameSync(backup, launcher);
  }
});

test("empty history succeeds in text and JSON wins over static", () => {
  const old = { ...importedDay, period: "2023-01-01" };
  const input = JSON.stringify({ daily: [old, old, { period: "2024-01-01", totalTokens: 0 }] });
  const args = ["--stdin", "--year", "2024"];
  const text = runInstalled(args, input);
  expect(text.status).toBe(0);
  expect(text.stdout.trim()).toBe("No recorded usage in 2024");
  const json = runInstalled([...args, "--static", "--json"], input);
  expect(json.status).toBe(0);
  expect(JSON.parse(json.stdout)).toMatchObject({
    days: 0,
    total: 0,
    ranking: [],
    multi: 0,
    peak: null,
    streak: null,
    cacheShare: null,
    sums: Array(12).fill(0),
  });
});

test("the archive ships only runtime modules and package metadata", () => {
  const archive = readdirSync(cwd).find((name) => name.endsWith(".tgz"));
  if (!archive) throw Error("Missing package");
  const files = execFileSync("tar", ["-tzf", archive], { cwd, encoding: "utf8" })
    .trim()
    .split("\n");
  const modules = readdirSync("dist", { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".js"))
    .map((file) => "package/dist/" + file.replaceAll(sep, "/"));
  for (const path of modules) {
    expect(path).not.toMatch(/[/._-](?:tests?|spec|fixtures?|demos?|private)[/._-]/i);
  }
  expect(files.sort()).toEqual(
    ["package/LICENSE", "package/README.md", "package/package.json", ...modules].sort(),
  );
  const installed = join(cwd, "node_modules/ccusage-recap");
  const metadata: { dependencies: unknown } = JSON.parse(
    readFileSync(join(installed, "package.json"), "utf8"),
  );
  expect(metadata).toMatchObject({
    name: "ccusage-recap",
    type: "module",
    engines: { node: ">=20" },
    bin: { "ccusage-recap": "dist/cli.js" },
  });
  expect(metadata.dependencies).toEqual({ ccusage: "20.1.6" });
  expect(readFileSync(join(installed, "dist/cli.js"), "utf8")).toMatch(
    /^#!\/usr\/bin\/env node\r?\n/,
  );
});

test("the archive supports nested ESM imports after a clean build", () => {
  // Keep the fixture under the project so prepack can resolve the local TypeScript toolchain.
  const project = mkdtempSync(join(process.cwd(), ".pack-"));
  onTestFinished(() => rmSync(project, { recursive: true, force: true }));
  for (const file of ["package.json", "tsconfig.json", "tsconfig.build.json"]) {
    copyFileSync(file, join(project, file));
  }
  mkdirSync(join(project, "src/nested/runtime"), { recursive: true });
  writeFileSync(join(project, "src/cli.ts"), 'import "./nested/runtime/value.js";');
  writeFileSync(join(project, "src/nested/runtime/value.ts"), 'console.log("loaded");');
  writeFileSync(join(project, "src/nested/demo.ts"), 'console.log("not part of the CLI");');
  mkdirSync(join(project, "dist/nested"), { recursive: true });
  writeFileSync(join(project, "dist/nested/stale.js"), "");

  const archive = pack(project, project);
  execFileSync("tar", ["-xzf", archive], { cwd: project });
  expect(existsSync(join(project, "package/dist/nested/stale.js"))).toBe(false);
  expect(existsSync(join(project, "package/dist/nested/demo.js"))).toBe(false);
  const output = execFileSync(process.env.RECAP_NODE || process.execPath, ["package/dist/cli.js"], {
    cwd: project,
    encoding: "utf8",
  });
  expect(output.trim()).toBe("loaded");
}, 15000);

test("offline local usage matches the installed ccusage combined daily export", () => {
  const home = mkdtempSync(join(cwd, "home-"));
  const path = mkdtempSync(join(cwd, "bin-"));
  symlinkSync(process.env.RECAP_NODE || process.execPath, join(path, "node"));
  const isolated = { HOME: home, TZ: "Asia/Bangkok", PATH: path };
  const project = join(home, ".claude/projects/synthetic");
  mkdirSync(project, { recursive: true });
  const timestamps = [
    "2023-12-31T16:59:59Z",
    "2023-12-31T17:00:00Z",
    "2024-12-31T16:59:59Z",
    "2024-12-31T17:00:00Z",
  ];
  const event = (timestamp: string, i: number) =>
    JSON.stringify({
      timestamp,
      type: "assistant",
      requestId: "request-" + i,
      message: {
        id: "msg-" + i,
        model: "claude-opus-4",
        usage: {
          input_tokens: 10,
          output_tokens: 5,
          cache_read_input_tokens: 2,
          cache_creation_input_tokens: 0,
        },
      },
    });
  writeFileSync(join(project, "synthetic.jsonl"), timestamps.map(event).join("\n") + "\n");
  const files = readdirSync(home, { recursive: true });
  const options = { cwd: home, env: isolated, encoding: "utf8" } as const;
  const args = ["--year", "2024", "--json"];
  // Trace only the installed report, following the ccusage launcher and native child.
  const trace = join(cwd, "network.trace");
  const local = process.env.RECAP_STRACE
    ? execFileSync(
        process.env.RECAP_STRACE,
        ["-f", "-qq", "-e", "trace=%network", "-o", trace, bin, ...args],
        options,
      )
    : execFileSync(bin, args, options);
  if (process.env.RECAP_STRACE) {
    expect(readFileSync(trace, "utf8")).not.toMatch(
      /(?:connect|sendto|sendmsg|sendmmsg)\(.*AF_INET/,
    );
  }
  expect(readdirSync(home, { recursive: true })).toEqual(files);
  expect(JSON.parse(local)).toMatchObject({
    days: 2,
    total: 34,
    peak: "2024-01-01",
    ranking: [["claude", 2]],
  });
  const daily = execFileSync(
    join(cwd, "node_modules/.bin/ccusage"),
    [
      "daily",
      "--offline",
      "--by-agent",
      "--json",
      "--no-cost",
      "--since",
      "2024-01-01",
      "--until",
      "2024-12-31",
      "--timezone",
      isolated.TZ,
    ],
    options,
  );
  expect(JSON.parse(daily)).toMatchObject({
    daily: ["2024-01-01", "2024-12-31"].map((period) => ({
      period,
      agent: "all",
      totalTokens: 17,
      cacheReadTokens: 2,
      agents: [{ agent: "claude", totalTokens: 17 }],
    })),
  });
  expect(execFileSync(bin, [...args, "--stdin"], { ...options, input: daily })).toBe(local);

  const current = event(new Date().toISOString(), 0);
  writeFileSync(join(project, "synthetic.jsonl"), current + "\n");
  const recap = execFileSync(bin, [], options);
  expect(recap).toMatch(/Tokens +17/);
  expect(recap).toContain("claude on 1 of 1 active day");
  expect(readdirSync(home, { recursive: true })).toEqual(files);
});

function scanLauncher(source: string) {
  const launcher = join(cwd, "node_modules/ccusage/src/cli.js");
  const backup = launcher + ".original";
  renameSync(launcher, backup);
  onTestFinished(() => renameSync(backup, launcher));
  writeFileSync(launcher, source);
}

ptyTest(
  "animates a slow local scan and clears it before playback",
  async () => {
    scanLauncher(`
      console.error("${privateMarker}");
      setTimeout(() => console.log(${JSON.stringify(fixture("daily.json"))}), 850);
    `);
    const output = await interactive(cwd, env, bin, [["YOUR YEAR IN AI", "q"]]);
    const intro = output.slice(0, output.indexOf("YOUR YEAR IN AI"));
    expect(intro).toMatch(/⠋ Scanning local usage logs…\r.*⠙ Scanning local usage logs…/s);
    expect(intro.lastIndexOf("\x1b[2K")).toBeGreaterThan(intro.lastIndexOf("Scanning"));
    expect(output).not.toContain(privateMarker);
    expect(output).not.toContain(cwd);
    expectRestored(output);
  },
  10000,
);

ptyTest.each([
  ["SIGINT", 130, false],
  ["SIGQUIT", 131, false],
  ["SIGTERM", 143, false],
  ["SIGTERM", 143, true],
  ["SIGHUP", 129, false],
] as const)(
  "clears the scan and stops the process group on %s (status %i, launcher exited: %s)",
  async (signal, status, earlyExit) => {
    scanLauncher(`
      import { spawn } from "node:child_process";
      import { writeFileSync } from "node:fs";
      const native = spawn(process.execPath, ["-e", "setTimeout(() => {}, 3000)"], {stdio:"inherit"});
      writeFileSync("scan-pids", process.pid + "," + native.pid);
      if (${earlyExit}) process.exit(0);
    `);
    const output = await interactive(cwd, env, bin, [["Scanning local usage", signal]], {
      timeout: 2000,
      expectedStatus: status,
    });
    expect(output).toContain("\r\x1b[2Kshell-ok");
    expect(output).not.toContain("ccusage failed");
    expectRestored(output);
    for (const pid of readFileSync(join(cwd, "scan-pids"), "utf8").split(",")) {
      expect(() => process.kill(Number(pid), 0)).toThrow(/ESRCH/);
    }
  },
);

test.runIf(process.platform === "win32")(
  "Windows scanner reads the installed native package",
  () => {
    const local = syntheticHome({ SystemRoot: process.env.SystemRoot, TZ: "UTC" }, cwd);
    const result = execFileSync(
      process.execPath,
      [join(cwd, "node_modules/ccusage-recap/dist/cli.js"), "--year", "2024", "--json"],
      { cwd, env: { ...local, USERPROFILE: local.HOME }, encoding: "utf8" },
    );
    expect(JSON.parse(result)).toMatchObject({ total: 15 });
  },
);

test.each([
  "{command: process.execPath, args: [42]}",
  '{ errorMessage: "missing native package at private-path" }',
  `{ command: "node", args: ["-e", "require('node:fs').writeFileSync('unexpected-launch', '1')"] }`,
])("Windows scanner fails closed on an unusable resolver result %s", (result) => {
  scanLauncher(`export function resolveCliRuntime() { return ${result}; }`);
  const cli = join(cwd, "node_modules/ccusage-recap/dist/cli.js");
  writeFileSync(
    join(cwd, "windows.cjs"),
    `
    Object.defineProperty(process, "platform", { value: "win32" });
  `,
  );
  const run = spawnSync(process.execPath, ["--require", "./windows.cjs", cli, "--static"], {
    cwd,
    timeout: 4000,
    encoding: "utf8",
  });
  expect(run.status).toBe(1);
  expect(run.stdout).toBe("");
  expect(existsSync(join(cwd, "unexpected-launch"))).toBe(false);
  expect(run.stderr.trim()).toBe(
    "ccusage-recap: ccusage failed. Reinstall ccusage-recap with optional dependencies or use --stdin.",
  );
});

test("Windows scanner stays a direct child and stops on Ctrl+Break", () => {
  scanLauncher(`
    export function resolveCliRuntime({ argv }) {
      if (!argv.includes("--offline") || argv[0] !== "daily") throw Error("unexpected arguments");
      return { command: process.execPath, args: ["scanner.cjs", ...argv] };
    }
  `);
  writeFileSync(
    join(cwd, "scanner.cjs"),
    `
    require("node:fs").writeFileSync("scanner", process.pid + "," + process.ppid);
    setTimeout(() => {}, 6000);
  `,
  );
  writeFileSync(
    join(cwd, "interrupt.cjs"),
    `
    if (process.platform !== "win32") Object.defineProperty(process, "platform", { value: "win32" });
    const timer = setInterval(() => {
      if (!require("node:fs").existsSync("scanner")) return;
      clearInterval(timer);
      setTimeout(() => process.emit("SIGBREAK", "SIGBREAK"), 200);
    }, 20);
    timer.unref();
  `,
  );
  const cli = join(cwd, "node_modules/ccusage-recap/dist/cli.js");
  const run = spawnSync(process.execPath, ["--require", "./interrupt.cjs", cli, "--static"], {
    cwd,
    timeout: 4000,
    encoding: "utf8",
  });
  expect(run.status, run.stderr).toBe(149);
  const [pid, parent] = readFileSync(join(cwd, "scanner"), "utf8").split(",").map(Number);
  expect(parent).toBe(run.pid);
  expect(() => process.kill(Number(pid), 0)).toThrow(/ESRCH/);
});

ptyTest("clears a slow scan on a simulated Windows Ctrl+Break event", async () => {
  scanLauncher("setTimeout(() => {}, 3000)");
  // POSIX cannot deliver Ctrl+Break. Emit the Node event in the installed CLI only.
  writeFileSync(
    join(cwd, "break.cjs"),
    `
    if (process.argv[1].endsWith("ccusage-recap")) {
      setTimeout(() => process.emit("SIGBREAK", "SIGBREAK"), 600).unref();
    }
  `,
  );
  const output = await interactive(
    cwd,
    { ...env, NODE_OPTIONS: "--require=./break.cjs" },
    bin,
    [],
    {
      timeout: 2000,
      expectedStatus: 149,
    },
  );
  expect(output).toContain("Scanning local usage logs…\r\x1b[2Kshell-ok");
  expectRestored(output);
});

ptyTest("a fast scan never paints or clears a loading line", () => {
  scanLauncher("console.log('{\"daily\":[]}')");
  const output = plainTerminal(
    cwd,
    env,
    "stty rows 25 cols 76 && ./node_modules/.bin/ccusage-recap --year 2024",
  );
  expect(output.trim()).toBe("No recorded usage in 2024");
});

ptyTest.each([
  [0, "No recorded usage in 2024"],
  [1, "ccusage-recap: ccusage failed"],
] as const)("clears a slow scan before reporting status %i", async (status, message) => {
  scanLauncher(`
    setTimeout(() => {
      console.error("${privateMarker}");
      console.log('{"daily":[]}');
      process.exitCode = ${status};
    }, 550);
  `);
  const output = await interactive(cwd, env, bin, [], { timeout: 6000, expectedStatus: status });
  expect(output).toContain("Scanning local usage logs…\r\x1b[2K" + message);
  expect(output).not.toContain(privateMarker);
  expectRestored(output);
});

ptyTest("resizing to a narrow terminal stops loading and prints the plain recap", async () => {
  scanLauncher(`setTimeout(() => console.log(${JSON.stringify(fixture("daily.json"))}), 800);`);
  const output = await interactive(cwd, env, bin, [["Scanning local usage", "resize"]]);
  const after = output.slice(output.indexOf("\x1b[2K") + 4);
  expect(after).not.toContain("\x1b");
  expect(after).toContain("Tokens  105");
  expectRestored(output);
});

ptyTest("redirected stderr keeps a failed scan out of stdout", () => {
  scanLauncher("setTimeout(() => process.exit(1), 600)");
  const output = plainTerminal(
    cwd,
    env,
    "stty rows 25 cols 76 && ./node_modules/.bin/ccusage-recap --year 2024 2>scan-error; test $? -eq 1",
  );
  expect(output).toBe("");
  expect(readFileSync(join(cwd, "scan-error"), "utf8")).toMatch(/^ccusage-recap: ccusage failed/);
});

test("Windows scanner cancellation during preparation exits immediately with the first signal", () => {
  scanLauncher(`
    process.emit("SIGTERM", "SIGTERM");
    process.emit("SIGINT", "SIGINT");
    await new Promise(resolve => setTimeout(resolve, 5000));
    export function resolveCliRuntime() { throw Error("late"); }
  `);
  writeFileSync(
    join(cwd, "preparing.cjs"),
    'Object.defineProperty(process,"platform",{value:"win32"});',
  );
  const cli = join(cwd, "node_modules/ccusage-recap/dist/cli.js");
  const run = spawnSync(process.execPath, ["--require", "./preparing.cjs", cli, "--static"], {
    cwd,
    timeout: 2500,
    encoding: "utf8",
  });
  expect(run.status).toBe(143);
  expect(run.stderr).toBe("");
  expect(run.stdout).toBe("");
});
