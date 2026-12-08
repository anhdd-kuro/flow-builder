---
name: sync-upstream
description: Check or port Stacki upstream changes into the Flow Builder fork after its monorepo and StyleX refactor. Use for upstream status, planning a sync, and maintaining file and symbol mappings.
---

# Sync Stacki upstream

## Check

From the Flow Builder root, run:

```bash
node .agents/skills/sync-upstream/check.mts --fetch
```

Use `--json <new-file>` to retain every changed path and its destination. Omit `--fetch` to reuse the local `refs/sync-upstream/stacki-main` ref. The checker fetches from `flowtricks/stacki` into that ref, validates ancestry, projects the base and tip through the same path rules, and compares affected files with the current fork tree. It works with uncommitted refactors. Check mode only updates the local fetch ref and any requested report.

- `mapped` has one canonical destination. `edited` means the current file differs from the upstream base bytes or mode. Review the diff even if the difference is only a rewritten import. `occupied` is an upstream addition whose destination already exists.
- `manual` has a named owner or split implementation. Consult its reason and symbol redirects to decide where each hunk belongs.
- `generated` is regenerated from the source after porting. `unmapped`, colliding paths, and missing base destinations require investigation before using the map for a sync.

## Maintain the map

- [paths.json](paths.json) pins the last fully integrated Stacki commit and maps directory roots and individual files. An exact file mapping takes precedence over a directory mapping. Package implementations are the canonical destinations for old Desktop re-exports.
- [redirects.json](redirects.json) records source symbols extracted into other modules. Destinations use `path#symbol`.
- [rewrites.json](rewrites.json) records manual ports and generated outputs. Record the affected owners and a reason. StyleX declarations, the workspace manifest, and Studio's standalone artifact have different contracts from upstream.

When moving or splitting upstream-owned code, update the mapping in the same change. Cross-check extracted Studio sources against `apps/studio/scripts/shared-source.json`. Its `packageSources` also includes fork-only files, so confirm each upstream key with Git.

Use the Stacki path as the key. A split with named symbols can carry both a manual rewrite reason and redirects. The reason covers changes to imports, private helpers, and module ownership that cannot be routed by a symbol name alone.

## Port an inspected range

When the task authorizes integration, work on a clean integration branch. Use the report's pinned base and tip. Port each upstream diff to the canonical destination. For an upstream rename, review both mapped paths and translate references for the new layout. Use `apps/desktop/scripts/move/moveSourcesPlan.mts` for compatible app-local moves. For cross-package moves, also verify exports, build paths, and the Studio inventory.

Keep the fork's branding, workspace, release targets, and public Stacki compatibility contracts when reconciling upstream changes. Regenerate the Studio vendor tree and App UI Kit bundle if their inputs change. Run `pnpm run check:changed`, the affected Desktop and Studio tests, and relevant packaged Desktop or standalone Studio checks. Record the integrated upstream tip in `paths.json` only once the whole range is accounted for. Leave the base pinned during selective ports.
