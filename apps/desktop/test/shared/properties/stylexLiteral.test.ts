// Resolve a marked JSX use through its lexical bindings and pin only the numeric source span.
// Exercise ambiguous, dynamic and invalid source through the same public resolver used before a write.
import assert from 'node:assert/strict';
import test from 'node:test';
import { parseStylexSourceSnapshot } from '@flow-builder/core/style-source';
import { parseIpcPayload } from '#dist/shared/ipc/ipcPayloads.js';
import { resolveStylexPadding } from '#dist/shared/properties/stylexLiteral.js';

const MARKER = 'src/components/Card.tsx#styles.compact';
const IMPORT = "import * as stylex from '@stylexjs/stylex';";
const STYLES = 'const styles = stylex.create({ compact: { padding: 8 /* keep */, margin: 2 }, roomy: { padding: 16 } });';
const USE = `<article data-flow-builder-stylex="${MARKER}" {...stylex.props(styles.compact)} />`;
const CARD = `export const Card = () => ${USE};`;
const SOURCE = `${IMPORT}\n${STYLES}\n${CARD}`;

test('the Desktop resolver boundary accepts a source snapshot and rejects invalid payloads and spans', () => {
  const filePath = '/project/src/components/Card.tsx';
  assert.deepEqual(parseIpcPayload('style:readStylexSource', { filePath, marker: MARKER }), { filePath, marker: MARKER });
  assert.throws(() => parseIpcPayload('style:readStylexSource', { filePath, marker: 5 }));
  const literal = resolveStylexPadding(SOURCE, MARKER);
  assert.ok(literal);
  assert.deepEqual(parseStylexSourceSnapshot({ before: SOURCE, literal }), { before: SOURCE, literal });
  assert.equal(parseStylexSourceSnapshot({ before: SOURCE, literal: { ...literal, start: -1 } }), undefined);
  assert.equal(parseStylexSourceSnapshot({ before: SOURCE, literal: { ...literal, end: SOURCE.length + 1 } }), undefined);
  assert.equal(parseStylexSourceSnapshot({ before: SOURCE, literal: { ...literal, value: Infinity } }), undefined);
});

test('resolves the exact padding span while preserving comments and other variants', () => {
  const padding = resolveStylexPadding(SOURCE, MARKER);
  assert.ok(padding);
  assert.equal(padding.value, 8);
  assert.equal(SOURCE.slice(padding.start, padding.end), '8');
  const changed = SOURCE.slice(0, padding.start) + '12' + SOURCE.slice(padding.end);
  assert.equal(changed, SOURCE.replace('8 /* keep */', '12 /* keep */'));
});

test('accepts repeated instances of one authored JSX use and ignores comment and string decoys', () => {
  const source = `${IMPORT}\n${STYLES}\n/* ${USE} */\nconst unused = ${JSON.stringify(USE)};\nconst roomy = <article {...stylex.props(styles.roomy)} />;\nexport const Cards = () => [1, 2].map(() => ${USE});`;
  const padding = resolveStylexPadding(source, MARKER);
  assert.ok(padding);
  assert.equal(padding.value, 8);
});

test('fails closed on missing, conflicting, ambiguous or unmarked JSX', () => {
  for (const [label, source] of [
    ['non-intrinsic tag', SOURCE.replace('<article', '<CardSurface')],
    ['missing marker', SOURCE.replace(`data-flow-builder-stylex="${MARKER}"`, '')],
    ['different marker on use', SOURCE.replace(MARKER, 'src/components/Card.tsx#styles.roomy')],
    ['computed marker', SOURCE.replace(`"${MARKER}"`, `{${JSON.stringify(MARKER)}}`)],
    ['competing computed marker', `${SOURCE}\nconst other = <div data-flow-builder-stylex={external} />;`],
    ['duplicated attribute', SOURCE.replace('<article ', '<article data-flow-builder-stylex="other" ')],
    ['duplicated use', `${SOURCE}\nconst other = ${USE};`],
    ['extra spread', SOURCE.replace('{...stylex.props', '{...extra} {...stylex.props')],
    ['explicit inline style', SOURCE.replace('<article ', '<article style={{ padding: 8 }} ')],
    ['explicit className', SOURCE.replace('<article ', '<article className="special" ')],
    ['explicit class', SOURCE.replace('<article ', '<article class="special" ')],
    ['multiple style arguments', SOURCE.replace('props(styles.compact)', 'props(styles.compact, styles.roomy)')],
    ['different variant', SOURCE.replace('props(styles.compact)', 'props(styles.roomy)')],
    ['computed variant', SOURCE.replace('props(styles.compact)', 'props(styles["compact"])')],
    ['optional call', SOURCE.replace('stylex.props(', 'stylex.props?.(')],
    ['syntax error', `${SOURCE}\nconst broken = ;`],
  ] as const) {
    assert.equal(resolveStylexPadding(source, MARKER), undefined, label);
  }
});

