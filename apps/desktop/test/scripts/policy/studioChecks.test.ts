// Goal: Studio's whole check (assemble, two compilers, lint and formatting over all of Studio)
// runs at an agent's finish and at a commit whenever the changed files are what Studio is built
// from, and never after a single agent edit, which used to re-run it on every change (D9).
// Methodology: the pure decision over file lists: each source root Studio is built from, files
// outside them, an empty list, and the same lists under both scopes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { studioAffected, studioCheckWanted } from '../../../scripts/policy/studioChecks.mts';

const BUILT_FROM = [
  'apps/studio/src/app/App.tsx',
  'apps/desktop/src/ui/Popup.tsx',
  'apps/desktop/shared/core/assert.ts',
  'apps/desktop/electron/main.ts',
  'packages/core/src/core/assert.ts',
  'packages/editor/src/style/index.ts',
  'packages/ui/src/segmentedControl.css',
];
const OUTSIDE = [
  'docs/engineering-plan.md',
  'apps/desktop/scripts/gate/runTests.ts',
  'apps/desktop/test/renderer/ui/scrollGutter.test.ts',
  'packages/create-stacki/package.json',
  'README.md',
];

test('a finish or a commit runs the Studio check for every root Studio is built from', () => {
  for (const file of BUILT_FROM) {
    assert.equal(studioCheckWanted([file], 'whole'), true, file);
    assert.equal(studioCheckWanted([...OUTSIDE, file], 'whole'), true, `${file} among others`);
  }
});

test('files Studio is not built from never run it, and neither does an empty list', () => {
  assert.equal(studioCheckWanted(OUTSIDE, 'whole'), false);
  assert.equal(studioCheckWanted([], 'whole'), false);
  assert.equal(studioAffected(OUTSIDE), false);
});

test('a single agent edit never runs the whole Studio check, whatever it touched', () => {
  for (const file of [...BUILT_FROM, ...OUTSIDE]) {
    assert.equal(studioCheckWanted([file], 'skip'), false, file);
  }
  assert.equal(studioCheckWanted(BUILT_FROM, 'skip'), false);
});
