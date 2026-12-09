// Goal: files a clone hides from git for itself (.git/info/exclude, the global excludes
// file) are honored by lint, so a contributor's local notes folder cannot fail the gate
// (issue #78), while a clean checkout is checked exactly as before.
// Method: build a throwaway git repository for each case, with its own excludes and a
// private global git config so the machine running the test cannot leak in. The listing
// is checked for what it must name and, as the negative space, for what it must not: a
// tracked file, a path only .gitignore hides, and a directory that is not a repository.
// Oxlint loads those ignores in a temporary checkout and reports an unhidden violation.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { lintIgnorePatterns, localExcludedPaths } from '../../../scripts/policy/gitExcludes.mts';

// The runner starts every suite at the repository root.
const REPOSITORY = process.cwd();

function git(root: string, ...argumentsList: readonly string[]): void {
  const result = spawnSync('git', argumentsList, { cwd: root, encoding: 'utf8', env: process.env });
  assert.equal(result.status, 0, `git ${argumentsList.join(' ')}: ${result.stderr}`);
}

function write(root: string, file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

// Runs `body` with git's global and system configuration replaced, then restores it.
function withPrivateGitConfig(globalConfig: string, body: () => void): void {
  const saved = { global: process.env['GIT_CONFIG_GLOBAL'], system: process.env['GIT_CONFIG_NOSYSTEM'], xdg: process.env['XDG_CONFIG_HOME'] };
  process.env['GIT_CONFIG_GLOBAL'] = globalConfig;
  process.env['GIT_CONFIG_NOSYSTEM'] = '1';
  process.env['XDG_CONFIG_HOME'] = path.dirname(globalConfig);
  try {
    body();
  } finally {
    for (const [name, value] of [
      ['GIT_CONFIG_GLOBAL', saved.global],
      ['GIT_CONFIG_NOSYSTEM', saved.system],
      ['XDG_CONFIG_HOME', saved.xdg],
    ] as const) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  }
}

function repository(): { readonly root: string; readonly home: string } {
  const home = mkdtempSync(path.join(tmpdir(), 'stacki-excludes-home-'));
  const root = mkdtempSync(path.join(tmpdir(), 'stacki-excludes-repo-'));
  writeFileSync(path.join(home, 'gitconfig'), '');
  git(root, 'init', '--quiet');
  return { root, home };
}

test('paths only a local exclude list hides are listed; tracked and .gitignore-only paths are not', () => {
  const { root, home } = repository();
  try {
    write(root, '.gitignore', 'built/\n');
    write(root, 'built/output.ts', 'export {};\n');
    write(root, 'src/kept.ts', 'export {};\n');
    write(root, 'notes/todo.ts', 'export   const a=1\n');
    write(root, 'notes/deep/more.json', '{"a":1}\n');
    write(root, 'scratch.json', '{"a":1}\n');
    write(root, 'tracked/inside.ts', 'export {};\n');
    write(root, '.git/info/exclude', 'notes/\nscratch.json\ntracked/\n');
    git(root, 'add', '.gitignore', 'src');
    git(root, 'add', '--force', 'tracked/inside.ts');
    withPrivateGitConfig(path.join(home, 'gitconfig'), () => {
      assert.deepEqual([...localExcludedPaths(root)].sort(), ['notes/', 'scratch.json']);
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(home, { recursive: true, force: true });
  }
});

test('the global excludes file counts, wherever git is told to find it', () => {
  const { root, home } = repository();
  try {
    write(home, 'globalIgnore', 'private-notes/\n');
    write(home, 'gitconfig', `[core]\n\texcludesFile = ${path.join(home, 'globalIgnore').replaceAll('\\', '/')}\n`);
    write(root, 'private-notes/a.ts', 'export {};\n');
    write(root, 'src/b.ts', 'export {};\n');
    withPrivateGitConfig(path.join(home, 'gitconfig'), () => {
      assert.deepEqual(localExcludedPaths(root), ['private-notes/']);
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(home, { recursive: true, force: true });
  }
});

test('a repository with no local excludes lists nothing, and neither does a folder that is not a repository', () => {
  const { root, home } = repository();
  const plain = mkdtempSync(path.join(tmpdir(), 'stacki-excludes-plain-'));
  try {
    write(root, 'src/a.ts', 'export {};\n');
    write(plain, 'notes/a.ts', 'export {};\n');
    withPrivateGitConfig(path.join(home, 'gitconfig'), () => {
      assert.deepEqual(localExcludedPaths(root), []);
      assert.deepEqual(localExcludedPaths(plain), []);
    });
  } finally {
    for (const folder of [root, home, plain]) {
      rmSync(folder, { recursive: true, force: true });
    }
  }
});

test('lintIgnorePatterns turns a folder into a glob and escapes glob characters in names', () => {
  assert.deepEqual(lintIgnorePatterns(['notes/', 'a/b/', 'scratch.ts']), ['notes/**', 'a/b/**', 'scratch.ts']);
  assert.deepEqual(lintIgnorePatterns(['odd[1].ts', 'x(y)/', '!bang.ts', 'a{b}.ts']), ['odd\\[1\\].ts', 'x\\(y\\)/**', '\\!bang.ts', 'a\\{b\\}.ts']);
  assert.deepEqual(lintIgnorePatterns([]), []);
});

test('Oxlint skips a local notes folder and checks it again when the exclude is removed', () => {
  const { root, home } = repository();
  try {
    const helpers = pathToFileURL(path.join(REPOSITORY, 'scripts', 'policy', 'gitExcludes.mts')).href;
    const config = 'oxlint.config.mjs';
    write(
      root,
      config,
      `import { lintIgnorePatterns, localExcludedPaths } from '${helpers}';\n` +
        `export default { ignorePatterns: lintIgnorePatterns(localExcludedPaths(import.meta.dirname)), rules: { 'no-debugger': 'error' } };\n`,
    );
    write(root, 'src/ok.js', 'export const a = 1;\n');
    write(root, 'notes/bad.js', 'debugger;\n');
    write(root, '.git/info/exclude', 'notes/\n');
    const cli = path.join(REPOSITORY, 'node_modules', 'oxlint', 'bin', 'oxlint');
    const run = (): ReturnType<typeof spawnSync> =>
      spawnSync(process.execPath, [cli, '-c', config, '--max-warnings', '0', '.'], { cwd: root, encoding: 'utf8', env: process.env });
    withPrivateGitConfig(path.join(home, 'gitconfig'), () => {
      const clean = run();
      assert.equal(clean.status, 0, String(clean.stdout) + String(clean.stderr));
      write(root, 'src/bad.js', 'debugger;\n');
      const dirty = run();
      assert.equal(dirty.status, 1, String(dirty.stderr));
      assert.match(String(dirty.stdout), /src[\\/]bad\.js/);
      assert.doesNotMatch(String(dirty.stdout), /notes/);
      rmSync(path.join(root, 'src/bad.js'));
      write(root, '.git/info/exclude', '');
      const unhidden = run();
      assert.equal(unhidden.status, 1, String(unhidden.stderr));
      assert.match(String(unhidden.stdout), /notes[\\/]bad\.js/);
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(home, { recursive: true, force: true });
  }
});

test('the lint config and format entry points use the local excludes', () => {
  const config = readFileSync(path.resolve(REPOSITORY, '../../oxlint.config.mjs'), 'utf8');
  assert.match(config, /lintIgnorePatterns\(localExcludedPaths\(import\.meta\.dirname\)\)/);
  const gate = readFileSync(path.join(REPOSITORY, 'scripts', 'gate', 'runTests.ts'), 'utf8');
  assert.match(gate, /scripts', 'policy', 'formatTree\.mts'/);
  assert.doesNotMatch(gate, /prettier\.cjs/);
  const local = readFileSync(path.join(REPOSITORY, 'scripts', 'policy', 'checkLocal.mts'), 'utf8');
  assert.match(local, /formatTree\.mts/);
  assert.doesNotMatch(local, /prettier\.cjs/);
});
