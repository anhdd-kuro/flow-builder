// Scratch Astro projects link the same packages Studio uses. Resolve Vite's bundler from Vite so its location
// works with pnpm's isolated layout and with npm's hoisted layout.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const STUDIO_MODULES = fileURLToPath(new URL('../../../studio/node_modules', import.meta.url));
const PACKAGES = ['astro', 'rolldown'] as const;

export function fixtureDependency(name: (typeof PACKAGES)[number]): string {
  const directory = path.join(STUDIO_MODULES, name);
  if (name !== 'rolldown') {
    return directory;
  }
  const astro = path.join(STUDIO_MODULES, 'astro/package.json');
  if (!fs.existsSync(astro)) {
    return directory;
  }
  const requireFromAstro = createRequire(fs.realpathSync(astro));
  const requireFromVite = createRequire(requireFromAstro.resolve('vite/package.json'));
  return path.dirname(requireFromVite.resolve('rolldown/package.json'));
}

export const HAS_STUDIO_ASTRO = PACKAGES.every((name) => fs.existsSync(path.join(fixtureDependency(name), 'package.json')));

export function linkStudioAstroDependencies(targetModules: string): void {
  for (const name of PACKAGES) {
    fs.symlinkSync(fixtureDependency(name), path.join(targetModules, name), 'junction');
  }
}
