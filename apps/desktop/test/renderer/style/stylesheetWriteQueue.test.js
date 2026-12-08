// Goal: stylesheet edits keep their source snapshots, coalesce live input, and serialize writes.
// Method: load the editor package's public entry and drive its write queue with an in-memory host that checks each base.
const assert = require('node:assert/strict');
const test = require('node:test');
const { createStylesheetWriteQueue, writeStylesheet } = require('@flow-builder/editor/style');

test('a queued commit carries the latest CSS and finishes before a scheduled read', async () => {
  const filePath = 'src/styles/site.css';
  const original = '.card { padding: 0; }';
  const first = '.card { padding: 4px; }';
  const latest = '.card { padding: 12px; }';
  const document = { base: original, css: first };
  const writes = [];
  const modes = [];
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  let source = original;
  const queue = createStylesheetWriteQueue(async (current, writePath, mode) => {
    const write = { filePath: writePath, css: current.css, base: current.base };
    modes.push(mode);
    await writeStylesheet(write, async (request) => {
      writes.push(request);
      if (writes.length === 1) {
        started.resolve();
        await release.promise;
      }
      assert.equal(request.base, source);
      source = request.css;
    });
    current.base = write.css;
  });

  const running = queue.write(document, filePath, 'live');
  await started.promise;
  document.css = '.card { padding: 8px; }';
  const waiting = queue.write(document, filePath, 'live');
  document.css = latest;
  const committed = queue.write(document, filePath, 'commit');
  assert.equal(committed, waiting, 'coalesced callers await the same write');
  const reloaded = queue.afterPending(filePath, async () => source);
  assert.equal(writes.length, 1);
  release.resolve();
  await Promise.all([running, waiting, committed]);

  assert.deepEqual(writes, [
    { filePath, css: first, base: original },
    { filePath, css: latest, base: first },
  ]);
  assert.deepEqual(modes, ['live', 'commit']);
  assert.equal(document.base, latest);
  assert.equal(await reloaded, latest);
});

test('a stale write rejects and the same file can take a later write', async () => {
  const filePath = 'src/styles/site.css';
  const stale = '.card { padding: 4px; }';
  const current = '.card { padding: 8px; }';
  const latest = '.card { padding: 12px; }';
  const writes = [];
  let source = current;
  const send = async (write) => {
    if (write.base !== source) {
      throw new Error('The stylesheet changed.');
    }
    writes.push(write);
    source = write.css;
  };
  const queue = createStylesheetWriteQueue((document) => writeStylesheet(document, send));
  const refused = queue.write({ filePath, css: latest, base: stale }, filePath, 'commit');
  const reloaded = queue.afterPending(filePath, () => writeStylesheet({ filePath, css: current, base: current }, send));
  await assert.rejects(refused, /The stylesheet changed\./);
  await reloaded;
  assert.equal(source, current);
  assert.deepEqual(writes, []);
  const change = { filePath, css: latest, base: current };
  await queue.write(change, filePath, 'commit');
  assert.deepEqual(writes, [change]);
  assert.equal(source, latest);
});

test('each project stylesheet can have a pending write', async () => {
  const queue = createStylesheetWriteQueue(async (_document, filePath) => filePath);
  const paths = Array.from({ length: 1_001 }, (_, index) => `styles/${index}.css`);
  const written = await Promise.all(paths.map((filePath) => queue.write({}, filePath, 'commit')));
  assert.deepEqual(written, paths);
});

test('edits on opposite sides of a queued task run in submission order', async () => {
  const order = [];
  const queue = createStylesheetWriteQueue(async (_document, _filePath, mode) => order.push(mode));
  const document = {};
  const filePath = 'styles/site.css';
  const first = queue.write(document, filePath, 'live');
  const read = queue.afterPending(filePath, async () => order.push('read'));
  const last = queue.write(document, filePath, 'commit');
  await Promise.all([first, read, last]);
  assert.deepEqual(order, ['live', 'read', 'commit']);
});
