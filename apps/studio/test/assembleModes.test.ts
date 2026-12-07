// Run the real assembler in a temporary workspace and as a standalone Studio.
// A cached vendor tree must never hide missing workspace sources.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { build } from 'esbuild';

const run = promisify(execFile);

test('assemble rebuilds a marked workspace and uses the shipped vendor in standalone Studio', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'flow-builder-assemble-'));
  const studio = path.join(root, 'apps/studio');
  const desktop = path.join(root, 'apps/desktop');
  const assemble = path.join(studio, 'scripts/assemble.mjs');
  const marker = path.join(studio, '.flow-builder-workspace');
  const source = path.join(root, 'LICENSE');
  const vendored = path.join(studio, 'vendor/stacki/LICENSE');
  const attribution = 'docs/central-icons.md';
  const module = 'src/authoring.ts';
  const page = 'packages/core/src/page/pageNode.ts';
  const vendoredPage = 'shared/page/pageNode.ts';
  const authoring = "import { page } from '@flow-builder/core/page';\nexport const editor = page;\n";
  try {
    await mkdir(path.dirname(assemble), { recursive: true });
    await mkdir(path.join(desktop, 'src'), { recursive: true });
    await mkdir(path.join(root, 'docs'), { recursive: true });
    await mkdir(path.dirname(path.join(root, page)), { recursive: true });
    await build({
      entryPoints: [fileURLToPath(new URL('../scripts/assemble.ts', import.meta.url))],
      outfile: assemble,
      bundle: true,
      platform: 'node',
      format: 'esm',
    });
    await writeFile(
      path.join(studio, 'scripts/shared-source.json'),
      JSON.stringify({
        files: ['LICENSE', attribution, module, vendoredPage],
        adapters: [],
        modules: {},
        imports: {},
        packageSources: { [vendoredPage]: page },
      }),
    );
    await assert.rejects(run(process.execPath, [assemble]), /vendor[/\\]stacki[/\\]LICENSE/);

    await writeFile(marker, 'Workspace');
    await writeFile(path.join(desktop, 'package.json'), '{"name":"@flow-builder/desktop","version":"1.2.3"}');
    await writeFile(source, 'Canonical attribution');
    await writeFile(path.join(root, attribution), 'Attribution for repository assets');
    await writeFile(path.join(desktop, module), authoring);
    await writeFile(path.join(root, page), 'export const page = true;\n');
    await run(process.execPath, [assemble]);
    assert.equal(await readFile(vendored, 'utf8'), 'Canonical attribution');
    assert.equal(await readFile(path.join(studio, 'vendor/stacki', attribution), 'utf8'), 'Attribution for repository assets');
    const vendoredModule = path.join(studio, 'vendor/stacki', module);
    assert.equal(await readFile(vendoredModule, 'utf8'), authoring.replace('@flow-builder/core/page', '#flow-builder/core/page'));
    assert.equal(await readFile(path.join(studio, 'vendor/stacki', vendoredPage), 'utf8'), 'export const page = true;\n');

    await writeFile(vendored, 'Stale attribution');
    await run(process.execPath, [assemble]);
    assert.equal(await readFile(vendored, 'utf8'), 'Canonical attribution');
    await rm(source);
    await assert.rejects(run(process.execPath, [assemble]), /ENOENT.*LICENSE/);
    assert.equal(await readFile(vendored, 'utf8'), 'Canonical attribution');

    await rm(marker);
    await rm(path.join(root, page));
    await run(process.execPath, [assemble]);
    assert.equal(await readFile(vendored, 'utf8'), 'Canonical attribution');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
