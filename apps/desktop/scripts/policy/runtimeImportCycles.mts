import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { assert } from './assert.mts';
import { DESKTOP_PATH, STUDIO_PATH, workspaceRoot } from './workspaceLayout.mts';

interface SourceProject {
  readonly directory: string;
  readonly sources: readonly string[];
  readonly config?: string;
  readonly extensions?: readonly string[];
  readonly exclude?: readonly string[];
}

const EXTENSIONS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'];

function workspaceTargets(root: string): readonly (readonly SourceProject[])[] {
  const desktop = path.join(root, DESKTOP_PATH);
  const packages = path.join(root, 'packages');
  const sourcePackages = fs
    .readdirSync(packages)
    .filter((name) => fs.existsSync(path.join(packages, name, 'src')))
    .map((name) => ({ directory: path.join(packages, name), sources: ['src'] }));
  const shared = { directory: desktop, sources: ['shared'], config: 'shared/tsconfig.build.json' };
  return [
    // The renderer consumes package source under its browser export conditions.
    [{ directory: desktop, sources: ['src'] }, shared, ...sourcePackages],
    [
      { directory: desktop, sources: ['electron'], config: 'electron/tsconfig.build.json', exclude: ['preload/**', 'previewClient/**'] },
      { directory: desktop, sources: ['electron/preload'], config: 'electron/tsconfig.preload.json' },
      { directory: desktop, sources: ['electron/previewClient'], config: 'electron/tsconfig.morph.json' },
      { directory: desktop, sources: ['scripts'], config: 'scripts/tsconfig.build.json', extensions: ['.ts'] },
      { directory: desktop, sources: ['scripts'], config: 'scripts/tsconfig.json', extensions: ['.mts', '.cts', '.js', '.mjs', '.cjs'] },
      shared,
      ...sourcePackages.map((project) =>
        fs.existsSync(path.join(project.directory, 'tsconfig.build.json')) ? { ...project, config: 'tsconfig.build.json' } : project,
      ),
    ],
    // Studio bundles generated copies, whose imports can differ from their Desktop sources.
    [
      {
        directory: path.join(root, STUDIO_PATH),
        sources: ['src', 'scripts', 'demo', 'vendor/stacki/src', 'vendor/stacki/electron', 'vendor/stacki/shared', 'vendor/stacki/scripts'],
      },
    ],
  ];
}

function projectOptions(config: string): ts.CompilerOptions {
  const diagnostic = (issue: ts.Diagnostic): string => ts.flattenDiagnosticMessageText(issue.messageText, '\n');
  const parsed = ts.getParsedCommandLineOfConfigFile(
    config,
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic(issue) {
        throw new Error(diagnostic(issue));
      },
    },
  );
  assert(parsed !== undefined, `Cannot read ${config}`);
  assert(parsed.errors.length === 0, parsed.errors.map(diagnostic).join('\n'));
  return parsed.options;
}

type Specifier = { readonly name: string; readonly mode: ts.ResolutionMode };

function runtimeImports(file: ts.SourceFile): readonly Specifier[] {
  const imports: Specifier[] = [];
  const record = (name: ts.Expression | undefined, mode: ts.ResolutionMode) => {
    if (name !== undefined && ts.isStringLiteralLike(name)) {
      imports.push({ name: name.text, mode });
    }
  };
  const visit = (node: ts.Node): void => {
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isImportTypeNode(node)) {
      return;
    }
    if (ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((modifier) => modifier.kind === ts.SyntaxKind.DeclareKeyword)) {
      return;
    }
    if (ts.isImportDeclaration(node)) {
      if (!node.importClause?.isTypeOnly) {
        record(node.moduleSpecifier, ts.ModuleKind.ESNext);
      }
    } else if (ts.isExportDeclaration(node)) {
      if (!node.isTypeOnly) {
        record(node.moduleSpecifier, ts.ModuleKind.ESNext);
      }
    } else if (ts.isImportEqualsDeclaration(node) && !node.isTypeOnly && ts.isExternalModuleReference(node.moduleReference)) {
      record(node.moduleReference.expression, ts.ModuleKind.CommonJS);
    } else if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        record(node.arguments[0], ts.ModuleKind.ESNext);
      } else if (ts.isIdentifier(node.expression) && node.expression.text === 'require') {
        record(node.arguments[0], ts.ModuleKind.CommonJS);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return imports;
}

function canonical(file: string): string {
  const normalized = path.normalize(file);
  return ts.sys.useCaseSensitiveFileNames ? normalized : normalized.toLowerCase();
}

type Graph = ReadonlyMap<string, ReadonlySet<string>>;

