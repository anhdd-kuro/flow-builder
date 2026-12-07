import { spawnSync } from 'node:child_process';

const UPSTREAM_REPOSITORY = 'flowtricks/stacki';
const UPSTREAM_ORIGIN = /^(?:https:\/\/github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)flowtricks\/stacki(?:\.git)?$/;

export const UPSTREAM_RELEASE_ONLY = 'This inherited release command targets upstream Stacki. Flow Builder release publishing is not configured.';

/** Require the upstream push destination because the inherited scripts use fixed GitHub and npm destinations. */
export function isUpstreamReleaseCheckout(environment: NodeJS.ProcessEnv): boolean {
  const repository = environment['GITHUB_REPOSITORY'];
  if (repository !== undefined && repository !== UPSTREAM_REPOSITORY) {
    return false;
  }
  const origin = spawnSync('git', ['remote', 'get-url', '--push', '--all', 'origin'], {
    encoding: 'utf8',
    env: environment,
    timeout: 5_000,
    maxBuffer: 16_384,
    windowsHide: true,
  });
  return origin.status === 0 && UPSTREAM_ORIGIN.test(origin.stdout.trim());
}
