import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readlinkSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadMapping, type Destination } from './mapping.mts';

const UPSTREAM = 'https://github.com/flowtricks/stacki.git';
const UPSTREAM_REF = 'refs/sync-upstream/stacki-main';

interface GitEntry {
  readonly mode: string;
  readonly hash: string;
}

interface Change {
  readonly status: string;
  readonly before?: string;
  readonly after?: string;
}

type FindDestination = (source: string) => Destination;
type Git = (...args: readonly string[]) => string;

function main() {
  const { values } = parseArgs({
    options: {
      fetch: { type: 'boolean' },
      base: { type: 'string' },
      tip: { type: 'string' },
      json: { type: 'string' },
    },
  });
  const root = realpathSync(runGit(process.cwd(), 'rev-parse', '--show-toplevel').trim());
  const git: Git = (...args) => runGit(root, ...args);
  if (values.fetch === true) {
    git('fetch', '--no-tags', '--no-write-fetch-head', UPSTREAM, 'refs/heads/main:' + UPSTREAM_REF);
  }
  const mapping = loadMapping();
  const base = commit(git, values.base ?? mapping.base);
  const tip = commit(git, values.tip ?? UPSTREAM_REF);
  if (git('merge-base', base, tip).trim() !== base) {
    throw new Error('The selected base must be an ancestor of the upstream tip.');
  }
  const format = git('rev-parse', '--show-object-format').trim();
  const before = readTree(git, base);
  const after = readTree(git, tip);
  const baseProjection = projectTree(before, mapping.find);
  const tipProjection = projectTree(after, mapping.find);
  const missing = baseProjection.owners.filter(({ target }) => lstatSync(path.join(root, target), { throwIfNoEntry: false }) === undefined);
  const changes = readChanges(git, base, tip).map((change) => ({
    status: change.status,
    ...(change.before === undefined ? {} : { before: inspect(root, format, change.before, before.get(change.before), mapping.find) }),
    ...(change.after === undefined ? {} : { after: inspect(root, format, change.after, before.get(change.after), mapping.find) }),
  }));
  const statuses = countBy(changes.map(({ status }) => status[0] ?? status));
  const upstreamCommits = Number(git('rev-list', '--count', base + '..' + tip).trim());
  const forkOverlaps = changes.filter((change) => [change.before, change.after].some((side) => side?.fork === 'edited' || side?.fork === 'occupied'));
  const manual = changes.filter((change) => [change.before, change.after].some((side) => side?.destination.kind === 'manual'));
  const generated = changes.filter((change) => [change.before, change.after].some((side) => side?.destination.kind === 'generated'));

  const report = {
    upstream: UPSTREAM,
    base,
    tip,
    upstreamCommits,
    changeCount: changes.length,
    statuses: Object.fromEntries(statuses),
    baseTree: { fileCount: before.size, unmapped: baseProjection.unmapped, collisions: baseProjection.collisions, missing },
    tipTree: { fileCount: after.size, unmapped: tipProjection.unmapped, collisions: tipProjection.collisions },
    forkOverlapCount: forkOverlaps.length,
    manualCount: manual.length,
    generatedCount: generated.length,
    changes,
  };
  if (values.json !== undefined) {
    const output = path.resolve(values.json);
    writeFileSync(output, JSON.stringify(report, undefined, 2) + '\n', { flag: 'wx' });
    console.log('Report: ' + output);
  }
  console.log('Stacki ' + base.slice(0, 9) + ' -> ' + tip.slice(0, 9) + ': ' + upstreamCommits + ' commits, ' + changes.length + ' changed files.');
  console.log('Changes: ' + [...statuses].map(([status, count]) => status + ' ' + count).join(', '));
  console.log('Fork overlaps: ' + forkOverlaps.length + '; manual port: ' + manual.length + '; generated: ' + generated.length + '. Categories may overlap.');
  console.log('Base/tip paths: ' + before.size + '/' + after.size + '; missing from fork: ' + missing.length + '.');
  if (manual.length > 0) {
    console.log('Manual port: ' + manual.map((change) => change.after?.source ?? change.before?.source).join(', '));
  }
  const problems = new Set([...baseProjection.unmapped, ...tipProjection.unmapped, ...baseProjection.collisions, ...tipProjection.collisions]);
  for (const problem of problems) {
    console.error('Mapping: ' + problem);
  }
  for (const { source, target } of missing) {
    console.error('Missing fork destination: ' + source + ' -> ' + target);
  }
  if (problems.size > 0 || missing.length > 0) {
    process.exitCode = 1;
  }
}

function runGit(root: string, ...args: readonly string[]): string {
  // The largest reads are the two path inventories, about 1 MB each in the current fork.
  // The buffer is a runaway guard for Git output, not a per-file or project size limit.
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120_000 });
}

function commit(git: Git, ref: string): string {
  return git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}').trim();
}

