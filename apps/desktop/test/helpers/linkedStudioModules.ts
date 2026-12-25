// A test site's own node_modules folder whose packages are Studio's installs, each linked in by name.
// Why not one link to apps/studio/node_modules: Astro and Vite keep their caches inside the site's node_modules
// (`node_modules/.astro/vite-sync`, `node_modules/.vite`), so through one link every suite's site writes into the
// same folder of Studio's. Two suites building at once (siteBasicsBuild and configOptionsBuild share a shard) then
// race on Vite's rename of `deps_temp_*` into place and one build fails with ENOTEMPTY (runs 49010356124 and
// 49673470757, macOS shard 4/4). Linking each package and leaving the dot folders out gives each site a real
// node_modules of its own, where its caches live and die with it; the packages themselves are read-only to a build.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { STUDIO_MODULES } from './astroFixtureDependencies.mts';

/** Creates `target` as a real folder holding a link to each of Studio's packages, and `.bin`; no cache folder is shared. */
export function linkStudioModules(target: string): void {
  if (!path.isAbsolute(target)) {
    throw new Error(`linkStudioModules: expected an absolute target, got ${target}`);
  }
  fs.mkdirSync(target);
  // Bounded by Studio's own install: one link per entry it holds.
  for (const entry of fs.readdirSync(STUDIO_MODULES)) {
    if (isSharedEntry(entry)) {
      // Each package is itself a link under pnpm, so ask what it points to; Windows needs the right link type.
      const source = path.join(STUDIO_MODULES, entry);
      fs.symlinkSync(source, path.join(target, entry), fs.statSync(source).isDirectory() ? 'dir' : 'file');
    }
  }
  if (!fs.existsSync(path.join(target, 'astro'))) {
    throw new Error('linkStudioModules: astro is linked');
  }
}

// Dot entries are caches and install records (`.astro`, `.vite`, `.package-lock.json`), which each site keeps for
// itself; `.bin` is the one dot folder of packages.
function isSharedEntry(name: string): boolean {
  if (name.startsWith('.')) {
    return name === '.bin';
  }
  return true;
}
