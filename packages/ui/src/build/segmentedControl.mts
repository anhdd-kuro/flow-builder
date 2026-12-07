import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unplugin as stylex } from '@stylexjs/unplugin';
import { build, type Plugin } from 'esbuild';

const packageRoot = fileURLToPath(new URL('../../', import.meta.url));
const output = fileURLToPath(new URL('../../dist/', import.meta.url));
const entry = fileURLToPath(new URL('../SegmentedControl.tsx', import.meta.url));
// The adapter resolves metafile paths against the process directory. Use a stable
// package-relative input path so invocations from other directories emit the same CSS.
process.chdir(packageRoot);
await mkdir(output, { recursive: true });
const staging = await mkdtemp(path.join(output, '.segmented-control-'));
const basename = 'segmentedControl';

try {
  await build({
    absWorkingDir: packageRoot,
    entryPoints: [entry],
    entryNames: basename,
    outdir: staging,
    bundle: true,
    format: 'esm',
    jsx: 'automatic',
    metafile: true,
    // Preserve the host's React instance for all shared controls and their portal content.
    external: ['react', 'react-dom'],
    platform: 'browser',
    target: 'es2022',
    write: true,
    plugins: [stylexPlugin()],
  });
  const [stylesheet, script] = await Promise.all([
    readFile(path.join(staging, `${basename}.css`), 'utf8'),
    readFile(path.join(staging, `${basename}.js`), 'utf8'),
  ]);

  // Publish the stylesheet first under its content hash. Concurrent builds can replace the
  // JavaScript entry without exposing a stylesheet from a different version of the module.
  const hash = createHash('sha256').update(stylesheet).digest('hex');
  const asset = `${basename}-${hash}.css`;
  await rename(path.join(staging, `${basename}.css`), path.join(output, asset));
  await writeFile(path.join(staging, `${basename}.js`), `import './${asset}';\n${script}`);
  await rename(path.join(staging, `${basename}.js`), path.join(output, `${basename}.js`));
} finally {
  await rm(staging, { recursive: true, force: true });
}

function stylexPlugin(): Plugin {
  const plugin: unknown = stylex.esbuild({
    dev: false,
    runtimeInjection: false,
    useCSSLayers: true,
    treeshakeCompensation: true,
    unstable_moduleResolution: { type: 'commonJS' },
  });
  if (!isEsbuildPlugin(plugin)) {
    throw new Error('The StyleX adapter must return an esbuild plugin.');
  }
  return plugin;
}

function isEsbuildPlugin(value: unknown): value is Plugin {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  return 'name' in value && typeof value.name === 'string' && 'setup' in value && typeof value.setup === 'function';
}
