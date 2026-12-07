// Fast feedback before launching development: use the same tools as CI,
// including structural tests that do not need a build or an Electron window.
import path from 'node:path';
import { repositoryRoot, runEslint, runSharedPackageTypeCheck, runSourcePathCheck, runTypeCheck } from './checks.mts';
import { runChild, type ChildResult } from './child.mts';
import { checkStudio } from './studioChecks.mts';
import { DESKTOP_PATH } from './workspaceLayout.mts';

const root = repositoryRoot();
const typesOnly = process.argv.includes('--types');
const lintOnly = process.argv.includes('--lint');
const packageTypesOnly = process.argv.includes('--package-types');
const lint = { name: 'ESLint', run: () => runEslint(root, [DESKTOP_PATH]) };
const packageTypes = { name: 'TypeScript (shared workspace packages)', run: () => runSharedPackageTypeCheck(root) };
const checks: readonly {
  readonly name: string;
  readonly run: () => ChildResult;
}[] = [
  { name: 'TypeScript (Desktop and shared workspace packages)', run: () => runTypeCheck(root) },
  ...(typesOnly
    ? []
    : [
        lint,
        {
          name: 'Prettier',
          run: () => runChild(process.execPath, [path.join(root, DESKTOP_PATH, 'scripts/policy/formatTree.mts'), '--check'], { cwd: root }),
        },
        {
          name: 'Repository policy',
          run: () => runChild(process.execPath, [path.join(DESKTOP_PATH, 'scripts/policy/scan.mts')], { cwd: root }),
        },
        { name: 'Test source paths', run: () => runSourcePathCheck(root) },
        { name: 'Studio compiler, lint and formatting', run: () => checkStudio(root, 'check') },
      ]),
];

const selected = lintOnly ? [lint] : packageTypesOnly ? [packageTypes] : checks;
for (const check of selected) {
  console.log(`[check:local] ${check.name}`);
  const result = check.run();
  if (result.status !== 0) {
    console.error(result.stdout + result.stderr);
    process.exitCode = 1;
    break;
  }
}
