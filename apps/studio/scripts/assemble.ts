import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { planCatalogs } from './catalogBundle';
import { record, string } from '../src/shared/primitiveValidation';
import { moduleRedirects, redirectModuleSpecifiers, relativeModule, type ModuleRedirects } from './moduleRedirects';
import { syncTree, withVendorLock, writeIfChanged } from './vendorSync';

// The workspace marker ships only in the repository. A Studio release has the
// generated tree already, even when its parent happens to be a Git checkout.
const studio = fileURLToPath(new URL('../', import.meta.url));
const desktop = path.resolve(studio, '../desktop');
const repository = path.resolve(studio, '../..');
const inventory = record(JSON.parse(await readFile(path.join(studio, 'scripts/shared-source.json'), 'utf8')));

// Files the inventory may list: a guard on a malformed inventory, not a budget. It listed 2,489 on 2026-12-01 (859 a month
// earlier), of which 792 are the 18 interface languages' catalogs (44 files each). What a release may carry is a separate,
// real limit that installed clients enforce, held by test/releaseSize.test.ts.
const INVENTORY_FILES_MAX = 20_000;

function paths(value: unknown): readonly string[] {
  if (!Array.isArray(value) || value.length > INVENTORY_FILES_MAX) {
    throw new Error('Invalid shared source inventory');
  }
  return value.map((item: unknown) => {
    const name = string(item, 500);
    if (!/^[a-zA-Z0-9_./-]+$/.test(name) || name.split('/').includes('..')) {
      throw new Error('Invalid shared source path');
    }
    return name;
  });
}

const vendor = path.join(studio, 'vendor/stacki');

// The bytes one inventory entry becomes in vendor/stacki. An entry the `modules` map replaces is
// never written (moduleRedirects.ts); imports of it are rewritten here instead.
async function assembledContent(file: string, adapters: ReadonlySet<string>, redirects: ModuleRedirects): Promise<string | Buffer> {
  const destination = path.join(vendor, file);
  const source = adapters.has(file) ? path.join(studio, 'adapters', file) : canonicalSource(file);
  const mappings = record(inventory['imports']);
  if (mappings[file] || /\.(?:css|[cm]?[jt]sx?)$/.test(file)) {
    let text = await readFile(source, 'utf8');
    // Node and Astro can load vendored modules from a site's working directory.
    // Use Studio's package imports so resolution follows the importing file.
    text = text.replace(/(['"])@flow-builder\/((?:core|editor|ui)\/[\w./-]+)\1/g, '$1#flow-builder/$2$1');
    if (mappings[file] !== undefined) {
      for (const [specifier, target] of Object.entries(record(mappings[file]))) {
        const replacement = relativeModule(destination, path.join(studio, string(target, 500)));
        for (const quote of ["'", '"']) {
          text = text.replaceAll(quote + specifier + quote, quote + replacement + quote);
        }
      }
    }
    return redirectModuleSpecifiers(file, text, redirects, vendor);
  }
  return readFile(source);
}

function moduleTargets(value: unknown): Readonly<Record<string, string>> {
  const targets: Record<string, string> = {};
  for (const [file, target] of Object.entries(record(value))) {
    targets[file] = string(target, 500);
  }
  return targets;
}

/** Packages supply source at the same logical paths used by an installed Studio. */
function canonicalSource(file: string): string {
  if (inventory['packageSources'] !== undefined) {
    const sources = record(inventory['packageSources']);
    if (sources[file] !== undefined) {
      const [source] = paths([sources[file]]);
      if (source === undefined || !/^packages\/(core|editor|ui)\/src\//.test(source)) {
        throw new Error(`Invalid package source for ${file}`);
      }
      return path.join(repository, source);
    }
  }
  if (file === 'LICENSE' || file.startsWith('docs/')) {
    return path.join(repository, file);
  }
  return path.join(desktop, file);
}

async function isWorkspace(): Promise<boolean> {
  try {
    await access(path.join(studio, '.flow-builder-workspace'));
    return true;
  } catch (error: unknown) {
    if (error instanceof Error && 'code' in error) {
      if (error.code === 'ENOENT') {
        return false;
      }
    }
    throw error;
  }
}

if (await isWorkspace()) {
  const manifest = record(JSON.parse(await readFile(path.join(desktop, 'package.json'), 'utf8')));
  const adapters = new Set(paths(inventory['adapters']));
  const files = paths(inventory['files']);
  const version = string(manifest['version'], 50);
  const contents = new Map<string, string | Buffer>();
  // Each language's namespace catalogs become its one index (catalogBundle.ts says why).
  const modules = moduleTargets(inventory['modules']);
  const redirects = moduleRedirects(modules, studio);
  const catalogs = await planCatalogs(desktop, files);
  for (const file of catalogs.files) {
    if (modules[file] === undefined) {
      contents.set(file, await assembledContent(file, adapters, redirects));
    }
  }
  for (const [file, text] of catalogs.bundles) {
    contents.set(file, text);
  }
  const assembledCount = contents.size;
  contents.set(
    'PROVENANCE.md',
    `# Flow Builder shared source\n\nGenerated from Flow Builder ${version}, a fork of Stacki by Timothy Ricks. See LICENSE and docs/central-icons.md.\n` +
      'Edit the canonical editor source or apps/studio/adapters, then run pnpm run assemble in apps/studio.\n' +
      'Each language’s message catalogs are merged into its index.ts (scripts/catalogBundle.ts).\n' +
      'scripts/shared-source.json records the included files and host adapter boundaries.\n',
  );
  // Locked and incremental (vendorSync.ts): concurrent assembles never leave the tree half written.
  await withVendorLock(path.join(studio, '.studio/assemble.lock'), async () => {
    await syncTree(vendor, contents);
    await writeIfChanged(path.join(studio, 'src/shared/release.json'), JSON.stringify({ version }, null, 2) + '\n');
  });
  console.log(`Assembled ${assembledCount} files from ${files.length} shared sources for Flow Builder Studio ${version}.`);
} else {
  await access(path.join(studio, 'vendor/stacki/LICENSE'));
}
