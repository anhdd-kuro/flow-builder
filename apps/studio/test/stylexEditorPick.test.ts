// Goal: a live StyleX pick only belongs to the same Studio document revision,
// preview page, and Astro occurrence. Drive the selector with both stale and
// current picks, including a fresh document with the same initial values.
import assert from 'node:assert/strict';
import test from 'node:test';
import { currentStylexPick } from '../src/features/project/stylexEditorPick';

test('a reload, revision, page change, or owner selection discards the StyleX pick', () => {
  const document = { revision: 4, selected: 'n1', selectedOccurrence: 1 };
  const stylex = { marker: 'src/components/Cards.tsx#styles.compact', occurrence: 2, padding: '8px', direct: true };
  const pick = { document, page: 'src/pages/index.astro', id: 'n1', occurrence: 1, revision: 4, stylex };
  assert.equal(currentStylexPick(pick, document, pick.page), stylex);
  assert.equal(currentStylexPick(undefined, document, pick.page), undefined);
  assert.equal(currentStylexPick(pick, undefined, pick.page), undefined);
  assert.equal(currentStylexPick(pick, { ...document }, pick.page), undefined);
  assert.equal(currentStylexPick(pick, document, 'src/pages/about.astro'), undefined);
  assert.equal(currentStylexPick({ ...pick, revision: 3 }, document, pick.page), undefined);
  assert.equal(currentStylexPick({ ...pick, id: 'n2' }, document, pick.page), undefined);
  assert.equal(currentStylexPick({ ...pick, occurrence: 0 }, document, pick.page), undefined);
});
