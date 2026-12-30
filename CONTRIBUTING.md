# Contributing to ccusage-recap

[Search existing issues](https://github.com/drugoi/ccusage-recap/issues) or [open an issue](https://github.com/drugoi/ccusage-recap/issues/new). For a bug, include the CLI version, Node.js version, OS, command, expected result and actual result. For animation problems, add your terminal app and its size in columns and rows.

Use synthetic data in bug reports, tests and recordings. Keep real agent logs, prompts, paths, credentials and personal usage reports private.

## Run the CLI from source

Use Node.js 26 with npm and pnpm 11.10.0 (pinned in `package.json`). The interactive tests also use Python 3.9+ on macOS or Linux. The published CLI supports Node.js 20+.

Fork the repository and replace `YOUR-USERNAME` with your GitHub handle.

```sh
git clone https://github.com/YOUR-USERNAME/ccusage-recap.git
cd ccusage-recap
git switch -c fix/calendar-labels
pnpm install --frozen-lockfile
pnpm build
node dist/cli.js --help
```

Try a two-day recap without reading your logs. The fixture spans leap day and totals 105 tokens. The second command prints no differences when the output matches.

```sh
node dist/cli.js --stdin --year 2024 --static < test/fixtures/daily.json
node dist/cli.js --stdin --year 2024 --static < test/fixtures/daily.json | diff -u test/fixtures/recap.txt -
```

Run `pnpm build` after editing TypeScript. It recreates `dist/` from scratch. To watch the animation with your own logs, run `node dist/cli.js` in a [supported terminal](README.md#quick-start). Use the five-source test below for a synthetic playback.

## Where to make a change

| Area                                                      | Files                                                                                                             |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Flags, local ccusage invocation and daily JSON validation | `src/cli.ts`, `src/input.ts`, `src/scan/`                                                                         |
| Calendar, streaks, token totals and agent ranking         | `src/activity/`, `src/report.ts`                                                                                  |
| Title priority, evidence and achievements                 | `src/awards/`, `test/title-cases.ts`, [award rules](README.md#personality-and-achievements)                       |
| Text output, labels and layout                            | `src/format.ts`, `src/frame.ts`                                                                                   |
| Scene rendering and visual expectations                   | `src/scenes.ts`, `src/companions.ts`, `src/final-card.ts`, `src/charts.ts`, `test/scenes.test.ts`, `test/golden/` |
| Timing, controls and terminal cleanup                     | `src/playback.ts`, `src/terminal.ts`                                                                              |
| Published files and end-to-end CLI behavior               | `test/installed.test.ts`                                                                                          |

## Update the award reference

Edit the rule in `src/awards/` and keep its `description` in sync with the condition. The ID is the rule key. Set `personality` to `false` for an achievement-only rule. Register new rules in the priority list in `src/awards/catalog.ts` and add synthetic coverage in `test/awards.test.ts`.

Run these commands from the repository root with Node.js 26.

```sh
pnpm docs:awards
pnpm docs:awards:check
pnpm exec vitest run test/awards.test.ts test/award-docs.test.ts
```

Commit the regenerated README with the rule changes. The generator reads the source catalog and replaces only the text between `<!-- awards:start -->` and `<!-- awards:end -->`. The check reads the same source without writing files. A generated checksum flags changes to rule predicates and categories. Review the descriptions yourself, including changes to shared calculations in `patterns.ts`. The check cannot tell whether prose accurately describes a calculation. It runs in full CI and release verification. Run it locally for documentation-only changes because those skip the verification jobs.

## Test a change

Start with the test closest to your change. For user-visible behavior, cover the installed command with synthetic input and assert what a user or script receives.

```sh
pnpm exec vitest run test/report.test.ts
pnpm exec vitest run test/scenes.test.ts
pnpm exec vitest run test/installed.test.ts -t 'archive ships|offline local'
pnpm exec vitest run test/installed.test.ts -t 'five local sources'
```

The installed tests use npm to install a local tarball into a temporary directory. Installation may need registry access. Set `RECAP_NODE` to the absolute path of another Node executable to test that runtime. CI checks the installed command on Node.js 20 and 26.

<details>
<summary>Fixture history and installed CLI checks</summary>

The synthetic 2024 text and JSON fixtures started with the JavaScript prototype at `14d64fe`. They now include singular day labels and award fields. The JSON fixture keeps only active dates for readability. When upgrading ccusage, check the launcher’s internal `resolveCliRuntime({ argv })` export and the combined daily JSON schema. The pinned ccusage version selects the Windows executable and arguments. Recap rejects relative commands and never searches PATH for a fallback. On Windows, recap starts the native scanner directly so cancellation never depends on a launcher staying alive. The Windows CI job checks the installed binary and cancellation with a synthetic scanner.

### Check the installed CLI

Run `pnpm exec vitest run test/installed.test.ts -t 'archive ships|offline local'` after installing development dependencies. The tests inspect the tarball, install it in a temporary directory and run the command with only Node on PATH. A synthetic Claude log straddles both ends of 2024 in Asia/Bangkok. The pinned ccusage export should contain January 1 and December 31 with 17 tokens each. The test pipes that export through `--stdin` and compares the full JSON output with the local scan. It also checks the current year with no flags and verifies that the temporary home acquired no new files.

On Linux, set `RECAP_STRACE` to the absolute path of `strace` to check the local scan and its children for IPv4 and IPv6 connection or send attempts. CI enables this check after installation.

### Verify the six-scene recap from a tarball

From the checkout, run the following on macOS or Linux after `pnpm install --frozen-lockfile`.

```sh
pnpm exec vitest run test/installed.test.ts -t 'five local sources'
```

The test packs and installs the CLI in a temporary directory. It sets up an isolated home with synthetic Claude, Codex, Amp, Gemini and Pi logs in UTC. It runs the installed `ccusage-recap --year 2024` unattended in a 76×25 pseudoterminal and compares the result with `--static` and `--json`. No personal logs are needed.

Expect about 26 seconds of playback, plus setup time. Your Year in AI counts up to 195 tokens. Your Rhythm highlights March 3–5. Your Evolution shows March and December tied at 90 tokens each. Your Companions shows all five agents with Claude in front. Your Personality explains The Agent Whisperer with five distinct agents across six days.

After exit, the compact Year in Review should still fit on the 76×25 screen with the following figures.

| 2024 · The Agent Whisperer | Expected result                                                      |
| -------------------------- | -------------------------------------------------------------------- |
| Tokens and cache reads     | 195 and 20.0%                                                        |
| Active days                | 6                                                                    |
| Longest streak             | March 3–5, 3 days                                                    |
| Peak day                   | December 2, 90 tokens                                                |
| Top agent                  | claude on 4 of 6 active days                                         |
| Multiple agents            | 1 day                                                                |
| Weekly tokens              | Weeks 1, 9, 10 and 49 show ▃, ▄, ▇ and █. All other weeks are blank. |

The expanded card tests cover four and six agents with three achievements. The card needs one extra terminal row for the final newline. At 52 rows the four-agent example shows the calendar and full ranking. At 53 it adds monthly totals. For six agents those limits move to 54 and 55 rows. The paging test also covers an agent whose first activity falls on December 31.

The scan tests temporarily replace the ccusage launcher inside the isolated installation. Check that slow scans show progress, the line clears before playback or errors, and signals leave the terminal usable. The offline test still runs the actual pinned dependency.

The five-source test checks for synthetic prompts, paths, project names and costs in the animation, text and JSON. JSON contains personal daily activity and agent names. Review the file before sharing it.

</details>

## Check the final card

Run `pnpm exec vitest run test/scenes.test.ts -t "growing the terminal"` for the seven-agent case and `pnpm exec vitest run test/installed.test.ts -t "paused summary|expanded card"` for installed terminal checks. Leave one row for the trailing newline. For a recap with three highlights and seven agents, compare 76 columns at 25, 32, 33, 41, 42, 55 and 56 rows against the [README example](README.md#what-fits-on-the-final-card). Check the last agent and footer with scrollback disabled.

For demo updates, record separate runs from an installed tarball with isolated synthetic logs. Label any edited timing or comparisons and check every frame for private content. See the [glossary](GLOSSARY.md) and [scan lifecycle decision](docs/adr/0001-cross-platform-scan-lifecycle.md).

## Before opening a pull request

```sh
pnpm typecheck
pnpm lint
pnpm docs:awards:check
pnpm format:check
pnpm exec oxfmt --check CONTRIBUTING.md
pnpm build
pnpm test
npm pack --dry-run
```

- Review the package contents. The build starts at `src/cli.ts` and follows its imports. The archive test compares the tarball with the clean build, including nested JavaScript modules.
- Check the [README](README.md) examples if flags, output or award rules changed.
- Open the pull request against `main`. Link the relevant issue, explain the user-visible change and list the checks you ran. For visual changes, include a screenshot or short recording with synthetic data.

## Publishing a stable release (maintainers)

1. Merge the version bump through a pull request. Confirm the version in `package.json` and record the merge commit.
2. In GitHub Actions, run **Publish to npm** from `main`. Enter the exact stable version without the leading `v`. Check that the run targets the recorded commit.
3. The workflow reruns CI, builds the tarball and publishes it from the `npm` environment using OIDC. The npm trusted publisher must match `drugoi/ccusage-recap`, `publish.yml` and environment `npm`. Keep token publishing disabled.
4. Verify the version, integrity and provenance on npm. Create the GitHub release with a `v` tag at the same commit. Review the draft and attach any files before publishing. Published release assets and version tags are locked.
