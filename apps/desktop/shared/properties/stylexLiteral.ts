import { parseStylexMarker, STYLEX_MARKER_ATTRIBUTE, type StylexPadding } from '@flow-builder/core/style-source';
import ts from 'typescript';

const STYLEX_MODULE = '@stylexjs/stylex';
const FILE_NAME = 'editable.tsx';

/** Resolve only a local, unambiguous numeric padding declaration used by the marked JSX. */
export function resolveStylexPadding(source: string, marker: string): StylexPadding | undefined {
  const sourceName = parseStylexMarker(marker);
  if (sourceName === undefined) {
    return undefined;
  }
  const { binding, variant } = sourceName;

  const file = ts.createSourceFile(FILE_NAME, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const program = singleFileProgram(file);
  if (program.getSyntacticDiagnostics(file).length > 0) {
    return undefined;
  }

  const bindings = topLevelBindings(file);
  if (bindings.filter((name) => name === binding).length !== 1 || bindings.filter((name) => name === 'stylex').length !== 1) {
    return undefined;
  }
  const nodes = sourceNodes(file);
  const use = markedUse(nodes, marker);
  if (use === undefined) {
    return undefined;
  }
  const checker = program.getTypeChecker();
  const declaration = usedDeclaration(use, binding, variant, checker);
  if (declaration === undefined || !topLevelConstant(file, declaration)) {
    return undefined;
  }
  if (nodes.some((node) => exposesStyleBinding(node, binding, declaration, checker) || exposesStylexImport(node, checker))) {
    return undefined;
  }

  const groups = stylexArgument(declaration.initializer, 'create', checker);
  if (groups === undefined || !ts.isObjectLiteralExpression(groups)) {
    return undefined;
  }
  const group = plainProperties(groups)?.get(variant);
  if (group === undefined || !ts.isObjectLiteralExpression(group)) {
    return undefined;
  }
  const properties = plainProperties(group);
  // An equal-valued side override can be invisible until the shorthand changes.
  if (properties === undefined || [...properties.keys()].some((name) => /^padding(?:[A-Z]|-)/.test(name))) {
    return undefined;
  }
  const literal = properties.get('padding');
  if (literal === undefined || !ts.isNumericLiteral(literal)) {
    return undefined;
  }

  const value = Number(literal.text);
  if (!Number.isFinite(value) || value < 0) {
    return undefined;
  }
  return { value, start: literal.getStart(file), end: literal.getEnd() };
}

function singleFileProgram(source: ts.SourceFile): ts.Program {
  // Bind identifiers locally. Imports are checked by their declaration without resolving or loading the project's dependencies.
  return ts.createProgram(
    [FILE_NAME],
    { noResolve: true, noLib: true, jsx: ts.JsxEmit.Preserve },
    {
      getSourceFile: (name) => (name === FILE_NAME ? source : undefined),
      getDefaultLibFileName: () => '',
      getCurrentDirectory: () => '',
      getCanonicalFileName: (name) => name,
      useCaseSensitiveFileNames: () => true,
      getNewLine: () => '\n',
      fileExists: (name) => name === FILE_NAME,
      readFile: (name) => (name === FILE_NAME ? source.text : undefined),
      writeFile: () => undefined,
    },
  );
}

function sourceNodes(file: ts.SourceFile): readonly ts.Node[] {
  // Visit each source node once, including JSX returned from a loop or render callback.
  const nodes: ts.Node[] = [file];
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (node === undefined) {
      break;
    }
    ts.forEachChild(node, (child) => {
      nodes.push(child);
    });
  }
  return nodes;
}

