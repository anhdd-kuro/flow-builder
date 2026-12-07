// Desktop and Studio use the same listing access rules, including when a build check makes a source read-only.
import { assert } from '../../../shared/core/assert';
import { kindAccess, type CollectionSource, COLLECTION_SOURCE_LIMITS } from '../../../shared/properties/cmsSources/collectionSource';
import { csvFieldKeyOf } from '../../../shared/properties/dataSources/csv/csvFieldKeys';
import { cmsSourcePath } from '../../lib/contentPaths';
import type { ContentCollection, ListResult } from '../contentEntries';
import { checkBuild, type ParserRunner } from './buildCheck';
import { recognizeCollection } from './collectionRecognition';
import { webSourceInfoOf } from './webRefresh';

/** The access the collection's listing gets: its kind's, narrowed by what the listing found. */
export function collectionSourceOf(projectPath: string, collection: ContentCollection, listed: ListResult): CollectionSource | undefined {
  const recognized = recognizeCollection(projectPath, collection);
  if (recognized.kind === 'unlisted') {
    return undefined;
  }
  const skippedRows = Math.min(listed.skippedRows ?? 0, COLLECTION_SOURCE_LIMITS.rowsCountMax);
  if (listed.buildCheck === 'threw') {
    const detail = (listed.failure ?? '').slice(0, COLLECTION_SOURCE_LIMITS.detailCharsMax);
    return { kind: recognized.kind, access: { kind: 'read', reason: 'parser-failed', detail }, skippedRows };
  }
  const access = kindAccess(recognized.kind);
  // The page address column's field key, as the loader names it (csvFieldKeys of a lone name; a header that repeats
  // a key is rare enough that the host's own refusal covers it).
  const address = recognized.kind === 'csv-file' ? { addressField: csvFieldKeyOf(recognized.config.idColumn) } : {};
  // A web source's address, when its rows were fetched and whether a refresh failed since (webRefresh.ts): the
  // header's Refresh tooltip, stale tag and menu all read it.
  const info = webSourceInfoOf(projectPath, collection.name, recognized);
  const web = info === undefined ? {} : { web: info };
  if (access.kind === 'edit' && listed.readOnly) {
    // An editable kind whose rows Stacki cannot safely write right now (the build reads the file differently).
    return { kind: recognized.kind, access: { kind: 'read', reason: 'differs-from-build' }, skippedRows, ...address };
  }
  return { kind: recognized.kind, access, skippedRows, ...address, ...web };
}

/** Whether the collection is listed in the CMS panel at all: every recognised kind, never one with no loader. */
export function isListedSource(projectPath: string, collection: ContentCollection): boolean {
  return recognizeCollection(projectPath, collection).kind !== 'unlisted';
}

/**
 * The collections with the build's rows attached to every file() collection that has a parser. Without a runner (a
 * host that cannot run the config, a test) the collections come back as they were and Stacki's own reading stands.
 */
export async function withBuildChecks(
  projectPath: string,
  collections: readonly ContentCollection[],
  run: ParserRunner | undefined,
): Promise<readonly ContentCollection[]> {
  if (run === undefined) {
    return collections;
  }
  const checked: ContentCollection[] = [];
  for (const collection of collections) {
    const loader = collection.loader;
    if (loader?.kind === 'file' && loader.parser === true && typeof loader.file === 'string') {
      const absolute = cmsSourcePath(projectPath, loader.file.replace(/^\.\//, ''));
      const build = await checkBuild(run, { collection: collection.name, projectPath, absolute });
      checked.push({ ...collection, build });
    } else {
      checked.push(collection);
    }
  }
  assert(checked.length === collections.length, 'Every collection is kept through the build check');
  return checked;
}
