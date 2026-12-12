// What a Studio release carries. `demo/` is not here on purpose: the static demo ships
// as separate release assets, so an install can never contain it (test/demoRelease.test.ts).
export const RELEASE_DIRECTORIES = ['src', 'scripts', 'vendor', 'docs', 'templates'] as const satisfies readonly string[];

// Files inside the release directories that only the repository uses. Each costs a file against
// the count installed clients enforce (releaseBundle.ts), and nothing an install runs or type
// checks imports them; demoRelease.test.ts holds that no shipped file imports one.
//   - buildDemoAssets.ts and demoAssets.ts build the demo, which imports from `demo/`; an install
//     has no `demo/`, so shipping the builder would fail its type check (1.0.16 caught this).
//   - createStacki/ is the create-stacki package; the root build bundles it for npm.
//     Its auth config editor is bundled there too. Installed Studio reads config but does not use that editor.
//   - auditStyleParity.ts compares against an upstream Stacki checkout an install does not have.
//   - The release verifies the assembled vendor tree instead of regenerating it, so it does not need
//     the workspace source inventory, catalog bundler or vendor synchronization code.
//   - The release tooling (release*.ts and the tracking scan it runs) builds this file; an
//     install updates from a release and never builds one (projectScripts.ts has no such step).
//   - The vendored lint rules and their allowlist are used only by the repository lint configs, which the
//     release does not carry, and an install's scripts have no lint step (projectScripts.ts).
export const RELEASE_EXCLUDED_FILES = [
  // Repository documentation and the unused GitHub search client are outside the installed editor.
  'docs/architecture.md',
  'docs/releases.md',
  'docs/style-panel-parity.md',
  'scripts/auditStyleParity.ts',
  'scripts/buildDemoAssets.ts',
  'scripts/catalogBundle.ts',
  'scripts/createStacki/cli.ts',
  'scripts/createStacki/options.ts',
  'scripts/createStacki/project.ts',
  'scripts/createStacki/prompter.ts',
  'scripts/createStacki/signIn.ts',
  'scripts/demoAssets.ts',
  'scripts/noTracking.ts',
  'scripts/noTrackingTree.ts',
  'scripts/release.ts',
  'scripts/releaseBundle.ts',
  'scripts/releaseComments.ts',
  'scripts/releaseFiles.ts',
  'scripts/shared-source.json',
  'scripts/vendorSync.ts',
  // Only the repository's type-aware linter discovers this config. The installed check runs tsconfig.worker.json directly.
  'src/cloudflare/tsconfig.json',
  'src/features/roles/githubUserSearchClient.ts',
  'vendor/stacki/scripts/eslintPlugin/noEnum.mts',
  'vendor/stacki/scripts/eslintPlugin/noFixedUserContentCap.mts',
  'vendor/stacki/scripts/eslintPlugin/noNativeSelect.mts',
  'vendor/stacki/scripts/eslintPlugin/noNativeTitle.mts',
  'vendor/stacki/scripts/eslintPlugin/userContentCapTypes.mts',
  'vendor/stacki/shared/ipc/studioAuthConfigFile.ts',
  'vendor/stacki/test/helpers/userContentCapAllowlist.json',
] as const satisfies readonly string[];

export const RELEASE_FILES = [
  'package.json',
  'package-lock.json',
  'Dockerfile',
  '.dockerignore',
  '.gitignore',
  'tsconfig.json',
  'tsconfig.worker.json',
  'README.md',
  'AGENTS.md',
  'LICENSE',
] as const satisfies readonly string[];
