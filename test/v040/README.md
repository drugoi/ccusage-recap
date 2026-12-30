# v0.4.0 compatibility

The reference is the published `ccusage-recap@0.4.0` archive from [2708586](https://github.com/drugoi/ccusage-recap/tree/270858654dcac85d8204a32faeba430e60f92e44). Ordinary tests read the checked-in expectations and install the current checkout once through the existing installed suite.

`examples.ts` contains only synthetic inputs. The CLI reads each daily export through stdin in UTC for the year ending December 31, 2024. The tests compare static text verbatim and restore quiet dates in the expected JSON before comparing all 366 days. For partial years, `report()` receives an explicit inclusive cutoff. June 29, June 30 and July 1 separate partial-month growth from completed-quarter growth. November 30 and December 1 isolate December eligibility without adding activity. The leap-day example records scene facts near the cutoff and leaves final card layouts free to change.

Run the compatibility tests from the repository root.

```sh
pnpm exec vitest run test/installed.test.ts test/v040/report.test.ts -t 'v0.4.0'
```

To reproduce the fixtures with Node.js 26 and tar, use a local copy of the published archive or obtain one with the first command. The capture script checks its SHA-512 against npm integrity before unpacking into a temporary directory. Review any difference against the release.

```sh
npm pack ccusage-recap@0.4.0 --ignore-scripts
TZ=UTC node test/v040/capture.mjs ccusage-recap-0.4.0.tgz
pnpm exec oxfmt test/v040/*.json
git diff -- test/v040
```
