# Keep local scan cancellation with process ownership

A launcher can exit while its child still holds stdout open, so stopping the launcher alone can leave a scan running. The local scan module pairs launch and termination in each platform adapter and owns cancellation from preparation through cleanup. The terminal owns progress display, and importing a daily export bypasses the scan.

## Considered options

- On POSIX, run the ccusage launcher in a detached process group. Stop the group even if its leader has exited.
- On Windows, a launcher PID cannot reliably identify the scanner after launcher exit. Ask the pinned ccusage launcher to select the executable and arguments via `resolveCliRuntime()`, require an absolute path and start the scanner directly. This avoids duplicating package selection or searching PATH. Verify the internal export when upgrading ccusage.

## Consequences

- Register signal handlers before preparation. Use an AbortController to record the first cancellation, prevent a pending launch and run cleanup once. Release handlers and pipes on every exit. Slow scans have no automatic timeout.
- Accept up to and including 128 MiB of scanner stdout. Stop on overflow. Distinguish unavailable dependencies, launch failures, scanner failures, output limits and interruptions internally while preserving v0.4.0 CLI messages and exit codes. Keep raw diagnostics, paths and log content private.
- Exercise cancellation and output limits with controlled inputs. Retain installed CLI tests for terminal restoration, descendant cleanup and Windows scanner ownership.
