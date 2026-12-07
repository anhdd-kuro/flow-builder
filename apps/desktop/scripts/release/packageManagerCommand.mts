/**
 * Start the package manager already owning the lifecycle. This works with the
 * standalone pnpm executable and the Node CLI installed by Corepack or npm.
 * Windows command shims require a shell, so accept the actual entry instead.
 */
export function packageManagerCommand(
  environment: NodeJS.ProcessEnv,
  nodePath: string,
): { readonly command: string; readonly prefix: readonly string[] } | undefined {
  const entry = environment['npm_execpath'];
  if (entry === undefined) {
    return undefined;
  }
  if (/\.c?js$/i.test(entry)) {
    return { command: nodePath, prefix: [entry] };
  }
  if (/(?:^|[/\\])pnpm(?:-native)?(?:\.exe)?$/i.test(entry)) {
    return { command: entry, prefix: [] };
  }
  return undefined;
}
