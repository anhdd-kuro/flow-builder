// The editor client's build options, in one place. Studio builds `dist/studio.js` with
// them, and the demo builds its own copy with them plus one shared module, so the two
// bundles cannot drift apart in anything but that module.
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BuildOptions, Plugin } from 'esbuild';
import stylex from '@stylexjs/unplugin/esbuild';
import { browserBoundary } from './browserBoundary';
import { record } from '../src/shared/primitiveValidation';

const studio = fileURLToPath(new URL('../', import.meta.url));
export const STUDIO_CLIENT_ENTRY = path.join(studio, 'src/app/main.tsx');

// The oldest browsers Studio and the demo support. Naming them is what makes esbuild
// write the vendor prefixes WebKit still needs: Safari (macOS, iOS and iPadOS) ignores an
// unprefixed `user-select`, so without `-webkit-user-select` every panel, rail and handle
// marked unselectable turned blue with native text selection on a drag or a long press.
// `backdrop-filter` needs its prefix before Safari 18. esbuild's own default is `esnext`,
// which writes no prefixes at all. Desktop builds with Vite and is unaffected.
export const STUDIO_BROWSER_TARGET: readonly string[] = ['es2022', 'chrome120', 'firefox121', 'safari16.4'];

export const studioClientOptions: BuildOptions = {
  entryPoints: [STUDIO_CLIENT_ENTRY],
  // StyleX appends its rules to the CSS output on disk. It resolves metafile keys
  // against the process directory, so esbuild must produce keys relative to it.
  absWorkingDir: process.cwd(),
  metafile: true,
  write: true,
  bundle: true,
  platform: 'browser',
  minify: true,
  format: 'esm',
  // esbuild escapes every non-ASCII character as \uXXXX by default, which costs the editor bundle several megabytes
  // and pushed dist/studio.js past Cloudflare's 25 MiB per-asset limit. The bundle is loaded as a module script
  // (index.html), and module scripts are always decoded as UTF-8, so the characters can stay as they are.
  charset: 'utf8',
  jsx: 'automatic',
  target: [...STUDIO_BROWSER_TARGET],
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [browserBoundary, styleXClientPlugin()],
};

function styleXClientPlugin(): Plugin {
  // The adapter's factory publishes an untyped result, so check the esbuild plugin shape here.
  const plugin: unknown = stylex({
    dev: false,
    runtimeInjection: false,
    // Existing feature CSS customizes controls through unlayered selectors.
    useCSSLayers: true,
    treeshakeCompensation: true,
    unstable_moduleResolution: { type: 'commonJS' },
  });
  assertEsbuildPlugin(plugin);
  return {
    name: plugin.name,
    setup(build) {
      return plugin.setup({
        ...build,
        onLoad(options, callback) {
          // The adapter reads paths from disk, including esbuild's disabled browser
          // modules if they enter this hook. Respect dependency package browser maps
          // by processing only Studio and its assembled editor.
          build.onLoad({ ...options, namespace: options.namespace ?? 'file' }, (args) => {
            const [directory, vendor] = path.relative(studio, args.path).split(path.sep);
            if (directory === 'src') {
              return callback(args);
            }
            if (directory === 'vendor') {
              if (vendor === 'stacki') {
                return callback(args);
              }
            }
            return undefined;
          });
        },
        onEnd(callback) {
          build.onEnd((result) => {
            if (result.errors.length > 0) {
              return undefined;
            }
            const metafile = result.metafile;
            assert(metafile !== undefined, 'The Studio client build supplies its output metadata');
            // The adapter appends to the first CSS output unless it is named
            // index.css or style.css. A lazy chunk can precede studio.css, which
            // the HTML loads for every route. Give the adapter that entry only.
            const stylesheet = Object.entries(metafile.outputs).find(([filename]) => path.basename(filename) === 'studio.css');
            assert(stylesheet !== undefined, 'The Studio client build emits studio.css');
            return callback({ ...result, metafile: { ...metafile, outputs: Object.fromEntries([stylesheet]) } });
          });
        },
      });
    },
  };
}

function assertEsbuildPlugin(value: unknown): asserts value is Plugin {
  const plugin = record(value);
  assert(typeof plugin['name'] === 'string', 'The StyleX esbuild plugin has a name');
  assert(typeof plugin['setup'] === 'function', 'The StyleX esbuild plugin provides a setup hook');
}
