import { createHash } from 'node:crypto';
import { assert } from '../../../vendor/stacki/shared/core/assert';
import { toDigest, toFilePath, toIntentId } from '../../../vendor/stacki/shared/core/brand';
import { toByteString } from '../../../vendor/stacki/shared/core/span';
import { toIntent, type Operation, type Placement } from '../../../vendor/stacki/shared/engine/intent';
import { planIntent } from '../../../vendor/stacki/shared/engine/planner';
import { indentedFragment } from '../../../vendor/stacki/shared/engine/planSupport';
import { insertedIndent, labelledSpan } from '../../../vendor/stacki/shared/engine/planTree';
import { parsePageResult } from '#flow-builder/core/page';
import { toAnchorRef } from '../../../vendor/stacki/shared/page/ref';
import { createSnapshot } from '../../../vendor/stacki/shared/page/snapshot';
import { projectPage } from '../../../vendor/stacki/shared/page/sourceProjection';
import { parsePage } from '../../../vendor/stacki/electron/parse/astroParser';
import type { ParserNode } from '../../../vendor/stacki/electron/parse/astroParserTypes';
import { nodeAt, type Edit } from './source';

// Use Desktop's source-preserving planner so moves, copies and removals share
// one whitespace policy. Studio applies its splices through the shared document.
export function sourcePlanner(source: string) {
  const bytes = Buffer.from(source);
  const projection = projectPage(source, parsePageResult(parsePage(source, { locs: true })));
  if (projection.tag !== 'valid') {
    throw new Error('Fix the source before editing its structure.');
  }
  const snapshot = createSnapshot({ path: toFilePath('/studio/source.astro'), bytes: toByteString(bytes), projection }, (value) =>
    toDigest(createHash('sha256').update(value).digest('hex')),
  );
  const located = (node: ParserNode) => {
    assert(node.start !== undefined, 'A structural target has a source start');
    assert(node.end !== undefined, 'A structural target has a source end');
    const start = Buffer.byteLength(source.slice(0, node.start));
    const end = Buffer.byteLength(source.slice(0, node.end));
    const projected = projection.nodes.find((item) => item.span.start === start && item.span.end === end && item.kind === node.kind);
    if (!projected) {
      throw new Error('Selection changed. Select the element again.');
    }
    return projected;
  };
  const anchor = (node: ParserNode) => {
    const projected = located(node);
    return toAnchorRef({
      span: projected.span,
      path: projected.path,
      expectedKind: projected.kind,
    });
  };
  // The node's source with its label, the comment the Navigator folds into its
  // row: what a duplicate copies, so the copy reads as its original does.
  const labelledText = (node: ParserNode): string => {
    const span = labelledSpan(snapshot.bytes, projection, located(node));
    assert(span.start <= span.end, 'A labelled span is ordered');
    return bytes.subarray(span.start, span.end).toString('utf8');
  };
  // Where the planner lands a node placed there, for its later lines.
  const indent = (node: ParserNode, placement: Placement): string => insertedIndent(snapshot.bytes, projection, located(node), placement);
  const plan = (node: ParserNode, operation: Operation): Edit[] => {
    const result = planIntent(
      { authored: snapshot, current: snapshot },
      toIntent({
        id: toIntentId('studio-structure'),
        file: snapshot.path,
        authoredChecksum: snapshot.checksum,
        anchor: anchor(node),
        operation,
      }),
    );
    if (!result.ok) {
      throw new Error(`Cannot edit this structure safely: ${result.error}`);
    }
    return result.value.splices.map((splice) => ({
      start: bytes.subarray(0, splice.range.start).toString('utf8').length,
      end: bytes.subarray(0, splice.range.end).toString('utf8').length,
      text: Buffer.from(splice.replacementBytes).toString('utf8'),
    }));
  };
  return { anchor, indent, labelledText, plan };
}

export function insertFragment(
  source: string,
  action: { readonly target: string; readonly placement?: 'before' | 'after' | 'inside' },
  fragment: string,
  empty: boolean,
): Edit {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const text = `${eol}${fragment}${eol}`;
  if (!action.target && empty) {
    return { start: source.length, end: source.length, text };
  }
  const target = nodeAt(source, action.target);
  const planner = sourcePlanner(source);
  const placement = !action.placement || action.placement === 'inside' ? 'last-child' : action.placement;
  // A printed fragment starts at column zero and ends its last line. The planner
  // places its first line and the gaps around it; the rest is indented to match.
  const printed = fragment.replace(/\r?\n$/, '');
  const edits = planner.plan(target, {
    tag: 'insert-node',
    placement,
    source: indentedFragment(printed, planner.indent(target, placement), eol),
  });
  assert(edits.length === 1, 'A markup insertion has one source splice');
  const edit = edits[0];
  assert(edit !== undefined, 'The insertion splice is present');
  return edit;
}
