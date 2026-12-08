# Project conventions

## Workspace

- `apps/desktop/` owns the Electron main process, preload, React renderer and Desktop tooling. Relative Desktop paths such as `src/`, `electron/`, `shared/`, `scripts/` and `test/` start here.
- `apps/studio/` owns the web editor and the standalone npm release. `scripts/shared-source.json` in Studio records which canonical sources and adapters its assembler stages under `vendor/stacki/`.
- `packages/` holds workspace contracts, the shared UI and editor packages, and the CLI publication package.
- A feature owns the code that changes together. Put genuinely shared code in a lower layer or expose a named entry point. See [Coding standards §16](CODING_STANDARDS.md#16-file-organization--order-matters).

## Agent checkout

Claude Code discovers instructions through `CLAUDE.md` and skills through `.claude/skills`. Both paths require a symlink-enabled checkout. On Windows, enable symlink support before checkout and verify that both aliases resolve to their targets before starting Claude Code.

## Upstream

Use the [sync-upstream skill](skills/sync-upstream/SKILL.md) when moving or splitting an upstream-owned source file, moving a source symbol to another file, or porting changes from Stacki. Record affected paths and symbols in the mapping beside the skill. Add a new canonical Desktop source to Studio's inventory if a vendored module imports it. Keep the upstream base pinned during fork-only refactors.

## Project editor metadata

Project insertion defaults live in `.stacki/components.json`; column guide preferences
live in `.stacki/guide.json`. These are tracked project files shared by Desktop and Studio.
When moving or renaming an Astro component, update both its recipe key and every nested
`component` reference in `.stacki/components.json`. Do not put Stacki markup in Astro files.
Run `astro-studio check-project <project-directory>` against the installed Studio CLI after
refactors; missing paths, invalid slots and cyclic insertion recipes must be fixed together.
Ignore generated `.stacki/preview/` only, never the whole `.stacki/` directory.
