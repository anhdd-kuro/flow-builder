// Goal: pin the policy every agent harness enforces (scripts/agent/) and the
// commit-message rule the git hook enforces (scripts/policy/commitMessage.mts).
// Method: the verdicts are pure functions of a command or a path, so each is
// fed the positive space it must allow and the negative space it must refuse,
// including the spellings an agent could reach for to get around a rule —
// flag clusters, global options, quoting, chained commands, absolute paths.
// The hook payload parser gets each known-bad shape. Last, the Claude Code and
// Codex entry points run as child processes on recorded payloads, pinning the
// exact protocol each harness reads (decision JSON, exit codes).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import {
  COMMAND_CHARS_MAX,
  commandSegments,
  commandVerdict,
  pathVerdict,
  patchPaths,
  repositoryPath,
  tokenize,
  writeUnits,
} from '../../../scripts/agent/core.mts';
import { parseHookPayload } from '../../../scripts/agent/payload.mts';
import { decideStop, parseStopState, reportDigest } from '../../../scripts/agent/stopState.mts';
import { upstreamMappingReminder } from '../../../scripts/agent/upstreamMapping.mts';
import { commitMessageProblems } from '../../../scripts/policy/commitMessage.mts';

// The test runner starts each suite in Desktop. The harness protects paths from the workspace root.
const ROOT = path.resolve(process.cwd(), '..', '..');
const DESKTOP_DIRECTORY = path.join(ROOT, 'apps', 'desktop');

function verdictOf(command: string): string {
  return commandVerdict(command, ROOT).kind;
}

test('commands that skip the hooks are refused', () => {
  const refused = [
    'git commit --no-verify -m "x"',
    'git commit -n -m x',
    'git commit -anm wip',
    'git -C . commit -n -m x',
    'git push --no-verify',
    'git merge --no-verify main',
    'git -c core.hooksPath=/dev/null commit -m x',
    'git config core.hooksPath /tmp/none',
    'git config --unset core.hooksPath',
    'git add -A && git commit --no-verify -m x',
    'pnpm test; git commit -n',
    '(cd apps/desktop/src && git commit --no-verify)',
    'cp evil .git/hooks/pre-commit',
  ];
  for (const command of refused) {
    assert.equal(verdictOf(command), 'deny', command);
  }
});

test('ordinary commands, including ones that mention the flags, are allowed', () => {
  const allowed = [
    'git commit -m "use -n to skip"',
    'git commit -m "--no-verify is refused"',
    'git commit -mnote',
    'git log -n 5',
    'git config --get core.hooksPath',
    'git config core.hooksPath',
    'git push origin main',
    'pnpm test',
    'cat apps/desktop/eslint.config.mjs',
    'grep -n rule apps/desktop/scripts/policy/scan.mts',
  ];
  for (const command of allowed) {
    assert.equal(verdictOf(command), 'allow', command);
  }
});

test('shell writes to gate files ask a human; shell writes elsewhere do not', () => {
  const asked = [
    'echo x > apps/desktop/eslint.config.mjs',
    "sed -i 's/error/off/' apps/desktop/eslint.config.mjs",
    'rm apps/desktop/scripts/policy/scan.mts',
    `python3 - <<'EOF'\nopen('AGENTS.md','w')\nEOF`,
    `tee '${ROOT.replace(/'/g, "'\\''")}'/.claude/settings.json < new.json`,
    'git checkout -- apps/desktop/tsconfig.json',
  ];
  for (const command of asked) {
    assert.equal(verdictOf(command), 'ask', command);
  }
  assert.equal(verdictOf('echo x > apps/desktop/src/notes.txt'), 'allow');
  assert.equal(verdictOf('pnpm --dir apps/desktop exec eslint eslint.config.mjs 2>&1'), 'allow');
});

test('a command line that writes elsewhere and only reads a gate file is allowed', () => {
  // Both were asked before the write check was scoped to one command.
  const allowed = [
    "sed -i '' 's/a/b/' apps/desktop/electron/content/astroSchemaEdit.ts && " +
      'pnpm exec tsc --noEmit -p apps/desktop/tsconfig.json 2>&1 | head -30; ls apps/desktop/tsconfig*.json',
    `python3 - <<'EOF'\np='apps/desktop/electron/project/styleFiles.ts'\n# A site's stylesheets.\n` +
      `open(p,'w').write('x')\nEOF\npnpm exec tsc --noEmit -p apps/desktop/electron/tsconfig.json`,
    'cp a.ts b.ts; cat apps/desktop/eslint.config.mjs',
    'cd /tmp && rm notes.txt',
  ];
  for (const command of allowed) {
    assert.equal(verdictOf(command), 'allow', command);
  }
});

