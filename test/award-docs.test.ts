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

const catalog = "src/awards/catalog.ts";
const example = `
export const priority = ["first", "second"];
export const rules = {
 first: {name:"A title", description:"At least seven days", category:"days", personality:true, matches:({days})=>days>=7},
 second: {name:"A badge", description:"One week", category:"days", personality:false, matches:({days})=>days===7},
};`;

function fixture() {
  const project = checkout();
  project.write(example, catalog);
  expect(project.run().status).toBe(0);
  return project;
}

test("the checked-in reference matches the ordered source catalog", () => {
  const { run } = checkout();
  expect(run("--check").status).toBe(0);
});

test("changing only the eligibility condition flags the reference for review", () => {
  const { run, read, write } = fixture();
  const original = read();
  write(example.replace("days>=7", "days>=8"), catalog);
  const result = run("--check");
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("pnpm docs:awards");
  expect(read()).toBe(original);
});

test("regenerate only the marked reference and leave a second run unchanged", () => {
  const { read, write, run } = fixture();
  const original = read();
  const edited = original.replace("At least seven days", "Wrong threshold");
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
  const { read, write, run } = fixture();

  const original = read();
  write(
    example.replace("A badge", "Burst | *Mode* <tag> & [x]").replace("One week", "12+ active days"),
    catalog,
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
  const { read, write, run } = fixture();
  const original = ("before\n" + read() + "after\n").replace(/\r?\n/g, "\r\n");
  const edited = original.replace(/^\| A title.*\r\n/m, "");
  expect(edited).not.toBe(original);
  write(edited);
  expect(run("--check").status).toBe(1);
  expect(read()).toBe(edited);
  expect(run().status).toBe(0);
  expect(read() === original).toBe(true);
});

test("ambiguous or missing markers never allow an overwrite", () => {
  const { read, write, run } = fixture();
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
