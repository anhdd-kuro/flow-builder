# Verification

Desktop source, scripts and tests are relative to `apps/desktop/`. Run workspace commands from the repository root.

## Checks

- Run `pnpm run check:changed` before finishing. It formats and checks changed files and checks all Desktop compiler targets and test paths.
- While iterating, use `env -u ELECTRON_RUN_AS_NODE pnpm test <suite or folder/>` for affected Desktop suites and `pnpm --dir apps/studio exec tsx --test <suite>` for focused Studio suites. Build or assemble the affected runtime before testing generated output.
- `env -u ELECTRON_RUN_AS_NODE pnpm test` runs the full clean-build and regression gate. The pre-push hook runs it for a new tree. CI runs the static checks and Windows risk set on each push and runs the full suite nightly.
- `pnpm run check:local` runs workspace checks before `pnpm run dev`.
- Validate changed UI in the running app or a real browser fixture. For artifact changes, inspect the built output through its normal entry point. Report the checks run and any platform or runtime coverage still outstanding.
- Follow the [release runbook](../docs/release-runbook.md) for `pnpm run release:preflight` and `pnpm run release:ship -- --confirm`.

See [enforcement](../docs/enforcement.md) for hook, gate and CI details.

## Completion checklist

- Review new boundaries, failure cases and invariants against the [coding standards](CODING_STANDARDS.md).
- Check the owning feature, layer and package for each moved module. Keep upstream routes and Studio inventory aligned.
- Verify behavior through the affected runtime paths, including refusal cases and artifact checks where applicable.
- Run the required checks above and report any remaining verification limits.

## Repository contract surface

`shared/` is the only cross-process contract surface. Read
[the repository contracts](../docs/contracts.md) before changing page trees, scans, preload methods, IPC
channels, or renderer bridge modules. Values from IPC, disk, browser messages,
drag data, and `JSON.parse` stay `unknown` until the matching shared or feature
boundary parser accepts them. Generated or edited code must pass
`env -u ELECTRON_RUN_AS_NODE pnpm test`, which includes strict TypeScript,
ESLint, production builds, contract tests, and the complete regression suite.

- Type-level behavior is tested too, in a `.ts` suite that the compiler checks:
  a line that must not compile carries `// @ts-expect-error` with its reason
  (brand separation, exhaustiveness helpers, readonly contracts). The repository
  has no vitest or tsd; Desktop suites run under `node:test`.
- One parse-test per contract: known-good passes; each known-bad shape fails.
- **Test the negative space exhaustively** — not only valid data but invalid
  data, and valid data as it becomes invalid. Bugs live on that boundary ([Coding standards §9](CODING_STANDARDS.md#9-assertions--invariants-are-checked-at-runtime)).
- Assertions are tested: violating an invariant throws, and the test pins the
  message.
- Runtime tests target the pure, `Result`-returning core; boundary code is thin
  enough to need only smoke tests.
- Where a state machine exists, seeded random runs hunt the transitions you
  didn't think of (the simulator in `test/simulator/` is the model: a fixed seed
  reproduces a failure). The repository has no fast-check. A fuzzer proves the
  presence of bugs, never their absence — the mental model and its assertions
  come first.
- **Test behaviour, not spelling.** Drive the module through its public entry and
  check what it does. Avoid tests that read a source file and match it with a
  regular expression (they break on a harmless rename and pass on a real bug),
  tests that pin a count which grows with every feature (`handlers.size === 349`),
  and fixed pauses (the timing scan, `scripts/gate/testTimingScan.ts`, refuses new
  ones; wait on the state you read instead). Where a source scan is the only way
  to hold a rule (no native `<select>`, a stable scrollbar gutter), make it a lint
  rule or one named scanner with an allowlist, not a regex in a feature's suite.
- **Pick the tests that prove your change.** While working, run the suites for
  the folders you touched: `env -u ELECTRON_RUN_AS_NODE pnpm test <folder>/`.
  Endurance suites prove the app survives a long session, not your change:
  they carry `tier: 'nightly'` in `scripts/gate/testSuites.ts`, leave the full
  gate, the shards and the push, and run every night and on every release
  candidate (`pnpm test --tier=nightly`). A new soak goes in that tier;
  `test/scripts/gate/testTiers.test.ts` proves every suite still runs somewhere.
- When a GitHub release or publishing workflow fails, reproduce the cause locally and add or
  improve a regression test whenever possible before pushing again. This prevents the same
  failure from recurring only in GitHub. Follow [publishing failure handling](../docs/releases.md).
  If local reproduction is impractical, document why and the verification that remains remote.
