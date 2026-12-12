// Keep the runtime self-contained: content workers and icons are authored assets,
// copied beside compiled code so development and packaged paths stay identical.
import fileSystemPromises = require('node:fs/promises');
import path = require('node:path');
import { repositoryRoot, workspaceRoot } from '../lib/repoRoot';
import { writeLinuxInstaller } from '../release/linuxInstaller';

const root = repositoryRoot();
// An explicit inventory bounds the copy and excludes signing material.
const files = [
  'electron/content/workers/bundleConfig.mjs',
  'electron/content/workers/introspect.mjs',
  'electron/content/workers/sanityStudioTypes.mjs',
  'electron/content/workers/schemaTools.mjs',
  'electron/content/workers/stubAstroContent.mjs',
  'electron/content/workers/stubAstroLoaders.mjs',
  // The AI panel's pinned adapter lockfiles (electron/handlers/ai/agentRegistry.ts).
  'resources/agents/claude-agent-acp.lock.json',
  'resources/agents/codex-acp.lock.json',
  'resources/icon-dock.png',
  'resources/icon.icns',
  'resources/icon.ico',
  'resources/icon.png',
] as const;

// TypeScript's `lib.*.d.ts`, for the code editor's type checker. The packager leaves every `.d.ts` out of the app, so
// they are copied with another ending (electron/lib/codeIntel/typeFiles.ts reads them back).
const TYPESCRIPT_LIBRARIES_MAX = 400;

async function stageTypeScriptLibraries(): Promise<void> {
  const source = path.resolve(root, 'node_modules/typescript/lib');
  const target = path.resolve(root, 'dist/electron/typescript-lib');
  const libraries = (await fileSystemPromises.readdir(source)).filter((name) => /^lib(\..+)?\.d\.ts$/.test(name));
  if (libraries.length === 0 || libraries.length > TYPESCRIPT_LIBRARIES_MAX) {
    throw new Error(`Expected TypeScript's library files in ${source}; found ${libraries.length}.`);
  }
  await fileSystemPromises.mkdir(target, { recursive: true });
  for (const name of libraries) {
    await fileSystemPromises.copyFile(path.join(source, name), path.join(target, `${name}.txt`));
  }
}

async function main(): Promise<void> {
  for (const file of files) {
    const target = path.resolve(root, 'dist', file);
    await fileSystemPromises.mkdir(path.dirname(target), { recursive: true });
    await fileSystemPromises.copyFile(path.resolve(root, file), target);
  }
  writeLinuxInstaller(root);
  await stageTypeScriptLibraries();
  await stageCorePackage();
}

async function stageCorePackage(): Promise<void> {
  const source = path.join(workspaceRoot(), 'packages', 'core');
  const target = path.join(root, 'dist', 'node_modules', '@flow-builder', 'core');
  // The preview runs in the site's plain Node process and resolves from the
  // unpacked dist tree. Stage the same CJS files for dev and packaged Electron.
  await fileSystemPromises.mkdir(target, { recursive: true });
  await fileSystemPromises.copyFile(path.join(source, 'package.json'), path.join(target, 'package.json'));
  await fileSystemPromises.cp(path.join(source, 'dist'), path.join(target, 'dist'), { recursive: true });
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
