import fs from 'node:fs';
import path from 'node:path';
import { runChild } from '../policy/child.mts';
import { COMMAND_CHARS_MAX, repositoryPath, tokenize, writeUnits } from './core.mts';
import { field, type HookPayload } from './payload.mts';

const MAPPING_SKILL = '.agents/skills/sync-upstream/SKILL.md';
const SOURCE_FILE = /\.[cm]?[jt]sx?$/;
// A removed declaration may need a redirect. Matching names keeps signature and initializer edits quiet.
const DECLARATION = /^(?:export\s+(?:default\s+)?)?(?:declare\s+)?(?:async\s+)?(?:function\*?|class|interface|type|enum|const|let|var)\s+([\w$]+)/gm;
const GIT_TIMEOUT_MS = 2_000;

export function upstreamMappingReminder(root: string, payload: HookPayload): string | undefined {
  if (!isStructuralEdit(root, payload)) {
    return undefined;
  }
  return `A file or declaration changed location or was removed. Check ${MAPPING_SKILL} and update the upstream path or symbol mapping when its Flow Builder destination changed.`;
}

function isStructuralEdit(root: string, payload: HookPayload): boolean {
  const cwd = payload.cwd ?? root;
  switch (payload.toolName) {
    case 'apply_patch': {
      const patch = payload.command ?? '';
      for (const section of patch.split(/^\*\*\* (?=(?:Add|Update|Delete) File: )/m)) {
        const [header = '', ...lines] = section.split(/\r?\n/);
        const match = /^(Delete|Update) File: (.+)$/.exec(header);
        const file = match?.[2];
        if (file === undefined || repositoryPath(root, cwd, file) === undefined) {
          continue;
        }
        if (match?.[1] === 'Delete' || lines.some((line) => line.startsWith('*** Move to: '))) {
          return true;
        }
        if (SOURCE_FILE.test(file) && diffRemovesDeclaration(lines)) {
          return true;
        }
      }
      return false;
    }
    case 'Edit':
    case 'MultiEdit': {
      if (!payload.paths.some((file) => SOURCE_FILE.test(file) && repositoryPath(root, cwd, file) !== undefined)) {
        return false;
      }
      const edits: unknown =
        payload.toolName === 'MultiEdit' && typeof payload.toolInput === 'object' && payload.toolInput !== null
          ? Reflect.get(payload.toolInput, 'edits')
          : [payload.toolInput];
      if (!Array.isArray(edits)) {
        return false;
      }
      const changes: readonly unknown[] = edits;
      return changes.some((edit) => {
        const before = field(edit, 'old_string');
        const after = field(edit, 'new_string');
        return before !== undefined && after !== undefined && declarationRemoved(before, after);
      });
    }
    case 'Write': {
      const files = payload.paths.map((file) => repositoryPath(root, cwd, file)).filter((file): file is string => file !== undefined && SOURCE_FILE.test(file));
      if (files.length === 0) {
        return false;
      }
      const diff = runChild('git', ['--literal-pathspecs', 'diff', '--no-ext-diff', '--no-textconv', '--no-color', '--unified=0', 'HEAD', '--', ...files], {
        cwd: root,
        timeoutMs: GIT_TIMEOUT_MS,
      });
      return diff.status === 0 && diffRemovesDeclaration(diff.stdout.split('\n'));
    }
    case 'Bash':
      return movedTrackedFile(root, cwd, payload.command ?? '');
    case undefined:
    default:
      return false;
  }
}

function declarationRemoved(before: string, after: string): boolean {
  const remaining = new Set(Array.from(after.matchAll(DECLARATION), (match) => match[1]));
  return Array.from(before.matchAll(DECLARATION)).some((match) => !remaining.has(match[1]));
}

function diffRemovesDeclaration(lines: readonly string[]): boolean {
  const before = lines.filter((line) => line.startsWith('-')).map((line) => line.slice(1));
  const after = lines.filter((line) => line.startsWith('+')).map((line) => line.slice(1));
  return declarationRemoved(before.join('\n'), after.join('\n'));
}

function movedTrackedFile(root: string, cwd: string, command: string): boolean {
  if (command.length > COMMAND_CHARS_MAX) {
    return false;
  }
  if (!/(?:^|[\s;&|])mv\s/.test(command)) {
    return false;
  }
  let directory = cwd;
  for (const unit of writeUnits(command)) {
    const words = tokenize(unit);
    const start = words[0] === 'rtk' ? (words[1] === 'proxy' ? 2 : 1) : 0;
    const directoryArgument = words[start + 1];
    if (words[start] === 'cd' && directoryArgument !== undefined) {
      const next = path.resolve(directory, directoryArgument);
      if (fs.statSync(next, { throwIfNoEntry: false })?.isDirectory() === true) {
        directory = next;
      }
      continue;
    }
    const operands = words[start] === 'mv' ? words.slice(start + 1) : words[start] === 'git' && words[start + 1] === 'mv' ? words.slice(start + 2) : [];
    const files = operands.filter((word) => !word.startsWith('-'));
    const target = files.at(-1);
    if (target === undefined || operands.includes('--dry-run') || (operands.includes('-n') && words[start] === 'git')) {
      continue;
    }
    const targetPath = repositoryPath(root, directory, target);
    if (targetPath === undefined || !fs.existsSync(path.join(root, targetPath))) {
      continue;
    }
    const sources = files
      .slice(0, -1)
      .map((file) => repositoryPath(root, directory, file))
      .filter((file) => file !== undefined);
    const missing = sources.filter((file) => !fs.existsSync(path.join(root, file)));
    if (missing.length > 0) {
      const tracked = runChild('git', ['--literal-pathspecs', 'ls-tree', '--name-only', 'HEAD', '--', ...missing], { cwd: root, timeoutMs: GIT_TIMEOUT_MS });
      if (tracked.status === 0 && tracked.stdout.length > 0) {
        return true;
      }
    }
    if (words[start] === 'git' && sources.length > 0) {
      // A case-only rename can leave the old spelling accessible on disk.
      const renamed = runChild('git', ['diff', '--cached', '--find-renames', '--name-status', '-z', '--diff-filter=R', 'HEAD', '--'], {
        cwd: root,
        timeoutMs: GIT_TIMEOUT_MS,
      });
      const entries = renamed.stdout.split('\0');
      if (renamed.status === 0 && entries.some((item, index) => /^R\d+$/.test(item) && sources.includes(entries[index + 1] ?? ''))) {
        return true;
      }
    }
  }
  return false;
}
