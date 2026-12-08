import { isCanvasPage } from '../../../vendor/stacki/shared/properties/defaultsCanvas';
import { spacingHover } from '../preview/spacingHover';
import { LockedSettings } from './LockedSettings';
import { useEffect, useMemo } from 'react';
import StylePanel from '../../../vendor/stacki/src/features/style/StylePanel';
import { StylexSelectionPanel } from '../../../vendor/stacki/src/features/style/embed/StylexSelectionPanel';
import { useCodeAccess } from '../../../vendor/stacki/src/ui/CodeAccess';
import PanelBoundary from '../../../vendor/stacki/src/ui/PanelBoundary';
import type { StylexPreviewSelection } from '../../../vendor/stacki/shared/properties/stylexPreview';
import { parsePageTree } from '#flow-builder/core/page';
import type { SharedDocument } from '../collaboration/useDocument';
import { nodeTextEdit } from './settingsEdits';
import { attributeEdit } from '../source/source';
import { addStyleClass, removeStyleClass } from './styleClassEdit';
import { addStyleBlockSource } from './styleBlockEdit';
import type { ParserNode } from '../source/source';
import type { OutlineState } from '../preview/outlineState';
import { canvasPath } from '../../shared/canvasPath';
import type { LengthUnit } from '../../../vendor/stacki/shared/properties/lengthUnit';

export function StyleSettings({
  document,
  nodes,
  selected,
  classes,
  lengthUnit,
  select,
  device,
  report,
  preview,
  stylex,
}: {
  readonly document: SharedDocument;
  readonly nodes: readonly ParserNode[];
  readonly selected: string;
  readonly classes: readonly string[];
  /** What the panel writes lengths in, from the project scan: rem in a Lumos project. */
  readonly lengthUnit: LengthUnit | undefined;
  readonly select: (id: string) => void;
  readonly device: string;
  readonly report: (error: unknown) => void;
  readonly preview: OutlineState;
  readonly stylex: StylexPreviewSelection | undefined;
}) {
  const canEditCode = useCodeAccess();
  useEffect(() => () => spacingHover.set(undefined), []);
  const model = useMemo(() => ({ nodes: parsePageTree(nodes) }), [nodes]);
  const path = canvasPath(document.file, selected);
  const notice = document.selectionNotice;
  if (notice === undefined && stylex !== undefined) {
    return (
      <PanelBoundary name="The Style panel" resetKey={selected}>
        <StylexSelectionPanel selection={stylex} projectPath="" readOnly={!canEditCode} onRecordUndo={document.recordCommand} />
      </PanelBoundary>
    );
  }
  return notice ? (
    <LockedSettings notice={notice} report={report} />
  ) : (
    <PanelBoundary name="The Style panel" resetKey={selected}>
      <StylePanel
        project={{ path: 'studio' }}
        model={model}
        node={{ id: selected }}
        device={device}
        openFilePath={document.file}
        openFileKind={isCanvasPage(document.file) ? 'page' : 'component'}
        projectClasses={classes}
        lengthUnit={lengthUnit}
        renderedClasses={preview.selected?.id === path ? preview.classes[path]?.[preview.selected.occurrence ?? 0] : []}
        historyTick={document.revision}
        onSelectNode={select}
        pathOf={(id) => canvasPath(document.file, id)}
        onWriteStyleNode={(target, css) => {
          if (target.filePath && target.filePath !== document.file) {
            return false;
          }
          try {
            document.edit(nodeTextEdit(document.text.toString(), target.nodeId, css));
            return true;
          } catch (error) {
            report(error);
            return false;
          }
        }}
        onAddClass={async (name) => {
          try {
            const source = document.text.toString();
            document.replaceSource(addStyleClass(source, selected, name));
            await document.whenSaved();
            return { tag: 'applied' };
          } catch (error) {
            return { tag: 'refused', message: String(error) };
          }
        }}
        onRemoveClass={async (name, nodeId) => {
          // A chip selected, then Delete: the same removal Desktop makes, refusals included,
          // on the element the panel shows (StylePanel passes its id).
          try {
            const removal = removeStyleClass(document.text.toString(), nodeId, name);
            if (removal.tag === 'refused') {
              report(new Error(removal.message));
              return { tag: 'refused', message: removal.message };
            }
            document.replaceSource(removal.source);
            await document.whenSaved();
            return { tag: 'applied' };
          } catch (error) {
            return { tag: 'refused', message: error instanceof Error ? error.message : String(error) };
          }
        }}
        onAddStyleBlock={async (request) => {
          try {
            document.replaceSource(addStyleBlockSource(document.text.toString(), document.file, selected, request));
            await document.whenSaved();
            return { tag: 'applied' };
          } catch (error) {
            return { tag: 'refused', message: error instanceof Error ? error.message : String(error) };
          }
        }}
        onSetInlineStyle={(nodeId, style) => {
          // Desktop's own write: the attribute's whole next text, or removed (inlineTarget.ts).
          try {
            document.edit(attributeEdit(document.text.toString(), nodeId, 'style', style?.value, style?.type === 'expr'));
          } catch (error) {
            report(error);
          }
        }}
        onSpacingHover={spacingHover.set}
        onRecordUndo={(command) => document.recordCommand(command)}
      />
    </PanelBoundary>
  );
}
