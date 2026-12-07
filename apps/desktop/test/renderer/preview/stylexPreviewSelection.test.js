// Goal: select a live StyleX instance by its marker and preserve that pick
// across the iframe reload that follows its own write.
// Method: click descendants in a DOM with repeated markers and inspect the
// scope used by the Desktop selector after local refresh and navigation.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');
const load = require('../../helpers/rendererModule');

const { stylexSelectionAt } = load('shared/properties/stylexPreview.ts');
const { canvasPreviewRefreshKey, currentStylexCanvasPick, stylexPickScope } = load('src/app/model/stylexCanvasSelection.ts');
const marker = 'src/components/Cards.tsx#styles.compact';

test('a descendant resolves its nearest valid marker and the actual rendered occurrence', () => {
  const marked = `class="shared-hash" data-flow-builder-stylex="${marker}"`;
  const dom = new JSDOM(`
    <style>.shared-hash { padding: 8px }</style>
    <astro-island component-url="/src/components/Cards.tsx">
      <article ${marked}><span id="first"></span></article>
      <article ${marked} style="padding: 12px"><span id="second"></span></article>
      <article class="shared-hash" data-flow-builder-stylex="src/components/Cards.tsx#styles.featured" id="other"></article>
      <article class="shared-hash" id="unmarked"></article>
      <article class="shared-hash" data-flow-builder-stylex="invalid" id="invalid"></article>
    </astro-island>
    <astro-island component-url="/@fs/project/src/components/Cards.tsx">
      <article ${marked} id="foreign"></article>
    </astro-island>
    <article ${marked} id="outside"></article>
  `);
  try {
    const { document } = dom.window;
    const pick = (id) => stylexSelectionAt(document.getElementById(id) ?? undefined);
    assert.deepEqual(pick('first'), { marker, occurrence: 0, padding: '8px', direct: true });
    assert.deepEqual(pick('second'), { marker, occurrence: 1, padding: '12px', direct: true });
    assert.deepEqual(pick('other'), { marker: 'src/components/Cards.tsx#styles.featured', occurrence: 0, padding: '8px', direct: true });
    assert.deepEqual(pick('foreign'), { marker, occurrence: 2, padding: '8px', direct: false });
    assert.equal(pick('unmarked'), undefined);
    assert.equal(pick('invalid'), undefined);
    assert.equal(pick('outside'), undefined);
    assert.equal(pick('absent'), undefined);
  } finally {
    dom.window.close();
  }
});

test('a StyleX write changes the iframe key while navigation and full refresh invalidate the pick', () => {
  const location = {
    project: { path: '/project' },
    editedRel: 'src/pages/index.astro',
    devUrl: 'http://localhost:4321',
    pageUrlPath: '/',
    refreshKey: 5,
  };
  const selection = { marker, occurrence: 1, padding: '8px', direct: true };
  const pick = { nodeId: 'n0', scope: stylexPickScope(location), selection };
  const stylexRefreshKey = 2;
  assert.notEqual(canvasPreviewRefreshKey(location.refreshKey, stylexRefreshKey), canvasPreviewRefreshKey(location.refreshKey, stylexRefreshKey + 1));
  assert.equal(currentStylexCanvasPick(pick, 'n0', stylexPickScope({ ...location, stylexRefreshKey: stylexRefreshKey + 1 })), selection);
  for (const other of [
    { ...location, project: { path: '/another' } },
    { ...location, editedRel: 'src/pages/another.astro' },
    { ...location, devUrl: 'http://localhost:4322' },
    { ...location, pageUrlPath: '/another' },
    { ...location, refreshKey: location.refreshKey + 1 },
  ]) {
    assert.equal(currentStylexCanvasPick(pick, 'n0', stylexPickScope(other)), undefined);
  }
  assert.equal(currentStylexCanvasPick(pick, 'n1', stylexPickScope(location)), undefined);
});
