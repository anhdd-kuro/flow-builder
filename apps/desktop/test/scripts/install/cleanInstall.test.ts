// Goal: catch manifest/lockfile drift without trusting the developer's node_modules.
// Method: validate pnpm's frozen workspace lockfile and ask npm to dry-run the standalone Studio installs on each
// release target. Both use disposable directories, offline resolution, and no lifecycle scripts.
import assert from 'node:assert/strict';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { pnpmLockfileMissingDependencies } from '#dist/scripts/release/lockfileClosure.js';
import { packageManagerCommand } from '../../../scripts/release/packageManagerCommand.mts';

const WORKSPACE = resolve(process.cwd(), '../..');
const INPUTS = [
  ['apps/studio/package.json', 'apps/studio/package-lock.json'],
  ['apps/studio/test/fixtures/site/package.json', 'apps/studio/test/fixtures/site/package-lock.json'],
] as const;
const WORKSPACE_FILES = [
  'package.json',
  'pnpm-workspace.yaml',
  'pnpm-lock.yaml',
  'apps/desktop/package.json',
  'apps/studio/package.json',
  'packages/create-stacki/package.json',
] as const;
const TARGETS = [
  { os: 'darwin', cpu: 'arm64' },
  { os: 'darwin', cpu: 'x64' },
  { os: 'win32', cpu: 'x64' },
  { os: 'linux', cpu: 'x64' },
] as const;

test('pnpm can validate the frozen workspace lockfile without installing packages', () => {
  const lockfile = readFileSync(join(WORKSPACE, 'pnpm-lock.yaml'), 'utf8');
  assert.deepEqual(pnpmLockfileMissingDependencies(lockfile), []);
  const active = packageManagerCommand(process.env, process.execPath);
  // The pre-push gate starts Node directly, so it can only find pnpm through the contributor's PATH.
  const invocation = active === undefined ? { command: 'pnpm', prefix: [], shell: process.platform === 'win32' } : { ...active, shell: false };
  const directory = mkdtempSync(join(tmpdir(), 'stacki-workspace-lock-'));
  try {
    for (const file of WORKSPACE_FILES) {
      const target = join(directory, file);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(WORKSPACE, file), target);
    }
    const result = spawnSync(invocation.command, [...invocation.prefix, 'install', '--frozen-lockfile', '--lockfile-only', '--ignore-scripts', '--offline'], {
      cwd: directory,
      encoding: 'utf8',
      timeout: 60_000,
      maxBuffer: 2_000_000,
      shell: invocation.shell,
    });
    assert.equal(result.error, undefined, String(result.error));
    assert.equal(result.status, 0, `${result.stderr}\n${result.stdout}`);
    assert.equal(readFileSync(join(directory, 'pnpm-lock.yaml'), 'utf8'), lockfile);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

for (const [manifest, lockfile] of INPUTS) {
  test(`${manifest} has a clean npm install plan for every release target`, () => {
    const directory = mkdtempSync(join(tmpdir(), 'stacki-clean-install-'));
    try {
      copyFileSync(join(WORKSPACE, manifest), join(directory, 'package.json'));
      copyFileSync(join(WORKSPACE, lockfile), join(directory, 'package-lock.json'));
      for (const target of TARGETS) {
        const result: SpawnSyncReturns<string> = spawnSync(
          process.platform === 'win32' ? 'npm.cmd' : 'npm',
          [
            'ci',
            '--dry-run',
            '--ignore-scripts',
            '--offline',
            '--no-audit',
            '--no-fund',
            '--include=dev',
            '--include=optional',
            `--os=${target.os}`,
            `--cpu=${target.cpu}`,
          ],
          {
            cwd: directory,
            encoding: 'utf8',
            timeout: 60000,
            maxBuffer: 2_000_000,
            shell: process.platform === 'win32',
          },
        );
        assert.equal(result.error, undefined, `${manifest}: ${String(result.error)}`);
        assert.equal(result.status, 0, `${manifest} (${target.os}/${target.cpu}):\n${result.stderr}\n${result.stdout}`);
      }
      assert.deepEqual(readFileSync(join(directory, 'package-lock.json')), readFileSync(join(WORKSPACE, lockfile)));
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
}