function projectEdges(project: SourceProject): Graph {
  const { directory, config = 'tsconfig.json', extensions = EXTENSIONS } = project;
  const options = projectOptions(path.join(directory, config));
  const cache = ts.createModuleResolutionCache(directory, canonical, options);
  const sourceOptions = { ...options, moduleResolution: ts.ModuleResolutionKind.Bundler };
  const sourceCache = ts.createModuleResolutionCache(directory, canonical, sourceOptions);
  const graph = new Map<string, Set<string>>();
  const scan = (file: string, parsed: ts.SourceFile) => {
    const edges = new Set<string>();
    for (const { name, mode } of runtimeImports(parsed)) {
      let target = ts.resolveModuleName(name, file, options, ts.sys, cache, undefined, mode).resolvedModule;
      // Node10 resolves Core through emitted declarations. The workspace package's exports identify their authored module.
      if (name.startsWith('@flow-builder/') && (!target || /\.d\.[cm]?ts$/.test(target.resolvedFileName))) {
        target = ts.resolveModuleName(name, file, sourceOptions, ts.sys, sourceCache, undefined, mode).resolvedModule;
      }
      if (target) {
        edges.add(canonical(target.resolvedFileName));
      }
    }
    graph.set(canonical(file), edges);
  };
  const emit: string[] = [];
  for (const source of project.sources) {
    const root = path.join(directory, source);
    assert(fs.statSync(root).isDirectory(), `Expected module source directory ${root}`);
    for (const file of ts.sys.readDirectory(root, extensions, ['**/node_modules/**', ...(project.exclude ?? [])])) {
      if (/\.d\.[cm]?ts$/.test(file)) {
        continue;
      }
      if (!options.verbatimModuleSyntax && /\.[cm]?tsx?$/.test(file)) {
        emit.push(file);
      } else {
        scan(file, ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest));
      }
    }
  }
  // The build compiler erases ordinary imports used only in type positions. Emit the selected sources together in
  // memory, with no diagnostics pass or dependency programs. External type re-exports should be marked "export type".
  if (emit.length > 0) {
    const program = ts.createProgram(emit, {
      ...options,
      types: [],
      noLib: true,
      noResolve: true,
      noCheck: true,
      noEmit: false,
      noEmitOnError: false,
      declaration: false,
      sourceMap: false,
    });
    program.emit(undefined, (out, text, _bom, _error, inputs) => {
      const input = inputs?.[0];
      if (input && /\.[cm]?jsx?$/.test(out)) {
        scan(input.fileName, ts.createSourceFile(out, text, ts.ScriptTarget.Latest));
      }
    });
    assert(
      emit.every((file) => graph.has(canonical(file))),
      `Missing JavaScript emit under ${directory}`,
    );
  }
  return graph;
}

/** Every back edge gets a concrete path. Each module and import is visited once during the search. */
export function runtimeImportCycles(projects: readonly SourceProject[], cache = new Map<SourceProject, Graph>()): readonly (readonly string[])[] {
  const graph = new Map<string, ReadonlySet<string>>();
  for (const project of projects) {
    const edges = cache.get(project) ?? projectEdges(project);
    cache.set(project, edges);
    for (const [file, imports] of edges) {
      graph.set(file, imports);
    }
  }
  const cycles: string[][] = [];
  const visited = new Set<string>();
  const active = new Map<string, number>();
  const stack: { readonly file: string; readonly edges: SetIterator<string> }[] = [];
  const enter = (file: string, edges: ReadonlySet<string>) => {
    active.set(file, stack.length);
    visited.add(file);
    stack.push({ file, edges: edges.values() });
  };
  for (const [file, edges] of graph) {
    if (visited.has(file)) {
      continue;
    }
    enter(file, edges);
    while (stack.length > 0) {
      const frame = stack.at(-1);
      assert(frame !== undefined, 'An active module has a stack frame');
      const edge = frame.edges.next();
      if (edge.done) {
        active.delete(frame.file);
        stack.pop();
        continue;
      }
      const start = active.get(edge.value);
      const next = graph.get(edge.value);
      if (start !== undefined) {
        cycles.push([...stack.slice(start).map((step) => step.file), edge.value]);
      } else if (next && !visited.has(edge.value)) {
        enter(edge.value, next);
      }
    }
  }
  return cycles;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const root = workspaceRoot();
  const cache = new Map<SourceProject, Graph>();
  const cycles = workspaceTargets(root).flatMap((projects) => runtimeImportCycles(projects, cache));
  for (const cycle of cycles) {
    console.error(cycle.map((file) => path.relative(root, file)).join(' -> '));
  }
  console.log(`Runtime import cycle check: ${cycles.length} cycle paths.`);
  process.exitCode = cycles.length === 0 ? 0 : 1;
}
