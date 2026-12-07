import path from 'node:path';

export const DESKTOP_PATH = 'apps/desktop';
export const STUDIO_PATH = 'apps/studio';
export const SHARED_PACKAGE_PATHS = ['packages/core', 'packages/ui', 'packages/editor'] as const;

export function workspaceRoot(): string {
  return path.resolve(import.meta.dirname, '../../../..');
}

export function desktopRelative(file: string): string {
  return file.startsWith(DESKTOP_PATH + '/') ? file.slice(DESKTOP_PATH.length + 1) : file;
}

export function sharedPackagePath(file: string): (typeof SHARED_PACKAGE_PATHS)[number] | undefined {
  return SHARED_PACKAGE_PATHS.find((directory) => file.startsWith(`${directory}/`));
}
