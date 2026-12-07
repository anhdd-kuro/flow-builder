import fs from 'node:fs';
import path from 'node:path';
import { assert } from '../../../shared/core/assert';
import { hasSourceMarker, LOADER_RECOGNITION_LIMITS, recognizeLoader, type RecognizedSource } from '../../../shared/properties/cmsSources/loaderRecognition';
import type { GeneratedSourceKind } from '../../../shared/properties/cmsSources/sourceKinds';
import type { ContentCollection } from '../contentEntries';

/** Identify generated loaders using their config descriptor and the marker in the loader file. */
export function recognizeCollection(projectPath: string, collection: ContentCollection): RecognizedSource {
  assert(path.isAbsolute(projectPath), 'A collection is recognised in a project by its full path');
  return recognizeLoader(collection.loader, (relative, kind) => markerIn(projectPath, relative, kind));
}

function markerIn(projectPath: string, relative: string, kind: GeneratedSourceKind): boolean {
  const absolute = path.join(projectPath, relative);
  assert(absolute.startsWith(projectPath), 'A loader file sits inside its project');
  let handle: number | undefined;
  try {
    handle = fs.openSync(absolute, 'r');
    const buffer = Buffer.alloc(LOADER_RECOGNITION_LIMITS.markerCharsMax);
    const read = fs.readSync(handle, buffer, 0, buffer.length, 0);
    return hasSourceMarker(buffer.subarray(0, read).toString('utf8'), kind);
  } catch {
    // Only a readable file with the marker identifies a generated loader.
    return false;
  } finally {
    if (handle !== undefined) {
      fs.closeSync(handle);
    }
  }
}