test('a write stays asked when a pipeline, subshell, cd, or heredoc carries the gate file', () => {
  const asked = [
    'ls apps/desktop/tsconfig*.json | xargs rm',
    'echo x > $(echo apps/desktop/tsconfig.json)',
    '(cd apps/desktop/scripts && rm agent/core.mts)',
    'cd apps/desktop/scripts/agent && sed -i s/a/b/ core.mts',
    `cd '${ROOT.replace(/'/g, "'\\''")}'/apps/desktop/scripts && rm policy/scan.mts`,
    `pnpm test && python3 - <<'EOF'\nopen('apps/desktop/eslint.config.mjs','w')\nEOF`,
    `cat <<-EOF > AGENTS.md\n\tx\n\tEOF`,
  ];
  for (const command of asked) {
    assert.equal(verdictOf(command), 'ask', command);
  }
});

test('a checkout path with shell-special characters still asks for a gate file write', () => {
  // Issue #78: `/Users/Lilian's Home/stacki` made the apostrophe an unclosed quote and the
  // space split the path, so `tee <root>/.claude/settings.json` read as harmless.
  const roots = [
    "/Users/Lilian's Home/stacki",
    '/Users/a b/stacki',
    '/Users/say "hi"/stacki',
    '/Users/back\\slash/stacki',
    '/Users/cost$HOME/stacki',
    '/Users/tick`s/stacki',
    '/Users/plain/stacki',
  ];
  const quotings = (root: string): readonly string[] => [
    root,
    `'${root.replace(/'/g, "'\\''")}'`,
    `"${root.replace(/["\\$`]/g, (character) => `\\${character}`)}"`,
    root.replace(/[^\w/.:@%+=,-]/g, (character) => `\\${character}`),
  ];
  for (const root of roots) {
    for (const spelling of quotings(root)) {
      const asked = [
        `tee ${spelling}/.claude/settings.json < new.json`,
        `echo x > ${spelling}/apps/desktop/eslint.config.mjs`,
        `rm ${spelling}/apps/desktop/scripts/policy/scan.mts`,
        `cd ${spelling}/apps/desktop/scripts && rm policy/scan.mts`,
        `cd ${spelling} && sed -i s/a/b/ AGENTS.md`,
      ];
      for (const command of asked) {
        assert.equal(commandVerdict(command, root).kind, 'ask', `${root} :: ${command}`);
      }
      const allowed = [`echo x > ${spelling}/apps/desktop/src/notes.txt`, `cat ${spelling}/apps/desktop/eslint.config.mjs`, `cd ${spelling} && rm notes.txt`];
      for (const command of allowed) {
        assert.equal(commandVerdict(command, root).kind, 'allow', `${root} :: ${command}`);
      }
    }
  }
  // A sibling directory that merely starts with the root's name is not the repository.
  assert.equal(commandVerdict("echo x > /Users/Lilian's Home/stacki-other/apps/desktop/eslint.config.mjs", "/Users/Lilian's Home/stacki").kind, 'allow');
});

