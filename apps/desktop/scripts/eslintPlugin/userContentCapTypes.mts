// A one-shot Oxlint run reads one stable TypeScript project per config. Editor buffers use a language service so
// an unsaved file and changes to its imports participate in exactly the same declaration lookup.
import path from 'node:path';
import ts from 'typescript';

export interface CapType {
  readonly checker: ts.TypeChecker;
  readonly node: ts.Node;
}

interface CapProject {
  readonly open: (file: string, text: string) => ts.Program | undefined;
}

function projectFor(config: string): CapProject {
  const cached = projects.get(config);
  if (cached !== undefined) {
    return cached;
  }
  const parsed = ts.getParsedCommandLineOfConfigFile(
    config,
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic(diagnostic) {
        throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
      },
    },
  );
  const errors = parsed?.errors.filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error);
  if (parsed === undefined || errors?.length) {
    const messages = errors?.map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')).join('\n');
    throw new Error(`Cannot read the content-cap lint project ${config}: ${messages ?? 'no configuration'}`);
  }
  let snapshot: ts.Program | undefined;
  let editor: CapProject | undefined;
  const project: CapProject = {
    open(file, text) {
      if (cliSnapshot) {
        snapshot ??= ts.createProgram(parsed.fileNames, parsed.options);
        if (snapshot.getSourceFile(file)?.text === text) {
          return snapshot;
        }
      }
      editor ??= editorProject(config, parsed.options);
      return editor.open(file, text);
    },
  };
  projects.set(config, project);
  return project;
}

const cliSnapshot = path.basename(process.argv[1] ?? '') === 'oxlint' && !process.argv.includes('--lsp');
const projects = new Map<string, CapProject>();

function editorProject(config: string, options: ts.CompilerOptions): CapProject {
  const roots = new Set<string>();
  // Oxlint may supply an unsaved editor buffer. Resolve references against that exact text while other
  // files use disk versions, so a changed imported constant invalidates the language service's old result.
  let activeFile = '';
  let activeText = '';
  const service = ts.createLanguageService({
    ...ts.sys,
    useCaseSensitiveFileNames: () => ts.sys.useCaseSensitiveFileNames,
    getCompilationSettings: () => options,
    getCurrentDirectory: () => path.dirname(config),
    getScriptFileNames: () => [...roots],
    getScriptVersion: (name) => (path.normalize(name) === activeFile ? activeText : String(ts.sys.getModifiedTime?.(name)?.getTime())),
    getScriptSnapshot: (name) => {
      const text = path.normalize(name) === activeFile ? activeText : ts.sys.readFile(name);
      return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text);
    },
    getDefaultLibFileName: ts.getDefaultLibFilePath,
  });
  return {
    open(file, text) {
      roots.add(file);
      activeFile = path.normalize(file);
      activeText = text;
      return service.getProgram();
    },
  };
}

export type CapLookup = (range: readonly [number, number]) => CapType | undefined;

/** Obtain the checker once when this file first needs declaration lookup. */
export function capTypesForFile(config: string, file: string, text: string): CapLookup {
  const project = projectFor(config);
  const program = project.open(file, text);
  const source = program?.getSourceFile(file);
  if (program === undefined || source === undefined || source.text !== text) {
    // A missing file or mismatched range cannot prove an exemption.
    return () => undefined;
  }
  const checker = program.getTypeChecker();
  return (range) => {
    const node = nodeAtRange(source, range);
    return node === undefined ? undefined : { node, checker };
  };
}

// ESTree and TypeScript use UTF-16 code-unit offsets. Match both ends, including after non-ASCII source text.
function nodeAtRange(source: ts.SourceFile, [start, end]: readonly [number, number]): ts.Node | undefined {
  let node: ts.Node | undefined = source;
  while (node !== undefined) {
    if (node.end === end && node.getStart(source) === start) {
      return node;
    }
    node = node.forEachChild((child) => (child.pos <= start && child.end >= end ? child : undefined));
  }
  return undefined;
}
