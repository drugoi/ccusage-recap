import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";

function checkout() {
  const cwd = mkdtempSync(join(tmpdir(), "recap-docs-"));
  onTestFinished(() => rmSync(cwd, { recursive: true, force: true }));
  for (const file of ["src", "scripts", "package.json", "README.md"])
    cpSync(file, join(cwd, file), { recursive: true });
  const read = (file = "README.md") => readFileSync(join(cwd, file), "utf8");
  const write = (value: string, file = "README.md") => writeFileSync(join(cwd, file), value);
  const run = (...args: string[]) =>
    spawnSync(process.execPath, ["scripts/awards.ts", ...args], { cwd, encoding: "utf8" });
  return { read, write, run };
}

test("regenerate only the marked reference and leave a second run unchanged", () => {
  const { read, write, run } = checkout();
  const original = read();
  const edited = original.replace("At least 365 active days", "Wrong threshold");
  expect(edited).not.toBe(original);
  write(edited);
  const check = run("--check");
  expect(check.status).toBe(1);
  expect(check.stderr).toContain("pnpm docs:awards");
  expect(read()).toBe(edited);
  expect(run().status).toBe(0);
  expect(read()).toBe(original);
  expect(run("--check").status).toBe(0);
  expect(run().status).toBe(0);
  expect(read()).toBe(original);
});

test("check reads source edits and keeps Markdown in an achievement-only cell", () => {
  const { read, write, run } = checkout();
  const file = "src/awards/volume.ts";
  const original = read();
  write(
    read(file)
      .replace("The Burst Mode", "Burst | *Mode* <tag> & [x]")
      .replace("10+ active days", "12+ active days"),
    file,
  );
  expect(run("--check").status).toBe(1);
  expect(read()).toBe(original);
  expect(run().status).toBe(0);
  const [titles, badges] = read().split("| Achievement only");
  expect(titles).not.toContain("Burst");
  expect(badges).toContain("12+ active days");
  expect(badges).toContain("Burst &#124; &#42;Mode&#42; &lt;tag&gt; &amp; &#91;x&#93;");
  expect(run("--check").status).toBe(0);
});

test("missing entries are stale and regeneration respects CRLF and surrounding text", () => {
  const { read, write, run } = checkout();
  const original = ("before\n" + read() + "after\n").replace(/\r?\n/g, "\r\n");
  const edited = original.replace(/^\| The Final Boss.*\r\n/m, "");
  expect(edited).not.toBe(original);
  write(edited);
  expect(run("--check").status).toBe(1);
  expect(read()).toBe(edited);
  expect(run().status).toBe(0);
  expect(read() === original).toBe(true);
});

test("ambiguous or missing markers never allow an overwrite", () => {
  const { read, write, run } = checkout();
  const original = read();
  for (const invalid of [
    original.replace("<!-- awards:start -->", ""),
    original + "\n<!-- awards:end -->",
  ]) {
    write(invalid);
    expect(run().status).toBe(1);
    expect(read()).toBe(invalid);
  }
});