function markedUse(nodes: readonly ts.Node[], marker: string): ts.JsxOpeningLikeElement | undefined {
  let use: ts.JsxOpeningLikeElement | undefined;
  for (const node of nodes) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      let matchingAttributes = 0;
      let markerAttributes = 0;
      for (const attribute of node.attributes.properties) {
        if (!ts.isJsxAttribute(attribute) || !ts.isIdentifier(attribute.name) || attribute.name.text !== STYLEX_MARKER_ATTRIBUTE) {
          continue;
        }
        markerAttributes += 1;
        if (attribute.initializer === undefined || !ts.isStringLiteral(attribute.initializer)) {
          return undefined;
        }
        if (attribute.initializer.text === marker) {
          matchingAttributes += 1;
        }
      }
      if (matchingAttributes > 0) {
        if (markerAttributes !== 1 || use !== undefined) {
          return undefined;
        }
        use = node;
      }
    }
  }
  return use;
}

function topLevelBindings(file: ts.SourceFile): readonly string[] {
  // The TypeScript binder can give conflicting declarations separate symbols. Count the lexical bindings in the file too.
  const pending: ts.Node[] = [...file.statements];
  const names: string[] = [];
  for (let index = 0; index < pending.length; index += 1) {
    const node = pending[index];
    if (node === undefined) {
      break;
    }
    if (ts.isIdentifier(node)) {
      names.push(node.text);
    } else if (ts.isVariableStatement(node)) {
      for (const declaration of node.declarationList.declarations) {
        pending.push(declaration);
      }
    } else if (ts.isObjectBindingPattern(node) || ts.isArrayBindingPattern(node)) {
      for (const element of node.elements) {
        pending.push(element);
      }
    } else if (ts.isImportDeclaration(node)) {
      if (node.importClause !== undefined) {
        pending.push(node.importClause);
      }
    } else if (ts.isImportClause(node)) {
      if (node.name !== undefined) {
        pending.push(node.name);
      }
      if (node.namedBindings !== undefined) {
        pending.push(node.namedBindings);
      }
    } else if (ts.isNamedImports(node)) {
      for (const element of node.elements) {
        pending.push(element);
      }
    } else if (
      ts.isVariableDeclaration(node) ||
      ts.isBindingElement(node) ||
      ts.isNamespaceImport(node) ||
      ts.isImportSpecifier(node) ||
      ts.isImportEqualsDeclaration(node) ||
      ts.isFunctionDeclaration(node) ||
      ts.isClassDeclaration(node) ||
      ts.isEnumDeclaration(node) ||
      ts.isModuleDeclaration(node)
    ) {
      if (node.name !== undefined) {
        pending.push(node.name);
      }
    }
  }
  return names;
}

function exposesStyleBinding(node: ts.Node, binding: string, declaration: ts.VariableDeclaration, checker: ts.TypeChecker): boolean {
  if (ts.isExportSpecifier(node)) {
    return checker.getExportSpecifierLocalTargetSymbol(node)?.declarations?.includes(declaration) === true;
  }
  if (!ts.isIdentifier(node) || node.text !== binding || node === declaration.name || uniqueDeclaration(checker, node) !== declaration) {
    return false;
  }
  // A direct stylex.props argument consumes a compiled variant. Passing the binding or one of its variants around would admit aliases and writes.
  const member = node.parent;
  if (!ts.isPropertyAccessExpression(member) || member.expression !== node || member.questionDotToken !== undefined) {
    return true;
  }
  const call = member.parent;
  if (!ts.isCallExpression(call) || !call.arguments.includes(member)) {
    return true;
  }
  return stylexCall(call, 'props', checker) === undefined;
}

function exposesStylexImport(node: ts.Node, checker: ts.TypeChecker): boolean {
  if (!ts.isIdentifier(node) || node.text !== 'stylex' || !isStylexImport(node, checker)) {
    return false;
  }
  const member = node.parent;
  if (ts.isImportClause(member) || ts.isNamespaceImport(member)) {
    return false;
  }
  if (!ts.isPropertyAccessExpression(member) || member.expression !== node) {
    return true;
  }
  return !ts.isCallExpression(member.parent) || member.parent.expression !== member;
}

