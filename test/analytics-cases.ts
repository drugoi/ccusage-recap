import { expectFinalCard, replayScreens } from "./card.js";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { interactive, syntheticHome, terminalState } from "./terminal.js";
import { test, expect } from "vitest";

function rankingRows(screen = "") {
  const chart = screen.split("ACTIVE DAYS BY AGENT")[1] ?? "";
  return Array.from(chart.matchAll(/^ +([\w-]+) +[█▏▎▍▌▋▊▉]+·* +(\d+) *$/gm), ([, name, count]) => [
    name,
    Number(count),
  ]);
}

function write(file: string, ...records: unknown[]) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, records.map((r) => JSON.stringify(r)).join("\n") + "\n");
}
function writeAmp(dir: string, timestamp: string) {
  const model = "gpt-5";
  const id = "T-aaaaaaaa-0000-4000-8000-000000000001";
  write(join(dir, "threads", id + ".json"), {
    id,
    usageLedger: { events: [{ id: "1", timestamp, model, tokens: { input: 10, output: 0 } }] },
  });
}
function writeGemini(dir: string, timestamp: string) {
  write(join(dir, `tmp/project/chats/session-${timestamp.slice(0, 10)}T12-00-aaaa1111.json`), {
    sessionId: "session",
    messages: [
      {
        id: "1",
        type: "gemini",
        model: "gemini-2.5-pro",
        timestamp,
        tokens: { input: 10, output: 0, total: 10 },
      },
    ],
  });
}
function writePi(dir: string, timestamp: string) {
  write(
    join(dir, "sessions/project/test.jsonl"),
    { type: "session", version: 3, id: "test", timestamp, cwd: "/example" },
    {
      type: "message",
      id: "1",
      parentId: null,
      timestamp,
      message: { role: "assistant", model: "gpt-5", usage: { input: 10, output: 0 } },
    },
  );
}
function claude(timestamp: string, tokens: number, cached = 0) {
  return {
    type: "assistant",
    timestamp,
    sessionId: "example",
    requestId: timestamp,
    message: {
      role: "assistant",
      id: timestamp,
      model: "claude-sonnet-4-20250514",
      usage: { input_tokens: tokens - cached, output_tokens: 0, cache_read_input_tokens: cached },
    },
  };
}
function syntheticEnv(home: string, path: string) {
  return {
    HOME: home,
    PATH: path,
    TZ: "UTC",
    TERM: "xterm-256color",
    CLAUDE_CONFIG_DIR: join(home, "claude"),
    CODEX_HOME: join(home, "codex"),
    PI_AGENT_DIR: join(home, "pi"),
    GEMINI_DATA_DIR: join(home, "gemini"),
    AMP_DATA_DIR: join(home, "amp"),
  };
}