test('writeUnits keeps heredoc bodies, pipelines, and subshells whole', () => {
  assert.deepEqual(writeUnits('a && b || c; d\ne'), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(writeUnits('a | b && (c; d) && `e; f`'), ['a | b', '(c; d)', '`e; f`']);
  assert.deepEqual(writeUnits("a 'x; y' && b"), ["a 'x; y'", 'b']);
  assert.deepEqual(writeUnits(`py <<'EOF'\nit's; a\nEOF\nb`), [`py <<'EOF'\nit's; a\nEOF`, 'b']);
  assert.deepEqual(writeUnits('cat <<<"a; b" && c'), ['cat <<<"a; b"', 'c']);
  // A heredoc that never ends runs to the end of the command line.
  assert.deepEqual(writeUnits('py <<EOF\na; b'), ['py <<EOF\na; b']);
});

test('edits to the files that define the gates ask a human', () => {
  const gates = [
    'AGENTS.md',
    'CLAUDE.md',
    'apps/desktop/eslint.config.mjs',
    'apps/desktop/tsconfig.json',
    'apps/desktop/electron/tsconfig.preload.json',
    'apps/desktop/scripts/eslintPlugin/naming.mts',
    'apps/desktop/scripts/policy/limits.mts',
    'apps/desktop/scripts/agent/core.mts',
    '.githooks/pre-commit',
    '.claude/settings.json',
    '.codex/hooks.json',
    '.pi/extensions/stacki-policy/index.ts',
    '.github/workflows/check.yml',
    'apps/desktop/shared/core/limits.ts',
    'packages/core/src/core/limits.ts',
    // The bounds stay protected in a shared/ area folder, where the restructure moves them.
    'apps/desktop/shared/example/limits.ts',
  ];
  for (const file of gates) {
    assert.equal(pathVerdict(file).kind, 'ask', file);
  }
  const allowed = [
    'apps/desktop/src/Sample.tsx',
    'apps/desktop/shared/page/pageNode.ts',
    'packages/core/src/page/pageNode.ts',
    'apps/desktop/shared/core/limitsOfText.ts',
    'apps/desktop/shared/core/deeper/limits.ts',
    'apps/desktop/scripts/release/release.ts',
    'README.md',
  ];
  for (const file of allowed) {
    assert.equal(pathVerdict(file).kind, 'allow', file);
  }
  assert.equal(pathVerdict('.git/config').kind, 'deny');
});

test('path verdicts assert their precondition: repository-relative, forward slashes', () => {
  assert.throws(() => pathVerdict('/abs/path'), /Assertion failed: pathVerdict: paths are/);
  assert.throws(() => pathVerdict('src\\App.tsx'), /Assertion failed: pathVerdict: paths use/);
});

test('repository paths: inside is relative, outside is absent', () => {
  assert.equal(repositoryPath(ROOT, ROOT, path.join(DESKTOP_DIRECTORY, 'src', 'Sample.tsx')), 'apps/desktop/src/Sample.tsx');
  assert.equal(repositoryPath(ROOT, path.join(DESKTOP_DIRECTORY, 'src'), 'Sample.tsx'), 'apps/desktop/src/Sample.tsx');
  assert.equal(repositoryPath(ROOT, ROOT, '/etc/passwd'), undefined);
  assert.equal(repositoryPath(ROOT, ROOT, '../elsewhere.ts'), undefined);
});

test('command lines split at operators, never inside quotes', () => {
  assert.deepEqual(commandSegments('a && b; c | d'), ['a', 'b', 'c', 'd']);
  assert.deepEqual(commandSegments('git commit -m "a; b && c"'), ['git commit -m "a; b && c"']);
  assert.deepEqual(tokenize(`git commit -m "a b" 'c d'`), ['git', 'commit', '-m', 'a b', 'c d']);
  assert.deepEqual(tokenize('x ""'), ['x', '']);
});

test('patch paths are read from every header form, wherever the patch sits', () => {
  const patch = [
    '*** Begin Patch',
    '*** Update File: src/a.ts',
    '*** Move to: src/b.ts',
    '*** Add File: src/c.ts',
    '*** Delete File: src/d.ts',
    '*** End Patch',
  ].join('\n');
  const expected = ['src/a.ts', 'src/b.ts', 'src/c.ts', 'src/d.ts'];
  assert.deepEqual([...patchPaths({ command: patch })].sort(), expected);
  assert.deepEqual([...patchPaths({ input: [patch] })].sort(), expected);
  assert.deepEqual(patchPaths({ command: 'ls' }), []);
});

test('hook payloads: known-good parses; each known-bad shape fails', () => {
  const good = parseHookPayload(
    JSON.stringify({
      hook_event_name: 'PreToolUse',
      session_id: 'abc-123',
      cwd: ROOT,
      tool_name: 'Edit',
      tool_input: { file_path: 'src/Sample.tsx' },
    }),
    'pre-tool',
  );
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.deepEqual(good.value.paths, ['src/Sample.tsx']);
    assert.equal(good.value.command, undefined);
  }
  const bad: readonly [string, string][] = [
    ['not json', 'is not JSON'],
    ['[]', 'is not a JSON object'],
    ['null', 'is not a JSON object'],
    [JSON.stringify({ hook_event_name: 'Stop' }), 'configured for PreToolUse, received Stop'],
    [JSON.stringify({ session_id: '../../etc' }), 'session_id has an unexpected shape'],
  ];
  for (const [raw, message] of bad) {
    const parsed = parseHookPayload(raw, 'pre-tool');
    assert.equal(parsed.ok, false, raw);
    if (!parsed.ok) {
      assert.match(parsed.error, new RegExp(message.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    }
  }
});

test('commit messages: typed subject, length, separator, body', () => {
  const good = 'fix(parser): keep boundary spaces\n\nThe serializer trimmed them.\n';
  assert.deepEqual(commitMessageProblems(good), []);
  // Generated messages pass as git and the release script write them.
  for (const generated of ['Merge branch main', 'v0.1.35', 'fixup! fix(x): y', 'Revert "x"']) {
    assert.deepEqual(commitMessageProblems(generated), [], generated);
  }
  // Comment lines and the verbose diff below the scissors are not the message.
  const scissors = '# ------------------------ >8 ------------------------';
  const withComments = `${good}# Please enter the commit message\n${scissors}\ndiff`;
  assert.deepEqual(commitMessageProblems(withComments), []);
  const kinds = (message: string): readonly string[] => commitMessageProblems(message).map((problem) => problem.kind);
  assert.deepEqual(kinds(''), ['empty']);
  assert.deepEqual(kinds('wip'), ['subject-format', 'body-missing']);
  assert.deepEqual(kinds('fix: x'), ['body-missing']);
  assert.deepEqual(kinds('fix: x\nbody right away'), ['separator']);
  assert.deepEqual(kinds(`fix: ${'x'.repeat(68)}\n\nBody.`), ['subject-length']);
  assert.deepEqual(kinds(`fix: ${'x'.repeat(67)}\n\nBody.`), []);
});

test('stop refusals are bounded per set of findings', () => {
  const findings = reportDigest('src/a.ts: 1 warning');
  const changed = reportDigest('src/a.ts: 2 warnings');
  let state = parseStopState(undefined);
  const kinds: string[] = [];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const decision = decideStop(state, findings, 3);
    kinds.push(decision.kind);
    state = decision.next;
  }
  // Three refusals, one release, then the same findings pass without a new round.
  assert.deepEqual(kinds, ['refuse', 'refuse', 'refuse', 'release', 'already-released']);
  // Different findings after a release start a fresh round at attempt 1.
  const fresh = decideStop(state, changed, 3);
  assert.equal(fresh.kind, 'refuse');
  if (fresh.kind === 'refuse') {
    assert.equal(fresh.attempt, 1);
  }
  assert.throws(() => decideStop(state, 'not-a-digest', 3), /Assertion failed: decideStop/);
});

test('stored stop state parses; every malformed shape reads as empty', () => {
  const digest = reportDigest('x');
  assert.deepEqual(parseStopState({ refusals: 2, releasedDigest: digest }), {
    refusals: 2,
    releasedDigest: digest,
  });
  const empty = { refusals: 0, releasedDigest: undefined };
  // A stored file can hold JSON null; it arrives the way the reader sees it.
  const storedNull: unknown = JSON.parse('null');
  for (const bad of [storedNull, 'x', { refusals: -1 }, { refusals: 1.5 }, { refusals: 10_000 }]) {
    assert.deepEqual(parseStopState(bad), empty, JSON.stringify(bad));
  }
  assert.deepEqual(parseStopState({ refusals: 1, releasedDigest: 'short' }), {
    refusals: 1,
    releasedDigest: undefined,
  });
});

// The protocol each harness reads, pinned end to end on a child process.
function runEntry(
  entry: string,
  event: string,
  payload: object,
): {
  readonly status: number | undefined;
  readonly stdout: string;
  readonly stderr: string;
} {
  const script = path.join(DESKTOP_DIRECTORY, 'scripts', 'agent', entry);
  const result = spawnSync(process.execPath, [script, event], {
    cwd: ROOT,
    input: JSON.stringify(payload),
    encoding: 'utf8',
    env: { ...process.env, STACKI_ALLOW_POLICY_EDITS: '' },
  });
  // spawnSync reports "no exit code" (a signal) as null; absence is undefined here.
  const status = result.status ?? undefined;
  return { status, stdout: result.stdout, stderr: result.stderr };
}

test('Claude Code: refusals and asks are PreToolUse decisions; allows are silent', () => {
  const bash = (command: string): object => ({
    hook_event_name: 'PreToolUse',
    session_id: 's',
    tool_name: 'Bash',
    tool_input: { command },
  });
  const denied = runEntry('claude.mts', 'pre-tool', bash('git commit --no-verify'));
  assert.equal(denied.status, 0);
  const decision: unknown = JSON.parse(denied.stdout);
  assert.deepEqual(Reflect.get(Reflect.get(Object(decision), 'hookSpecificOutput'), 'permissionDecision'), 'deny');
  const asked = runEntry('claude.mts', 'pre-tool', {
    hook_event_name: 'PreToolUse',
    session_id: 's',
    tool_name: 'Edit',
    tool_input: { file_path: path.join(DESKTOP_DIRECTORY, 'eslint.config.mjs') },
  });
  assert.match(asked.stdout, /"permissionDecision":"ask"/);
  const allowed = runEntry('claude.mts', 'pre-tool', bash('pnpm test'));
  assert.equal(allowed.status, 0);
  assert.equal(allowed.stdout, '');
});

test('Codex: an ask becomes a refusal that tells the agent to ask its human', () => {
  const result = runEntry('codex.mts', 'pre-tool', {
    hook_event_name: 'PreToolUse',
    session_id: 's',
    tool_name: 'apply_patch',
    tool_input: { command: '*** Begin Patch\n*** Update File: AGENTS.md\n*** End Patch' },
  });
  assert.match(result.stdout, /"permissionDecision":"deny"/);
  assert.match(result.stdout, /Ask your human/);
});

test('the authority documents inherit the gate file edit policy', () => {
  for (const name of ['CODING_STANDARDS', 'VERIFICATION', 'UI_STANDARDS', 'PROJECT_CONVENTIONS']) {
    const file = `.agents/${name}.md`;
    assert.equal(pathVerdict(file).kind, 'ask');
    assert.equal(verdictOf(`rm ${file}`), 'ask');
  }
  assert.equal(pathVerdict('.agents/GLOSSARY.md').kind, 'allow');
  assert.equal(pathVerdict('.agents/skills/sync-upstream/paths.json').kind, 'allow');
});

test('both harnesses receive nonblocking upstream mapping context after a structural edit', () => {
  const patch = '*** Begin Patch\n*** Update File: packages/editor/src/style/index.ts\n*** Move to: packages/editor/src/style.ts\n*** End Patch';
  const cases = [
    { entry: 'codex.mts', tool_name: 'apply_patch', tool_input: { command: patch }, tool_response: 'Success. Updated the following files.' },
    {
      entry: 'claude.mts',
      tool_name: 'Edit',
      tool_input: { file_path: path.join(ROOT, 'packages/editor/src/style.ts'), old_string: 'export function write(): void {}', new_string: '' },
      tool_response: { filePath: path.join(ROOT, 'packages/editor/src/style.ts') },
    },
  ];
  for (const { entry, ...payload } of cases) {
    const output = runEntry(entry, 'upstream-mapping', { ...payload, cwd: ROOT, hook_event_name: 'PostToolUse', session_id: 's' });
    assert.equal(output.status, 0);
    assert.equal(output.stderr, '');
    const context: unknown = JSON.parse(output.stdout);
    assert.deepEqual(context, {
      hookSpecificOutput: {
        hookEventName: 'PostToolUse',
        additionalContext:
          'A file or declaration changed location or was removed. Check .agents/skills/sync-upstream/SKILL.md and update the upstream path or symbol mapping when its Flow Builder destination changed.',
      },
    });
  }
});

test('read-only commands and ordinary source edits do not emit a reminder', () => {
  const changed = '*** Begin Patch\n*** Update File: packages/editor/src/style.ts\n@@\n-export const value = 1;\n+export const value = 2;\n*** End Patch';
  for (const payload of [
    { tool_name: 'Bash', tool_input: { command: 'git diff --name-status; echo "git mv first.ts second.ts"' } },
    { tool_name: 'apply_patch', tool_input: { command: changed } },
    { tool_name: 'Edit', tool_input: { file_path: 'script.ts', old_string: 'export const value = 1;', new_string: 'export const value = 2;' } },
  ]) {
    const output = runEntry('codex.mts', 'upstream-mapping', { ...payload, cwd: ROOT, hook_event_name: 'PostToolUse', session_id: 's' });
    assert.deepEqual(output, { status: 0, stdout: '', stderr: '' });
  }
});

test('an oversized shell command stays silent in the advisory hook', () => {
  const command = `mv first.ts ${'x'.repeat(COMMAND_CHARS_MAX)}.ts`;
  for (const entry of ['codex.mts', 'claude.mts']) {
    const output = runEntry(entry, 'upstream-mapping', {
      hook_event_name: 'PostToolUse',
      tool_name: 'Bash',
      tool_input: { command },
      cwd: ROOT,
    });
    assert.deepEqual(output, { status: 0, stdout: '', stderr: '' });
  }
});

test('a patch that extracts a declaration into another owner emits a reminder', () => {
  const command = [
    '*** Begin Patch',
    '*** Update File: packages/editor/src/style.ts',
    '@@',
    '-export function write(): void {}',
    '+export { write } from "./fileWrite";',
    '*** Add File: packages/editor/src/fileWrite.ts',
    '+export function write(): void {}',
    '*** End Patch',
  ].join('\n');
  const output = runEntry('codex.mts', 'upstream-mapping', { hook_event_name: 'PostToolUse', tool_name: 'apply_patch', tool_input: { command }, cwd: ROOT });
  assert.equal(output.status, 0);
  assert.match(output.stdout, /sync-upstream/);
});

function createTrackedSource(context: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-builder-mapping-'));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...argumentsList: readonly string[]): void => {
    const result = spawnSync('git', [...argumentsList], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  };
  git('init', '--quiet');
  fs.writeFileSync(path.join(root, 'original.ts'), 'export const original = 1;\n');
  git('add', 'original.ts');
  git('-c', 'user.name=Flow Builder', '-c', 'user.email=flow-builder@example.test', 'commit', '--quiet', '-m', 'Add fixture source');
  return { root, git };
}

test('a Bash move of a tracked source earns a reminder, while moving a new file does not', (context) => {
  const { root, git } = createTrackedSource(context);
  git('mv', 'original.ts', 'renamed.ts');
  const parseBash = (command: string) => {
    const result = parseHookPayload(JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command }, cwd: root }), 'post-tool');
    assert.equal(result.ok, true);
    return result.value;
  };
  assert.match(upstreamMappingReminder(root, parseBash('git mv original.ts renamed.ts')) ?? '', /sync-upstream/);
  fs.mkdirSync(path.join(root, 'nested'));
  assert.match(upstreamMappingReminder(root, parseBash('cd nested && git mv ../original.ts ../renamed.ts')) ?? '', /sync-upstream/);
  assert.equal(upstreamMappingReminder(root, parseBash("cat <<'EOF'\ngit mv original.ts renamed.ts\nEOF")), undefined);
  fs.writeFileSync(path.join(root, 'new.ts'), 'export const recent = 2;\n');
  fs.renameSync(path.join(root, 'new.ts'), path.join(root, 'another.ts'));
  assert.equal(upstreamMappingReminder(root, parseBash('mv new.ts another.ts')), undefined);
});

test('a full-file write compares declarations against the tracked source', (context) => {
  const { root } = createTrackedSource(context);
  const file = path.join(root, 'original.ts');
  const payload = parseHookPayload(
    JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path: file }, cwd: root }),
    'post-tool',
  );
  assert.equal(payload.ok, true);
  fs.writeFileSync(file, 'export const original = 2;\n');
  assert.equal(upstreamMappingReminder(root, payload.value), undefined);
  fs.writeFileSync(file, 'export const replacement = 1;\n');
  assert.match(upstreamMappingReminder(root, payload.value) ?? '', /sync-upstream/);
});

test('an unreadable payload fails loudly with the feedback exit code', () => {
  const script = path.join(DESKTOP_DIRECTORY, 'scripts', 'agent', 'claude.mts');
  const result = spawnSync(process.execPath, [script, 'pre-tool'], {
    cwd: ROOT,
    input: 'not json',
    encoding: 'utf8',
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /hook payload is not JSON/);
});