function usedDeclaration(use: ts.JsxOpeningLikeElement, binding: string, variant: string, checker: ts.TypeChecker): ts.VariableDeclaration | undefined {
  if (!ts.isIdentifier(use.tagName) || !/^[a-z][a-z0-9-]*$/.test(use.tagName.text)) {
    return undefined;
  }
  const spreads = use.attributes.properties.filter(ts.isJsxSpreadAttribute);
  if (spreads.length !== 1 || use.attributes.properties.some(conflictsWithStylex)) {
    return undefined;
  }

  const argument = stylexArgument(spreads[0]?.expression, 'props', checker);
  if (argument === undefined || !ts.isPropertyAccessExpression(argument) || argument.questionDotToken !== undefined || argument.name.text !== variant) {
    return undefined;
  }
  if (!ts.isIdentifier(argument.expression) || argument.expression.text !== binding) {
    return undefined;
  }
  const declaration = uniqueDeclaration(checker, argument.expression);
  return declaration !== undefined && ts.isVariableDeclaration(declaration) ? declaration : undefined;
}

function conflictsWithStylex(attribute: ts.JsxAttributeLike): boolean {
  return ts.isJsxAttribute(attribute) && ts.isIdentifier(attribute.name) && /^(?:class|className|style)$/i.test(attribute.name.text);
}

function uniqueDeclaration(checker: ts.TypeChecker, identifier: ts.Identifier): ts.Declaration | undefined {
  const declarations = checker.getSymbolAtLocation(identifier)?.declarations;
  return declarations?.length === 1 ? declarations[0] : undefined;
}

function topLevelConstant(file: ts.SourceFile, declaration: ts.VariableDeclaration): boolean {
  const list = declaration.parent;
  if (!ts.isVariableDeclarationList(list) || !ts.isVariableStatement(list.parent) || list.parent.parent !== file) {
    return false;
  }
  if (list.parent.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) {
    return false;
  }
  return (list.flags & ts.NodeFlags.Const) !== 0;
}

function stylexArgument(expression: ts.Expression | undefined, method: 'create' | 'props', checker: ts.TypeChecker): ts.Expression | undefined {
  if (expression === undefined || !ts.isCallExpression(expression) || expression.arguments.length !== 1) {
    return undefined;
  }
  return stylexCall(expression, method, checker)?.arguments[0];
}

function stylexCall(expression: ts.CallExpression, method: 'create' | 'props', checker: ts.TypeChecker): ts.CallExpression | undefined {
  if (expression.questionDotToken !== undefined) {
    return undefined;
  }
  const member = expression.expression;
  if (!ts.isPropertyAccessExpression(member) || member.name.text !== method || member.questionDotToken !== undefined) {
    return undefined;
  }
  const namespace = member.expression;
  if (!ts.isIdentifier(namespace) || namespace.text !== 'stylex') {
    return undefined;
  }
  return isStylexImport(namespace, checker) ? expression : undefined;
}

function isStylexImport(identifier: ts.Identifier, checker: ts.TypeChecker): boolean {
  const declaration = uniqueDeclaration(checker, identifier);
  const clause = declaration !== undefined && ts.isNamespaceImport(declaration) ? declaration.parent : declaration;
  if (clause === undefined || !ts.isImportClause(clause) || clause.isTypeOnly) {
    return false;
  }
  const module = clause.parent.moduleSpecifier;
  return ts.isStringLiteral(module) && module.text === STYLEX_MODULE;
}

function plainProperties(object: ts.ObjectLiteralExpression): Map<string, ts.Expression> | undefined {
  const properties = new Map<string, ts.Expression>();
  for (const property of object.properties) {
    if (!ts.isPropertyAssignment(property) || !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))) {
      return undefined;
    }
    const name = property.name.text;
    if (name === '__proto__' || properties.has(name)) {
      return undefined;
    }
    properties.set(name, property.initializer);
  }
  return properties;
}
