import { readFileSync } from 'node:fs';

export type Destination =
  | { readonly kind: 'mapped'; readonly target: string }
  | { readonly kind: 'manual'; readonly targets: readonly string[]; readonly reason: string; readonly redirects?: Readonly<Record<string, string>> }
  | { readonly kind: 'generated'; readonly reason: string }
  | { readonly kind: 'unmapped' };

interface ManualFile {
  readonly targets: readonly string[];
  readonly reason: string;
}

interface ManualDirectory {
  readonly target: string;
  readonly reason: string;
}

export function loadMapping() {
  const paths = readMapping('paths.json');
  const rewrites = readMapping('rewrites.json');
  const base = requiredText(paths['base']);
  const files = pathMap(paths['files']);
  const directories = directoryRules(pathMap(paths['directories']));
  const manualFiles = rules(rewrites['files'], parseManualFile);
  const manualDirectories = directoryRules(rules(rewrites['directories'], parseManualDirectory));
  const generatedFiles = rules(rewrites['generatedFiles'], requiredText);
  const generatedDirectories = directoryRules(rules(rewrites['generatedDirectories'], requiredText));
  const redirects = rules(readMapping('redirects.json'), parseRedirects);

  return {
    base,
    find: (source: string): Destination => {
      validPath(source);
      const generated = generatedFiles.get(source) ?? prefixMatch(source, generatedDirectories)?.[1];
      if (generated !== undefined) {
        return { kind: 'generated', reason: generated };
      }
      const manual = manualFiles.get(source);
      const symbols = redirects.get(source);
      if (manual !== undefined) {
        return { kind: 'manual', ...manual, ...(symbols === undefined ? {} : { redirects: symbols }) };
      }
      const folder = prefixMatch(source, manualDirectories);
      if (folder !== undefined) {
        const [prefix, rule] = folder;
        return { kind: 'manual', targets: [rule.target + source.slice(prefix.length)], reason: rule.reason };
      }
      const directory = prefixMatch(source, directories);
      const target = files.get(source) ?? (directory === undefined ? undefined : directory[1] + source.slice(directory[0].length));
      if (symbols !== undefined) {
        const targets = new Set(Object.values(symbols).map((value) => value.slice(0, value.lastIndexOf('#'))));
        if (target !== undefined) {
          targets.add(target);
        }
        return { kind: 'manual', targets: [...targets], reason: 'This source has symbols with separate owners in the fork.', redirects: symbols };
      }
      return target === undefined ? { kind: 'unmapped' } : { kind: 'mapped', target };
    },
  };
}

function readMapping(name: string): Readonly<Record<string, unknown>> {
  const parsed: unknown = JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
  return object(parsed);
}

function object(value: unknown): Readonly<Record<string, unknown>> {
  if (!isMappingObject(value)) {
    throw new Error('Expected a mapping object.');
  }
  return value;
}

function isMappingObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error('Expected non-empty mapping text.');
  }
  return value;
}

function validPath(value: unknown): string {
  const file = requiredText(value);
  if (/[\u0000-\u001f\\:]/u.test(file) || file.split('/').some((part) => part === '' || part === '.' || part === '..' || part.toLowerCase() === '.git')) {
    throw new Error('Expected a repository-relative Git path: ' + file);
  }
  return file;
}

function rules<Value>(input: unknown, parse: (value: unknown) => Value): ReadonlyMap<string, Value> {
  return new Map(Object.entries(object(input)).map(([file, value]) => [validPath(file), parse(value)]));
}

function pathMap(input: unknown): ReadonlyMap<string, string> {
  return rules(input, validPath);
}

function directoryRules<Value>(input: ReadonlyMap<string, Value>): ReadonlyArray<readonly [string, Value]> {
  return [...input.entries()].sort(([left], [right]) => right.length - left.length);
}

function prefixMatch<Value>(source: string, directories: ReadonlyArray<readonly [string, Value]>): readonly [string, Value] | undefined {
  return directories.find(([prefix]) => source.startsWith(prefix + '/'));
}

function parseManualFile(value: unknown): ManualFile {
  const entry = object(value);
  const targets = entry['targets'];
  if (!Array.isArray(targets) || targets.length === 0) {
    throw new Error('A manual file must name at least one destination.');
  }
  return { targets: targets.map(validPath), reason: requiredText(entry['reason']) };
}

function parseManualDirectory(value: unknown): ManualDirectory {
  const entry = object(value);
  return { target: validPath(entry['target']), reason: requiredText(entry['reason']) };
}

function parseRedirects(value: unknown): Readonly<Record<string, string>> {
  const redirects = Object.entries(object(value)).map(([symbol, location]) => {
    const text = requiredText(location);
    const boundary = text.lastIndexOf('#');
    if (boundary < 1 || boundary === text.length - 1 || symbol.length === 0) {
      throw new Error('A symbol redirect must have a source name and a path#symbol destination.');
    }
    validPath(text.slice(0, boundary));
    return [symbol, text] as const;
  });
  return Object.fromEntries(redirects);
}