function fields(output: string): string[] {
  if (output === '') {
    return [];
  }
  if (!output.endsWith('\0')) {
    throw new Error('Expected NUL-terminated Git output.');
  }
  return output.slice(0, -1).split('\0');
}

function readTree(git: Git, ref: string): ReadonlyMap<string, GitEntry> {
  const records = fields(git('ls-tree', '-r', '-z', '--full-tree', ref));
  const entries = new Map<string, GitEntry>();
  for (const record of records) {
    const separator = record.indexOf('\t');
    const [mode, kind, hash] = record.slice(0, separator).split(' ');
    if (separator < 1 || mode === undefined || (kind !== 'blob' && kind !== 'commit') || hash === undefined) {
      throw new Error('Unexpected git ls-tree entry.');
    }
    entries.set(record.slice(separator + 1), { mode, hash });
  }
  return entries;
}

function readChanges(git: Git, base: string, tip: string): readonly Change[] {
  const values = fields(git('diff', '--no-ext-diff', '--no-textconv', '--name-status', '-z', '--find-renames', base, tip, '--'));
  const changes: Change[] = [];
  for (let index = 0; index < values.length; index += 2) {
    const status = values[index];
    const source = values[index + 1];
    if (status === undefined || source === undefined) {
      throw new Error('Incomplete Git change.');
    }
    if (/^[RC]\d+$/.test(status)) {
      const after = values[index + 2];
      if (after === undefined) {
        throw new Error('A Git rename or copy needs a destination.');
      }
      changes.push({ status, before: source, after });
      index += 1;
    } else if (status === 'A') {
      changes.push({ status, after: source });
    } else if (status === 'D') {
      changes.push({ status, before: source });
    } else if (status === 'M' || status === 'T') {
      changes.push({ status, before: source, after: source });
    } else {
      throw new Error('Unsupported Git change status: ' + status);
    }
  }
  return changes;
}

function projectTree(tree: ReadonlyMap<string, GitEntry>, find: FindDestination) {
  const seen = new Map<string, string>();
  const owners: { readonly source: string; readonly target: string }[] = [];
  const unmapped: string[] = [];
  const collisions: string[] = [];
  for (const source of tree.keys()) {
    const destination = find(source);
    if (destination.kind === 'unmapped') {
      unmapped.push(source);
    }
    // Manual ports can share an owner. Check each file exists without treating shared ownership as a collision.
    if (destination.kind === 'manual') {
      for (const target of destination.targets) {
        owners.push({ source, target });
      }
    }
    if (destination.kind !== 'mapped') {
      continue;
    }
    const target = destination.target;
    // macOS and Windows can identify differently cased paths as the same file.
    const key = target.normalize('NFC').toLowerCase();
    const first = seen.get(key);
    if (first !== undefined) {
      collisions.push(first + ' and ' + source + ' both map to ' + target);
    }
    seen.set(key, source);
    owners.push({ source, target });
  }
  for (const { source, target } of owners) {
    const parts = target.normalize('NFC').toLowerCase().split('/');
    for (let depth = 1; depth < parts.length; depth += 1) {
      const parent = seen.get(parts.slice(0, depth).join('/'));
      if (parent !== undefined) {
        collisions.push(parent + ' maps to a file above ' + source + ' (' + target + ')');
      }
    }
  }
  return { owners, unmapped, collisions };
}

function inspect(root: string, format: string, source: string, base: GitEntry | undefined, find: FindDestination) {
  const destination = find(source);
  if (destination.kind !== 'mapped') {
    return { source, destination, fork: 'review' };
  }
  const file = path.join(root, destination.target);
  const stats = lstatSync(file, { throwIfNoEntry: false });
  if (stats === undefined) {
    return { source, destination, fork: base === undefined ? 'new' : 'missing' };
  }
  if (base === undefined) {
    return { source, destination, fork: 'occupied' };
  }
  const parent = path.relative(root, realpathSync(path.dirname(file)));
  if (parent === '..' || parent.startsWith('..' + path.sep) || path.isAbsolute(parent)) {
    return { source, destination, fork: 'edited' };
  }
  const bytes = stats.isSymbolicLink() ? readlinkSync(file, { encoding: 'buffer' }) : stats.isFile() ? readFileSync(file) : undefined;
  const hash =
    bytes === undefined
      ? undefined
      : createHash(format)
          .update('blob ' + bytes.length + '\0')
          .update(bytes)
          .digest('hex');
  const mode = stats.isSymbolicLink() ? '120000' : stats.mode & 0o111 ? '100755' : '100644';
  const sameMode = mode === base.mode || (process.platform === 'win32' && /^100[67]/.test(base.mode) && stats.isFile());
  return { source, destination, fork: hash === base.hash && sameMode ? 'same' : 'edited' };
}

function countBy(values: readonly string[]): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}

main();
