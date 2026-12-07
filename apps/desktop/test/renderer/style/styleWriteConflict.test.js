// Goal: a stylesheet edit from an older panel snapshot must leave newer disk text intact.
// Method: send the renderer transport through the real IPC handler and document actor in a disposable project.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { registerStyleSourceHandlers } = require('#dist/electron/handlers/styleSourceHandlers.js');
const loadRenderer = require('../../helpers/rendererModule.js');

const { styleTransport } = loadRenderer('src/ipc/editorEnvironment.ts');

test('a stylesheet write checks the panel snapshot before updating disk', async (context) => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'stacki-style-conflict-'));
  const filePath = path.join(project, 'site.css');
  const handlers = new Map();
  const previousWindow = globalThis.window;
  context.after(() => {
    globalThis.window = previousWindow;
    fs.rmSync(project, { recursive: true, force: true });
  });

  registerStyleSourceHandlers({
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    assertInProject: (file) => {
      assert.equal(file, filePath);
      return file;
    },
    send: () => {},
  });
  const readStyleFile = handlers.get('style:readFile');
  const writeStyleFile = handlers.get('style:writeFile');
  assert.equal(typeof readStyleFile, 'function');
  assert.equal(typeof writeStyleFile, 'function');
  globalThis.window = {
    avb: {
      readStyleFile: (payload) => readStyleFile(undefined, payload),
      writeStyleFile: (payload) => writeStyleFile(undefined, payload),
    },
  };

  const original = '.card { padding: 8px; }\n';
  const external = '.card { padding: 16px; }\n';
  const edit = '.card { padding: 12px; }\n';
  fs.writeFileSync(filePath, original);
  const snapshot = await styleTransport.readStyleFile(filePath);
  assert.equal(snapshot.css, original);
  fs.writeFileSync(filePath, external);

  await assert.rejects(() => styleTransport.writeStyleFile({ filePath, css: edit, base: snapshot.css }));
  assert.equal(fs.readFileSync(filePath, 'utf8'), external);
  assert.deepEqual(await styleTransport.writeStyleFile({ filePath, css: edit, base: external }), { ok: true });
  assert.equal(fs.readFileSync(filePath, 'utf8'), edit);
  assert.deepEqual(await styleTransport.writeStyleFile({ filePath, css: original, expected: edit }), { ok: true });
  assert.equal(fs.readFileSync(filePath, 'utf8'), original);
});
