// Verify that the checked-in map sends moved, rewritten and generated files to their owners.
// Use a temporary Git repository to check reporting on edits, adds, renames and deletions.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadMapping } from './mapping.mts';

const checker = fileURLToPath(new URL('check.mts', import.meta.url));

test('canonical packages, manual ports and generated trees take precedence over app roots', () => {
  const { find } = loadMapping();
  assert.deepEqual(find('shared/page/frontmatter.ts'), { kind: 'mapped', target: 'packages/core/src/page/frontmatter.ts' });
  assert.equal(find('src/ui/SegmentedControl.tsx').kind, 'manual');
  assert.deepEqual(find('studio/vendor/phosphor/LICENSE'), { kind: 'mapped', target: 'apps/studio/vendor/phosphor/LICENSE' });
  assert.equal(find('studio/vendor/stacki/shared/page/pageNode.ts').kind, 'generated');
  assert.deepEqual(find('unknown/new.ts'), { kind: 'unmapped' });
  assert.throws(() => find('../outside'), /repository-relative/);
});

test('routes split symbols and the shared agent skill layout', () => {
  const { find } = loadMapping();
  assert.deepEqual(find('.claude/skills/reorder-by-drag/SKILL.md'), { kind: 'mapped', target: '.agents/skills/reorder-by-drag/SKILL.md' });
  assert.deepEqual(find('docs/create-stacki.md'), { kind: 'mapped', target: 'packages/create-stacki/docs/publication.md' });
  const assetBatch = find('src/features/assets/AssetBatchTools.tsx');
  assert.equal(assetBatch.kind, 'manual');
  assert.ok(assetBatch.targets.includes('apps/desktop/src/features/assets/assetKinds.ts'));
  assert.equal(assetBatch.redirects?.['convertible'], 'apps/desktop/src/features/assets/assetKinds.ts#convertibleAssetName');
  assert.ok(assetBatch.targets.includes('apps/desktop/src/features/assets/AssetsPanel.tsx'));
  const studioProject = find('studio/src/features/project/projectServer.ts');
  assert.equal(studioProject.kind, 'manual');
  assert.equal(studioProject.redirects?.['readSource'], 'apps/studio/src/features/project/projectFiles.ts#readSource');
});

test('upstream edits reach the owner of each split or retained symbol', () => {
  const { find } = loadMapping();
  const cases = [
    ['shared/properties/ai/agentPresentation.ts', 'isDangerousMode', 'apps/desktop/shared/properties/ai/agentSessionPolicy.ts#isDangerousMode'],
    ['src/features/audits/auditFixes.ts', 'absolutePath', 'apps/desktop/src/features/audits/auditScope.ts#absolutePath'],
    ['src/features/props/ListField.tsx', 'LIST_ROWS_BATCH', 'apps/desktop/src/features/props/ListFieldEditor.tsx#LIST_ROWS_BATCH'],
    ['src/features/style/model/webflow.ts', 'fileWriteLane', 'packages/editor/src/style.ts#laneFor'],
    ['src/features/style/model/webflow.ts', 'writeFileNow', 'apps/desktop/src/features/style/model/webflow.ts#writeFileNow'],
    ['test/integration/cmsTableFlow.js', 'launch', 'apps/desktop/test/integration/cmsTableFixture.js#launch'],
  ] as const;
  for (const [source, symbol, location] of cases) {
    const owner = find(source);
    assert.equal(owner.kind, 'manual');
    assert.equal(owner.redirects?.[symbol], location);
    assert.ok(owner.targets.includes(location.slice(0, location.indexOf('#'))));
  }
});

test('reports a mapped rename, deletion, addition and overlapping edit on the current fork tree', (context) => {
  const root = mkdtempSync(path.join(tmpdir(), 'flow-builder-sync-test-'));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args: readonly string[]) =>
    execFileSync('git', ['-C', root, '-c', 'user.email=flow-builder@example.invalid', '-c', 'user.name=Flow Builder', '-c', 'commit.gpgsign=false', ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  const write = (file: string, content: string) => {
    const target = path.join(root, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  };
  git('init', '--quiet', '--template=');
  git('config', 'core.hooksPath', path.join(root, 'empty-hooks'));
  git('config', 'core.autocrlf', 'false');
  write('src/edit.ts', 'base edit\n');
  write('src/rename.ts', 'stable content for the rename\n');
  write('src/remove.ts', 'content to remove\n');
  write('src/features/audits/auditFixes.ts', 'original fixes\n');
  write('src/features/audits/auditScope.ts', 'original scope\n');
  git('add', '.');
  git('commit', '--quiet', '-m', 'base');
  const base = git('rev-parse', 'HEAD');
  write('src/edit.ts', 'upstream edit\n');
  renameSync(path.join(root, 'src/rename.ts'), path.join(root, 'src/renamed.ts'));
  rmSync(path.join(root, 'src/remove.ts'));
  write('src/new.ts', 'upstream addition\n');
  git('add', '.');
  git('commit', '--quiet', '-m', 'upstream tip');
  const tip = git('rev-parse', 'HEAD');
  write('apps/desktop/src/edit.ts', 'fork edit\n');
  write('apps/desktop/src/rename.ts', 'stable content for the rename\n');
  write('apps/desktop/src/remove.ts', 'content to remove\n');
  write('apps/desktop/src/features/audits/auditScope.ts', 'shared path owner\n');
  const missing = spawnSync(process.execPath, [checker, '--base', base, '--tip', tip], { cwd: root, encoding: 'utf8' });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Missing fork destination: src\/features\/audits\/auditFixes.ts -> apps\/desktop\/src\/features\/audits\/auditFixes.ts/);
  write('apps/desktop/src/features/audits/auditFixes.ts', 'edit gestures\n');
  const reportPath = path.join(root, 'report.json');
  const check = spawnSync(process.execPath, [checker, '--base', base, '--tip', tip, '--json', reportPath], { cwd: root, encoding: 'utf8' });
  assert.equal(check.status, 0, check.stderr);
  const report: unknown = JSON.parse(readFileSync(reportPath, 'utf8'));
  assert.ok(typeof report === 'object' && report !== null);
  assert.deepEqual(Reflect.get(report, 'statuses'), { M: 1, A: 1, D: 1, R: 1 });
  assert.equal(Reflect.get(report, 'forkOverlapCount'), 1);
  assert.equal(git('rev-parse', 'HEAD'), tip, 'check mode keeps the active branch');
  assert.equal(readFileSync(path.join(root, 'apps/desktop/src/edit.ts'), 'utf8'), 'fork edit\n');
  const reversed = spawnSync(process.execPath, [checker, '--base', tip, '--tip', base], { cwd: root, encoding: 'utf8' });
  assert.equal(reversed.status, 1);
  assert.match(reversed.stderr, /base must be an ancestor/);

  // Stage the collision directly so the fixture works on case-insensitive filesystems.
  git('config', 'core.ignorecase', 'false');
  const blob = git('rev-parse', 'HEAD:src/edit.ts');
  git('update-index', '--add', '--cacheinfo', '100644,' + blob + ',src/EDIT.ts');
  git('commit', '--quiet', '-m', 'case collision');
  const collision = spawnSync(process.execPath, [checker, '--base', base, '--tip', 'HEAD'], { cwd: root, encoding: 'utf8' });
  assert.equal(collision.status, 1);
  assert.match(collision.stderr, /both map to apps\/desktop\/src\/edit\.ts/i);
});
