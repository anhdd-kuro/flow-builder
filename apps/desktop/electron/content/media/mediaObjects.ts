// Provider adapters expose a common set of object operations. The media service builds rename, order and uploads on it.
import { assert } from '../../../shared/core/assert';
import type { MediaFetch } from './mediaHttp';

/** Objects a folder rename or delete moves one by one; a bigger tree is the host dashboard's job. */
export const MEDIA_FOLDER_KEYS_MAX = 1000;

export interface StoredFile {
  readonly name: string;
  readonly sizeBytes: number | undefined;
  readonly modified: string | undefined;
}

/** One folder's own entries, as the host lists them. */
export interface StoredListing {
  readonly folders: readonly string[];
  readonly files: readonly StoredFile[];
  readonly truncated: boolean;
}

export interface MediaStore {
  /** The host's name, for messages: "R2", "Bunny Storage". */
  readonly host: string;
  list(folder: string): Promise<StoredListing>;
  /**
   * Every key below a folder, at any depth, up to `keysMax`: files as their
   * keys, folders as their path and a trailing slash. Throws past the bound,
   * so a caller never acts on part of a tree believing it is all of it.
   */
  keysUnder(folder: string, keysMax: number): Promise<readonly string[]>;
  /** An object's bytes, or undefined when it is not there. */
  read(key: string, bytesMax: number): Promise<Uint8Array | undefined>;
  write(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  copy(fromKey: string, toKey: string): Promise<void>;
  /** Deletes one object; an object already gone is not a failure. */
  remove(key: string): Promise<void>;
  createFolder(folder: string): Promise<void>;
  removeFolder(folder: string): Promise<void>;
  publicURL(key: string): string;
}

export interface StoreOptions {
  readonly fetch: MediaFetch;
  /** The clock S3 requests are signed with. */
  readonly now: () => Date;
}

/** The public address of a key: the base URL and each path segment encoded. */
export function publicURLOf(publicBaseUrl: string, key: string): string {
  assert(!publicBaseUrl.endsWith('/'), 'A public base URL has no trailing slash');
  assert(key.length > 0, 'A public URL names a file');
  return `${publicBaseUrl}/${key.split('/').map(encodeURIComponent).join('/')}`;
}

// The content types a browser needs to play or show a file from its public
// URL; anything else is served as bytes to download.
const CONTENT_TYPES: Readonly<Record<string, string>> = {
  aac: 'audio/aac',
  avif: 'image/avif',
  bmp: 'image/bmp',
  css: 'text/css',
  csv: 'text/csv',
  flac: 'audio/flac',
  gif: 'image/gif',
  ico: 'image/x-icon',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  js: 'text/javascript',
  json: 'application/json',
  m4a: 'audio/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  mp4: 'video/mp4',
  oga: 'audio/ogg',
  ogg: 'audio/ogg',
  ogv: 'video/ogg',
  opus: 'audio/opus',
  otf: 'font/otf',
  pdf: 'application/pdf',
  png: 'image/png',
  svg: 'image/svg+xml',
  ttf: 'font/ttf',
  txt: 'text/plain',
  vtt: 'text/vtt',
  wav: 'audio/wav',
  webm: 'video/webm',
  webp: 'image/webp',
  woff: 'font/woff',
  woff2: 'font/woff2',
  zip: 'application/zip',
};

export function contentTypeOf(name: string): string {
  const dot = name.lastIndexOf('.');
  const extension = dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
  return CONTENT_TYPES[extension] ?? 'application/octet-stream';
}
