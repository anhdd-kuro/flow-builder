import { parseStylexMarker, type StylexPadding } from '@flow-builder/core/style-source';
import { assert } from '../../../../shared/core/assert';
import type { StylexPreviewSelection } from '../../../../shared/properties/stylexPreview';
import type { UndoCommand } from './host';

export interface StylexSnapshot {
  readonly filePath: string;
  readonly before: string;
  readonly literal: StylexPadding;
}

export function stylexFilePath(projectPath: string, file: string): string {
  // Desktop takes an absolute path, while Studio's transport is already scoped to its project.
  return projectPath === '' ? file : projectPath.replace(/[\\/]+$/, '') + '/' + file;
}

export function stylexSnapshot(
  selection: StylexPreviewSelection,
  filePath: string,
  before: string,
  literal: StylexPadding | undefined,
): StylexSnapshot | undefined {
  const marker = parseStylexMarker(selection.marker);
  if (marker === undefined || !selection.direct || literal === undefined || selection.padding !== `${literal.value}px`) {
    return undefined;
  }
  return { filePath, before, literal };
}

export function parsePaddingInput(input: string): number | undefined {
  if (!/^\d+$/.test(input)) {
    return undefined;
  }
  const value = Number(input);
  return Number.isSafeInteger(value) ? value : undefined;
}

type WriteText = (input: { readonly filePath: string; readonly css: string; readonly base: string }) => Promise<unknown>;

export async function writeStylexPadding(
  snapshot: StylexSnapshot,
  value: number,
  host: {
    readonly write: WriteText;
    readonly recordUndo: (command: UndoCommand) => void;
    readonly label: string;
    readonly refresh?: (() => void) | undefined;
  },
): Promise<void> {
  const { before, filePath, literal } = snapshot;
  assert(Number.isSafeInteger(value), 'A StyleX padding edit uses a whole pixel value');
  assert(value >= 0, 'Padding cannot be negative');
  if (value === literal.value) {
    return;
  }
  const after = before.slice(0, literal.start) + String(value) + before.slice(literal.end);
  const write = async (base: string, css: string) => {
    await host.write({ filePath, base, css });
  };
  const restore = async (base: string, css: string) => {
    await write(base, css);
    host.refresh?.();
  };
  // Forward, undo and redo each expect the exact source version they were authored against.
  await write(before, after);
  host.recordUndo({ label: host.label, undo: () => restore(after, before), redo: () => restore(before, after) });
  host.refresh?.();
}