export function analyticsCases(bin: string, cwd: string, path: string) {
  const year = ["--year", "2024"];
  const env = syntheticEnv(join(cwd, "analytics"), path);
  const piped = (daily: unknown[], ...options: string[]) =>
    execFileSync(bin, [...year, "--stdin", ...options], {
      cwd,
      env,
      encoding: "utf8",
      input: JSON.stringify({ daily }),
    });
  const daily = (period: string, totalTokens: number, cacheReadTokens?: number) => ({
    period,
    totalTokens,
    cacheReadTokens,
    agents: [
      { agent: "a", totalTokens: 2 },
      { agent: "b", totalTokens: 3 },
    ],
  });
  test("local year boundaries honor timezone and include the last local day", () => {
    const home = syntheticEnv(join(cwd, "boundaries"), path);
    write(
      join(home.CLAUDE_CONFIG_DIR, "projects/-test/log.jsonl"),
      claude("2023-12-31T23:30:00Z", 10),
      claude("2024-01-01T00:30:00Z", 20),
      claude("2024-12-31T23:30:00Z", 40),
      claude("2025-01-01T00:30:00Z", 80),
    );
    const local = (TZ: string) =>
      JSON.parse(
        execFileSync(bin, [...year, "--json"], { cwd, env: { ...home, TZ }, encoding: "utf8" }),
      );
    expect(local("UTC")).toMatchObject({
      days: 2,
      total: 60,
      peak: "2024-12-31",
      end: "2024-12-31",
    });
    expect(local("Asia/Tokyo")).toMatchObject({ days: 1, total: 30, peak: "2024-01-01" });
    expect(local("America/Los_Angeles")).toMatchObject({ days: 1, total: 120, peak: "2024-12-31" });
  });
  test("leap day counts once across agents and the earliest tied records win", () => {
    const days = ["2024-03-01", "2024-02-28", "2024-02-29"].map((date) => daily(date, 5));
    const first = { days: 3, start: "2024-02-28", end: "2024-03-01" };
    expect(JSON.parse(piped(days, "--json"))).toMatchObject({
      total: 15,
      days: 3,
      multi: 3,
      streak: first,
      peak: first.start,
    });
    const rows = [
      daily("2024-03-02", 0),
      daily("2024-03-03", 5),
      daily("2024-03-04", 5),
      daily("2024-03-05", 5),
      daily("2024-03-07", 5),
      ...days,
    ];
    expect(JSON.parse(piped(rows, "--json"))).toMatchObject({
      days: 7,
      streak: first,
      peak: first.start,
    });
    expect(piped(rows, "--static")).toContain("3 days   /   FEB 28 — MAR 01");
  });
  test("current local year ends today, even across the date line", () => {
    for (const TZ of ["Pacific/Kiritimati", "Pacific/Honolulu"]) {
      const today = new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(new Date());
      const year = Number(today.slice(0, 4));
      const home = syntheticEnv(join(cwd, "current-" + year), path);
      write(
        join(home.CLAUDE_CONFIG_DIR, "projects/-test/log.jsonl"),
        claude(new Date().toISOString(), 77, 0),
      );
      const current = JSON.parse(
        execFileSync(bin, ["--json"], { cwd, env: { ...home, TZ }, encoding: "utf8" }),
      );
      expect(current).toMatchObject({
        year,
        end: today,
        days: 1,
        peak: today,
        total: 77,
        cacheShare: 0,
      });
      expect(current.data[0].date).toBe(year + "-01-01");
      expect(current.data.at(-1).date).toBe(today);
    }
  });
  test("weighted cache coverage and monthly comparisons survive incomplete history", () => {
    const sparse = [daily("2024-06-20", 100, 80), daily("2024-11-01", 999, 0)];
    expect(JSON.parse(piped(sparse, "--json"))).toMatchObject({
      total: 1099,
      cacheShare: 80 / 1099,
      sums: [0, 0, 0, 0, 0, 100, 0, 0, 0, 0, 999, 0],
    });
    expect(piped(sparse)).toContain("NOV reached 9.99× the volume of JUN");
    const tie = [daily("2024-04-02", 10, 2), daily("2024-06-20", 10)];
    expect(JSON.parse(piped(tie, "--json"))).toMatchObject({ cacheShare: null });
    expect(piped(tie)).toMatch(/Cache reads +unavailable.*APR accounted for 50\.0% of tokens/s);
    expect(JSON.parse(piped([daily("2024-08-01", 10, 0)], "--json"))).toMatchObject({
      cacheShare: 0,
    });
    expect(JSON.parse(piped([], "--json"))).toMatchObject({ cacheShare: null });
    expect(piped([daily("2024-01-01", 0)])).not.toMatch(/NaN|Infinity|undefined/);
  });

  test("combined days and first-appearance tie breaks survive repeated and zero entries", () => {
    const day = (period: string, agents: string[]) => ({
      period,
      totalTokens: 10,
      agents: agents.map((agent) => ({ agent, totalTokens: agent === "idle" ? 0 : 1 })),
    });
    const rows = [
      day("2024-07-01", ["second", "second", "third", "first", "fourth", "fifth"]),
      day("2024-03-01", ["second"]),
      day("2024-01-01", ["first", "first", "idle"]),
    ];
    expect(JSON.parse(piped(rows, "--json"))).toMatchObject({
      days: 3,
      total: 30,
      multi: 1,
      ranking: [
        ["first", 2],
        ["second", 2],
        ["third", 1],
        ["fourth", 1],
        ["fifth", 1],
      ],
    });
    expect(piped(rows)).toContain("first on 2 of 3 active days");
    expect(piped(rows)).toContain("Multiple agents  1 day\n");
    expect(JSON.parse(piped(rows.slice(-1), "--json"))).toMatchObject({
      days: 1,
      multi: 0,
      ranking: [["first", 1]],
    });
  });

  const terminalTest = test.skipIf(!["linux", "darwin"].includes(process.platform));
  const march = (n: number) =>
    claude("2024-03-" + String(n + 1).padStart(2, "0") + "T12:00:00Z", 20);
  terminalTest.each([
    [
      "The Accelerator",
      [claude("2024-02-01T12:00:00Z", 2), march(0)],
      "MAR reached 10.0× the volume of FEB",
    ],
    [
      "The Unstoppable",
      Array.from({ length: 30 }, (_, i) => march(i)),
      "30 consecutive active days   /   MAR 01 — MAR 30",
    ],
    ["The Multitasker", [march(0), march(1)], "Multiple agents on 1 of 2 active days"],
  ] as const)(
    "explains %s on screen",
    async (title, records, evidence) => {
      const home = syntheticEnv(join(cwd, title), path);
      write(join(home.CLAUDE_CONFIG_DIR, "projects/-test/log.jsonl"), ...records);
      if (title === "The Multitasker") writeAmp(home.AMP_DATA_DIR, march(0).timestamp);
      const run = (option: string) =>
        execFileSync(bin, [...year, option], { cwd, env: home, encoding: "utf8" });
      expect(JSON.parse(run("--json")).title).toBe(title);
      expect(run("--static")).toContain(title);
      const output = stripVTControlCharacters(
        await interactive(
          cwd,
          home,
          bin,
          [
            ["YOUR YEAR IN AI", "\x1b[C".repeat(4)],
            ["YEAR IN REVIEW", "q"],
          ],
          { rows: 60 },
        ),
      );
      const personality = output.slice(
        output.indexOf("YOUR PERSONALITY"),
        output.indexOf("YEAR IN REVIEW"),
      );
      expect(personality).toContain(title.toUpperCase().split("").join(" "));
      expect(personality).toContain(evidence);
      const ending = output.slice(output.indexOf("YEAR IN REVIEW"));
      expect(ending).toContain(title.toUpperCase());
      expect(ending).not.toContain("TOKENS BY MONTH"); // Quitting early skips the full card.
    },
    15000,
  );
  terminalTest(
    "a paused summary finishes at the resized height without leftover controls",
    async () => {
      await Promise.all(
        [25, 29, 30, 32, 33].map(async (rows) => {
          const home = syntheticHome({ TZ: "UTC", TERM: "xterm-256color", PATH: path }, cwd);
          const output = await interactive(
            cwd,
            home,
            bin,
            [
              ["YOUR YEAR IN AI", " " + "\x1b[C".repeat(5)],
              ["YEAR IN REVIEW", "rows=" + rows],
              ["YEAR IN REVIEW", " ", 0.2],
            ],
            { rows: 50, timeout: 20000 },
          );
          expect(terminalState(output)).toEqual({ visible: true, colored: false });
          const { card } = await replayScreens(output.split("shell-ok")[0] ?? "", rows);
          expect(card).toContain("$ npx ccusage-recap --year 2024");
          expect(card).not.toContain("SPACE pause");
          expect(card.match(/LOCAL LOGS THROUGH/g)).toHaveLength(1);
          expect(card.includes("DAYS WITH RECORDED ACTIVITY")).toBe(rows >= 30);
          expect(card.includes("ACTIVE DAYS BY AGENT")).toBe(rows >= 33);
          expect(card).not.toContain("TOKENS BY MONTH");
        }),
      );
    },
    25000,
  );
  function rankingHome(name: string, count: 4 | 6) {
    const home = syntheticEnv(join(cwd, name), path);
    const timestamp = "2024-12-02T12:00:00Z";
    const model = "gpt-5";
    write(
      join(home.CLAUDE_CONFIG_DIR, "projects/-test/log.jsonl"),
      claude("2024-01-01T12:00:00Z", 100_000_000),
      ...Array.from({ length: 64 }, (_, i) =>
        claude(new Date(Date.UTC(2024, 9, 1 + i, 12)).toISOString(), 1_100_000_000),
      ),
    );
    write(
      join(home.CODEX_HOME, "sessions/2024/12/02/rollout-2024-12-02-test.jsonl"),
      { type: "session_meta", timestamp, payload: { id: "codex" } },
      { type: "turn_context", timestamp, payload: { model } },
      {
        type: "event_msg",
        timestamp,
        payload: {
          type: "token_count",
          info: {
            last_token_usage: {
              input_tokens: 10,
              cached_input_tokens: 0,
              output_tokens: 0,
              total_tokens: 10,
            },
          },
        },
      },
    );
    writeGemini(home.GEMINI_DATA_DIR, timestamp);
    writeAmp(home.AMP_DATA_DIR, timestamp);
    if (count === 6) {
      writePi(home.PI_AGENT_DIR, "2024-12-31T12:00:00Z");
      const created = Date.parse(timestamp);
      write(join(home.HOME, ".local/share/opencode/storage/message/demo/msg1.json"), {
        id: "msg1",
        sessionID: "demo",
        role: "assistant",
        modelID: model,
        providerID: "openai",
        time: { created, completed: created + 100 },
        tokens: { input: 10, output: 0 },
      });
    }
    return home;
  }

  terminalTest(
    "Companions pages the full final ranking at 76×25, including a Dec 31 debut",
    async () => {
      const home = rankingHome("paged", 6);
      const stdout = await interactive(cwd, home, bin, [
        ["YOUR YEAR IN AI", "\x1b[C".repeat(3)],
        ["YOUR PERSONALITY", "q"],
      ]);
      const { frames } = await replayScreens(stdout);
      const final = frames.filter(
        (f) => f.includes("YOUR COMPANIONS") && f.includes("THROUGH DEC 31"),
      );
      const first = final.findIndex((f) => f.includes("PAGE 1/2"));
      const second = final.findIndex((f) => f.includes("PAGE 2/2"));
      expect(first).toBeGreaterThanOrEqual(0);
      expect(second).toBeGreaterThan(first);
      expect(rankingRows(final[first])).toEqual([
        ["claude", 65],
        ["amp", 1],
        ["codex", 1],
        ["gemini", 1],
        ["opencode", 1],
      ]);
      expect(rankingRows(final[second])).toEqual([["pi", 1]]);
      expect(final[second]).toContain("1 day with more than one agent");
      expect(final[second]).toContain("claude on 65 of 66 active days");
    },
    15000,
  );

  terminalTest.each([
    [4, 52],
    [6, 54],
  ] as const)(
    "the expanded card with %i agents needs %i rows plus a trailing newline",
    async (count, height) => {
      const home = rankingHome("tall-card-" + count, count);
      const json: { ranking: [string, number][]; highlights: string[] } = JSON.parse(
        execFileSync(bin, [...year, "--json"], { cwd, env: home, encoding: "utf8" }),
      );
      expect(json.ranking).toHaveLength(count);
      expect(json.highlights).toHaveLength(3);
      const [intermediate, expanded] = await Promise.all(
        [height, height + 1].map(async (rows) => {
          const stdout = await interactive(
            cwd,
            home,
            bin,
            [["YOUR YEAR IN AI", "\x1b[C".repeat(5)]],
            { rows, timeout: 20000 },
          );
          const [playback] = stdout.split("shell-ok");
          if (!playback) throw Error("Missing playback");
          return (await replayScreens(playback, rows)).card;
        }),
      );
      for (const card of [intermediate, expanded]) {
        expect(card).toContain("YEAR IN REVIEW");
        expect(card).toMatch(/2024 +\/ +THE TOKENMAXXER/);
        expect(card).toMatch(/Longest streak +64 days/);
        expect(card).toContain("LOCAL LOGS THROUGH 2024-12-31");
        expect(card).not.toContain("SPACE pause");
      }
      expect(intermediate).toContain("DAYS WITH RECORDED ACTIVITY");
      expect(rankingRows(intermediate)).toEqual(json.ranking);
      expect(intermediate).not.toContain("TOKENS BY MONTH");
      const lines = expanded?.split("\n").map((line) => line.trimEnd()) ?? [];
      expect(lines[0]).toMatch(/ccusage-recap 2024 +YEAR IN REVIEW$/);
      expect(lines[height - 1]).toBe(" LOCAL LOGS THROUGH 2024-12-31");
      expect(expanded).toMatch(/DAYS WITH RECORDED ACTIVITY.*Mon +▪/s);
      expect(expanded).toMatch(/TOKENS BY MONTH.*JAN +.*DEC +/s);
      expect(expanded).toMatch(/ACTIVE DAYS BY AGENT\s+claude +█+ +65/);
      expect(rankingRows(expanded)).toEqual(json.ranking);
      for (const name of json.highlights) expect(expanded).toContain(name);
    },
    30000,
  );
  terminalTest(
    "five local sources give the same calendar, charts and ranking across all outputs",
    async () => {
      const env = syntheticEnv(join(cwd, "PRIVATE-HOME-731"), path);
      const timestamp = "2024-12-02T12:00:00Z";
      const model = "gpt-5";
      for (const [day, tokens] of [
        ["01", 5],
        ["02", 10],
      ] as const) {
        const date = "2024-01-" + day;
        write(
          join(env.CODEX_HOME, "sessions/2024/01", day, "rollout-" + date + "-test.jsonl"),
          ...[
            { type: "session_meta", payload: { id: "codex-" + day } },
            { type: "turn_context", payload: { model } },
            {
              type: "event_msg",
              payload: {
                type: "token_count",
                info: {
                  last_token_usage: {
                    input_tokens: tokens,
                    cached_input_tokens: 2,
                    output_tokens: 0,
                    total_tokens: tokens,
                  },
                },
              },
            },
          ].map((row) => ({ ...row, timestamp: date + "T12:00:00Z" })),
        );
      }
      write(
        join(env.CLAUDE_CONFIG_DIR, "projects/-PRIVATE-PROJECT-731/log.jsonl"),
        claude("2024-03-03T12:00:00Z", 20),
        claude("2024-03-04T12:00:00Z", 30),
        claude("2024-03-05T12:00:00Z", 40),
        { type: "user", timestamp, message: { role: "user", content: "PRIVATE-PROMPT-731" } },
        { ...claude(timestamp, 60, 35), cwd: "/PRIVATE-PATH-731", costUSD: 8743.21 },
      );
      writePi(env.PI_AGENT_DIR, timestamp);
      writeGemini(env.GEMINI_DATA_DIR, timestamp);
      writeAmp(env.AMP_DATA_DIR, timestamp);
      const run = (option: string) => {
        const result = spawnSync(bin, [...year, option], { cwd, env, encoding: "utf8" });
        expect(result.status).toBe(0);
        expect(result.stderr).toBe("");
        return result.stdout;
      };
      const exported = run("--json");
      const json = JSON.parse(exported);

      expect(json).toMatchObject({
        year: 2024,
        end: "2024-12-31",
        title: "The Agent Whisperer",
        total: 195,
        days: 6,
        multi: 1,
        cacheShare: 0.2,
        peak: "2024-12-02",
        streak: { start: "2024-03-03", end: "2024-03-05", days: 3 },
      });
      expect(json.ranking).toEqual([
        ["claude", 4],
        ["codex", 2],
        ["amp", 1],
        ["gemini", 1],
        ["pi", 1],
      ]);
      expect(json.sums).toEqual([15, 0, 90, 0, 0, 0, 0, 0, 0, 0, 0, 90]);
      const plain = run("--static");
      expect(plain).toContain("2024 / The Agent Whisperer / through 2024-12-31");
      expect(plain).toContain("MAR reached 6.0× the volume of JAN");
      const start = performance.now();
      const stdout = await interactive(cwd, env, bin, []);
      const elapsed = (performance.now() - start) / 1000;
      expect(elapsed).toBeGreaterThan(23);
      expect(elapsed).toBeLessThan(35);
      const [playback] = stdout.split("shell-ok");
      if (!playback || !stdout.includes("shell-ok")) throw Error("Missing shell echo");
      const visible = stripVTControlCharacters(playback);
      for (const output of [exported, plain, visible, playback]) {
        expect(output).not.toMatch(/PRIVATE-|8743|cost|\$\d|\bUSD\b/i);
        expect(output).not.toContain(cwd);
      }
      const { frames, card } = await replayScreens(playback);
      const expectedHeadings = [
        "YOUR YEAR IN AI",
        "YOUR RHYTHM",
        "YOUR EVOLUTION",
        "YOUR COMPANIONS",
        "YOUR PERSONALITY",
        "YEAR IN REVIEW",
      ];
      const headings = frames.flatMap((frame) =>
        expectedHeadings.filter((title) => frame.includes(title)),
      );
      expect(headings.filter((h, i) => h !== headings[i - 1])).toEqual(expectedHeadings);
      // 2024 starts on Monday. Week numbers 1, 9, 10 and 49 contain 15, 20, 70 and 90 tokens.
      expect(
        json.data
          .filter((row: { tokens: number }) => row.tokens)
          .map((row: { date: string; tokens: number }) => [row.date, row.tokens]),
      ).toEqual([
        ["2024-01-01", 5],
        ["2024-01-02", 10],
        ["2024-03-03", 20],
        ["2024-03-04", 30],
        ["2024-03-05", 40],
        ["2024-12-02", 90],
      ]);
      expectFinalCard(card, plain);
      const scene = (title: string) => frames.filter((f) => f.includes(title));
      const has = (title: string, re: RegExp) =>
        expect(
          scene(title).some((f) => re.test(f)),
          String(re),
        ).toBe(true);
      has("YOUR YEAR IN AI", /195 tokens.*6 active days.*20\.0% of tokens were cache reads/s);
      has("YOUR RHYTHM", /Mon +▪·+\s+Tue +▪·+.*2 active days/s);
      has(
        "YOUR RHYTHM",
        /Mon +▪·{8}◆·+▪·+\s+Tue +▪·{8}◆·+.*Sun +·{8}◆.*3 DAYS IN A ROW.*MAR 03 — MAR 05/s,
      );
      has(
        "YOUR EVOLUTION",
        /MAR +█{43} +90.*DEC +█{43} +90.*MAR reached 6\.0× the volume of JAN.*NOV \+ DEC accounted for 46\.2%/s,
      );
      has("YOUR COMPANIONS", /THROUGH FEB .*codex +█+·+ +2.*0 days with more than one agent/s);
      has(
        "YOUR COMPANIONS",
        /THROUGH DEC 31.*claude +█+ +4.*codex +█+·+ +2.*amp +█+·+ +1.*gemini +█+·+ +1.*pi +█+·+ +1.*1 day with more than one agent.*claude on 4 of 6 active days/s,
      );
      expect(
        scene("YOUR COMPANIONS")
          .filter((frame) => frame.includes("THROUGH FEB"))
          .join(""),
      ).not.toMatch(/\bpi +█/);
      has(
        "YOUR PERSONALITY",
        /T H E   A G E N T   W H I S P E R E R.*5 distinct agents across 6 active days/s,
      );
      has("YEAR IN REVIEW", /THE AGENT WHISPERER.*DEC 02 +\/ +90.*claude on 4 of 6 active days/s);
    },
    45000,
  );
}
