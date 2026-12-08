// A temporary package exercises the compiler's real path aliases, package exports and file extensions.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { runtimeImportCycles } from '../../../scripts/policy/runtimeImportCycles.mts';

test('runtime imports close a cycle through a re-export and an alias, while erased imports and declarations do not', (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-import-cycle-'));
  context.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const write = (name: string, source: string) => fs.writeFileSync(path.join(directory, name), source);
  fs.mkdirSync(path.join(directory, 'src'));
  write('package.json', JSON.stringify({ name: 'fixture', type: 'module', exports: { './view': './src/view.tsx' }, imports: { '#state': './src/state.ts' } }));
  write('tsconfig.json', JSON.stringify({ compilerOptions: { module: 'ESNext', moduleResolution: 'bundler', jsx: 'preserve', verbatimModuleSyntax: true } }));
  write('src/view.tsx', "export { state } from '#state'; export interface View {}");
  write('src/state.ts', "import type { View } from 'fixture/view'; export const state: View = {};");
  write('src/types.d.ts', "import 'fixture/view';");
  const cycles = () => runtimeImportCycles([{ directory, sources: ['src'] }]).map((files) => files.map((file) => path.basename(file)));
  assert.deepEqual(cycles(), []);
  for (const backEdge of [
    "import 'fixture/view'",
    "import { type View } from 'fixture/view'",
    "export * from './view.js'",
    "void import('./view.js')",
    "require('./view.js')",
    "class Page extends require('./view.js').Base {}",
    "import view = require('./view.js')",
  ]) {
    write('src/state.ts', `${backEdge}; export const state = {};`);
    assert.deepEqual(cycles(), [['state.ts', 'view.tsx', 'state.ts']], backEdge);
  }
  write('src/state.ts', "type View = typeof import('./view.js'); export const state = {};");
  assert.deepEqual(cycles(), []);
});

test('a build which erases types keeps only emitted runtime dependencies', (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-import-emit-'));
  context.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.mkdirSync(path.join(directory, 'src'));
  const write = (name: string, source: string) => fs.writeFileSync(path.join(directory, name), source);
  const base = { module: 'CommonJS', moduleResolution: 'node', target: 'ES2022' };
  write('tsconfig.build.json', JSON.stringify({ compilerOptions: { ...base, verbatimModuleSyntax: false } }));
  write('tsconfig.json', JSON.stringify({ compilerOptions: { module: 'ESNext', moduleResolution: 'bundler', verbatimModuleSyntax: true } }));
  write('src/view.ts', "import './state'; export interface View {} export const value = 3;");
  const scan = (config: string) => runtimeImportCycles([{ directory, sources: ['src'], config }]);
  for (const source of [
    "import { type View } from './view'; export type State = View;",
    "import { View } from './view'; export type State = View;",
    "export { type View } from './view';",
    "export { View } from './view';",
    "import { value } from './view'; export type State = typeof value;",
  ]) {
    write('src/state.ts', source);
    assert.equal(scan('tsconfig.build.json').length, 0, source);
    assert.equal(scan('tsconfig.json').length, 1, source);
  }
  for (const source of ["import './view';", "import { value } from './view'; export const state = value;", "export { value } from './view';"]) {
    write('src/state.ts', source);
    assert.equal(scan('tsconfig.build.json').length, 1, source);
  }
});