test('fails closed when the StyleX namespace or styles binding has different provenance', () => {
  for (const [label, source] of [
    ['missing import', SOURCE.replace(IMPORT, '')],
    ['different package', SOURCE.replace('@stylexjs/stylex', './stylex')],
    ['type-only import', SOURCE.replace('import *', 'import type *')],
    ['aliased namespace', SOURCE.replaceAll('stylex.', 'sx.').replace('as stylex', 'as sx')],
    ['shadowed namespace', SOURCE.replace('Card = ()', 'Card = (stylex: OtherStylex)')],
    ['shadowed styles', SOURCE.replace('Card = ()', 'Card = (styles: OtherStyles)')],
    ['nested const', `${IMPORT}\nexport const Card = () => { ${STYLES} return ${USE}; };`],
    ['mutable binding', SOURCE.replace('const styles', 'let styles')],
    ['exported binding', SOURCE.replace('const styles', 'export const styles')],
    ['separate export', `${SOURCE}\nexport { styles };`],
    ['renamed export', `${SOURCE}\nexport { styles as sharedStyles };`],
    ['alias through const', SOURCE.replace('const styles =', 'const base =').replace(CARD, `const styles = base;\n${CARD}`)],
    ['duplicate top-level declaration', `${SOURCE}\n${STYLES}`],
    ['duplicate destructured name', `${SOURCE}\nconst { styles } = external;`],
    ['duplicate namespace import', `${SOURCE}\n${IMPORT}`],
    ['escaped styles', `${SOURCE}\nconst alias = styles;`],
    ['escaped variant', `${SOURCE}\nconst alias = styles.compact;`],
    ['write to variant', `${SOURCE}\nstyles.compact.padding = 9;`],
    ['non-StyleX consumer', `${SOURCE}\nexternal(styles.compact);`],
    ['namespace method replacement', `${SOURCE}\nstylex.create = external;`],
    ['escaped namespace', `${SOURCE}\nconst alias = stylex;`],
  ] as const) {
    assert.equal(resolveStylexPadding(source, MARKER), undefined, label);
  }
});

test('fails closed on ambiguous declarations or padding that cannot be replaced as a numeric literal', () => {
  for (const [label, source] of [
    ['spread style object', SOURCE.replace('compact: {', '...base, compact: {')],
    ['computed variant', SOURCE.replace('compact: {', '    [compact]: {')],
    ['duplicate variant', SOURCE.replace('roomy:', 'compact:')],
    ['spread declaration', SOURCE.replace('padding: 8', '...base, padding: 8')],
    ['duplicate declaration', SOURCE.replace('margin: 2', 'padding: 14')],
    ['computed property', SOURCE.replace('padding: 8', '["padding"]: 8')],
    ['conditional padding', SOURCE.replace('padding: 8', 'padding: { default: 8, ":hover": 12 }')],
    ['physical longhand', SOURCE.replace('margin: 2', 'paddingTop: 8')],
    ['logical longhand', SOURCE.replace('margin: 2', 'paddingBlockStart: 8')],
    ['compound padding', SOURCE.replace('padding: 8', 'padding: size + 8')],
    ['string padding', SOURCE.replace('padding: 8', 'padding: "8px"')],
    ['negative padding', SOURCE.replace('padding: 8', 'padding: -1')],
    ['nonfinite padding', SOURCE.replace('padding: 8', 'padding: 1e999')],
  ] as const) {
    assert.equal(resolveStylexPadding(source, MARKER), undefined, label);
  }
});
