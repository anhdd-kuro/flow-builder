// The refusal for a save over the data-file limit (dataFileLimit.ts), as one sentence the server sends and the editor shows. The
// server throws it, and its message reference travels in the error response, so the toast reads the same whether the editor caught
// the file before sending or the server refused it.
import { DATA_FILE_SAVE_MEGABYTES, isDataFile, sourceFits } from './dataFileLimit';
import { ReferencedError } from './referencedError';
import { MAX_SOURCE, string } from './primitiveValidation';
import type { Translator } from '../../vendor/stacki/shared/properties/i18n/messageRef';

const DATA_FILE_TOO_LARGE_MESSAGE = ['studio.dataFile.tooLarge', { size: DATA_FILE_SAVE_MEGABYTES }] as const;

/** "This file is too large to save from Studio (8 MB max)", with its reference for the editor's language. */
export function dataFileTooLarge(): ReferencedError {
  return new ReferencedError(...DATA_FILE_TOO_LARGE_MESSAGE);
}

/** A client-side refusal uses the same sentence as the server's translated message reference. */
export function dataFileTooLargeText(translate: Translator): string {
  return translate(...DATA_FILE_TOO_LARGE_MESSAGE);
}

/**
 * The text of a save, refused when it is over its file's limit. A data file over its limit gets the data-file sentence; every other
 * file keeps the check it had before (`string`, bounded by MAX_SOURCE), so its refusal is unchanged.
 */
export function savedSource(file: string, source: unknown): string {
  if (!isDataFile(file)) {
    return string(source, MAX_SOURCE);
  }
  if (typeof source !== 'string') {
    throw new Error('Invalid string');
  }
  if (!sourceFits(file, source)) {
    throw dataFileTooLarge();
  }
  return source;
}
