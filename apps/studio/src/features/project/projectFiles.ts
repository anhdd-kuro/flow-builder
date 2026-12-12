import { opendir, readFile, realpath, stat, mkdir, lstat } from 'node:fs/promises';
import path from 'node:path';
import { sourcePath, filePath } from '../../shared/validation';
import { isDataFile, sourceBytesMax } from '../../shared/dataFileLimit';
import { dataFileTooLarge } from '../../shared/dataFileRefusal';

export async function safePath(root: string, relative: string): Promise<string> {
  filePath(relative);
  return containedPath(root, relative);
}
async function containedPath(root: string, relative: string): Promise<string> {
  const absolute = path.resolve(root, relative);
  const canonicalRoot = await realpath(root);
  // Walk existing ancestors before creating anything. Reject symlinks rather than
  // allowing an uploaded/project-authored link to redirect a later write.
  let current = canonicalRoot;
  for (const segment of relative.split('/')) {
    current = path.join(current, segment);
    try {
      if ((await lstat(current)).isSymbolicLink()) {
        throw new Error('Symbolic links are not editable');
      }
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        break;
      }
      throw error;
    }
  }
  try {
    const actual = await realpath(absolute);
    if (!actual.startsWith(canonicalRoot + path.sep)) {
      throw new Error('Path is outside the project');
    }
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
      throw error;
    }
  }
  return absolute;
}
/** Whether Studio can open this file at all: every route refuses a path `filePath` refuses. */
export function supportedPath(relative: string): boolean {
  try {
    filePath(relative);
    return true;
  } catch {
    return false;
  }
}
/**
 * A path `walk` lists, whatever characters its name holds. For reading it, and for building a throwaway copy of the project to read:
 * what Studio may write in the project stays `safePath`'s. It stays under src/ or public/, with no dot segment and no link.
 */
export async function listedPath(root: string, relative: string): Promise<string> {
  const segments = relative.split('/');
  const inside = segments.length > 1 && (segments[0] === 'src' || segments[0] === 'public');
  // A backslash separates folders on Windows, where it could climb out through a segment.
  const clean = segments.every(
    (segment) => segment !== '' && !segment.startsWith('.') && !segment.includes('\0') && !segment.includes(path.sep === '/' ? '/' : '\\'),
  );
  if (!inside || !clean) {
    throw new Error('Invalid project path');
  }
  return containedPath(root, relative);
}
/** The text of a file `walk` lists, for a scan that has to see every file to be complete. */
export async function readListedSource(root: string, relative: string, bytesMax: number): Promise<string> {
  const absolute = await listedPath(root, relative);
  if ((await stat(absolute)).size > bytesMax) {
    throw new Error(`${relative} exceeds the scan limit`);
  }
  return readFile(absolute, 'utf8');
}
/** Whether Studio can edit this file: a path its routes accept, within its editing limit (a data file's is larger, dataFileLimit.ts). */
export async function editableSource(root: string, relative: string): Promise<boolean> {
  return supportedPath(relative) && (await stat(await safePath(root, relative))).size <= sourceBytesMax(relative);
}
export async function preparePath(root: string, relative: string) {
  const absolute = await safePath(root, relative);
  await mkdir(path.dirname(absolute), { recursive: true });
  return safePath(root, relative);
}
export async function readSource(root: string, relative: string): Promise<string> {
  sourcePath(relative);
  const absolute = await safePath(root, relative);
  // A data file opens up to the data-file limit, so a room can hold what a CMS save wrote; every other file keeps MAX_SOURCE.
  if ((await stat(absolute)).size > sourceBytesMax(relative)) {
    throw isDataFile(relative) ? dataFileTooLarge() : new Error('File exceeds 1 MB limit');
  }
  return readFile(absolute, 'utf8');
}
/** A source file's text for the scan, whole at any size: a large one must not stop the project from opening. */
export async function readScanSource(root: string, file: string): Promise<string> {
  sourcePath(file);
  return readFile(await safePath(root, file), 'utf8');
}

export async function walk(root: string, directory: string): Promise<string[]> {
  const queue = [directory];
  const files: string[] = [];
  // Links are skipped, so the walk visits each folder of the project once, however many there are.
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index];
    if (!current) {
      break;
    }
    let entries;
    try {
      entries = await opendir(path.join(root, current));
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        continue;
      }
      throw error;
    }
    for await (const entry of entries) {
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) {
        continue;
      }
      const relative = `${current}/${entry.name}`;
      if (entry.isDirectory()) {
        queue.push(relative);
      } else if (entry.isFile()) {
        files.push(relative);
      }
    }
  }
  return files.sort();
}
