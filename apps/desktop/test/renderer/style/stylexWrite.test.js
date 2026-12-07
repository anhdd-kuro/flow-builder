// Verify a marked StyleX padding edit changes only the selected token and uses an exact base for save, undo and redo.
const assert = require('node:assert/strict');
const test = require('node:test');
const load = require('../../helpers/rendererModule');

const { resolveStylexPadding } = load('shared/properties/stylexLiteral.ts');
const { parsePaddingInput, stylexSnapshot, writeStylexPadding } = load('src/features/style/model/stylexWrite.ts');
const filePath = 'src/components/Card.tsx';
const marker = filePath + '#styles.compact';
const before = `import * as stylex from '@stylexjs/stylex';
const styles = stylex.create({ compact: { padding: 8 }, roomy: { padding: 8 } });
export const Card = () => <article data-flow-builder-stylex="${marker}" {...stylex.props(styles.compact)} />;
`;
const selection = { marker, occurrence: 1, direct: true, padding: '8px' };
const literal = resolveStylexPadding(before, marker);

test('a mismatched rendered value or island module leaves the property read-only', () => {
  assert.ok(stylexSnapshot(selection, filePath, before, literal));
  assert.equal(stylexSnapshot({ ...selection, padding: '9px' }, filePath, before, literal), undefined);
  assert.equal(stylexSnapshot({ ...selection, direct: false }, filePath, before, literal), undefined);
  assert.equal(stylexSnapshot(selection, filePath, before, undefined), undefined);
  assert.equal(parsePaddingInput('12'), 12);
  for (const invalid of ['-1', '1.5', '1;foo()', 'Infinity', '9007199254740992', '']) {
    assert.equal(parsePaddingInput(invalid), undefined);
  }
});

test('save, undo and redo compare the exact source and preserve unrelated variants', async () => {
  const snapshot = stylexSnapshot(selection, filePath, before, literal);
  let disk = before;
  const commands = [];
  const write = async (request) => {
    assert.equal(request.filePath, filePath);
    if (request.base !== disk) {
      throw new Error('stale source');
    }
    disk = request.css;
  };
  const host = { write, recordUndo: (command) => commands.push(command), label: 'StyleX padding' };
  await writeStylexPadding(snapshot, 12, host);
  const after = before.replace('compact: { padding: 8 }', 'compact: { padding: 12 }');
  assert.equal(disk, after);
  assert.equal(commands.length, 1);
  await commands[0].undo();
  assert.equal(disk, before);
  await commands[0].redo();
  assert.equal(disk, after);
  await assert.rejects(writeStylexPadding(snapshot, 16, host), /stale source/);
  assert.equal(commands.length, 1);
  disk += '\n// an external edit';
  await assert.rejects(commands[0].undo(), /stale source/);
  assert.equal(disk, after + '\n// an external edit');
});
