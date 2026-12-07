import { parseStylexMarker } from '@flow-builder/core/style-source';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { StylexPreviewSelection } from '../../../../shared/properties/stylexPreview';
import { styleTransport } from '../../../ipc/editorEnvironment';
import { cleanError } from '../../../lib/cleanError';
import { useTranslate } from '../../../lib/i18n/useTranslate';
import { CodeInline } from '../../../ui/CodeBlock';
import { ErrorToast } from '../../../ui/ErrorToast';
import type { UndoCommand } from '../model/host';
import { parsePaddingInput, stylexFilePath, stylexSnapshot, writeStylexPadding, type StylexSnapshot } from '../model/stylexWrite';

type SnapshotState =
  | { readonly kind: 'ready'; readonly selection: StylexPreviewSelection; readonly snapshot: StylexSnapshot }
  | { readonly kind: 'read-only'; readonly selection: StylexPreviewSelection }
  | { readonly kind: 'saved'; readonly selection: StylexPreviewSelection };

interface Props {
  readonly selection: StylexPreviewSelection;
  readonly projectPath: string;
  readonly readOnly: boolean;
  readonly onRecordUndo?: ((command: UndoCommand) => void) | undefined;
  readonly onRefresh?: (() => void) | undefined;
}

/** A descendant of an Astro island has a style source of its own. It never borrows the Astro parent's CSS editor. */
export function StylexSelectionPanel({ selection, projectPath, readOnly, onRecordUndo, onRefresh }: Props) {
  const translate = useTranslate();
  const [state, setState] = useState<SnapshotState>();
  const [draft, setDraft] = useState('');
  const [failure, setFailure] = useState<{ readonly selection: StylexPreviewSelection; readonly message: string }>();
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const marker = parseStylexMarker(selection.marker);
  const filePath = marker === undefined ? undefined : stylexFilePath(projectPath, marker.file);
  const shown = state?.selection === selection ? state : undefined;
  const writable = !readOnly && onRecordUndo !== undefined;
  const parsed = parsePaddingInput(draft);

  useEffect(() => {
    setFailure(undefined);
    if (!writable || filePath === undefined || !selection.direct) {
      setState({ kind: 'read-only', selection });
      return;
    }
    let current = true;
    void styleTransport.readStylexSource(filePath, selection.marker).then(
      (source) => {
        if (!current) {
          return;
        }
        const snapshot = source === undefined ? undefined : stylexSnapshot(selection, filePath, source.before, source.literal);
        if (snapshot === undefined) {
          setState({ kind: 'read-only', selection });
          return;
        }
        setDraft(String(snapshot.literal.value));
        setState({ kind: 'ready', snapshot, selection });
      },
      () => {
        if (current) {
          setState({ kind: 'read-only', selection });
        }
      },
    );
    return () => {
      current = false;
    };
  }, [filePath, selection, writable]);

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (shown?.kind !== 'ready' || !writable || onRecordUndo === undefined || parsed === undefined || inFlight.current) {
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setFailure(undefined);
    void writeStylexPadding(shown.snapshot, parsed, {
      write: styleTransport.writeStyleFile,
      recordUndo: onRecordUndo,
      label: translate('style.stylex.undo'),
      refresh: onRefresh,
    })
      .then(() => {
        setState((latest) => (latest === shown ? { kind: 'saved', selection } : latest));
      })
      .catch((error: unknown) => {
        setState((latest) => (latest === shown ? { kind: 'read-only', selection } : latest));
        setFailure({ selection, message: cleanError(error) });
      })
      .finally(() => {
        inFlight.current = false;
        setSaving(false);
      });
  };

  return (
    <section className="props-empty">
      <strong>StyleX</strong>
      {marker === undefined ? undefined : (
        <p>
          <CodeInline text={marker.file} /> · <CodeInline text={`${marker.binding}.${marker.variant}.padding`} />
        </p>
      )}
      {shown?.kind === 'saved' ? undefined : <p>{translate('style.stylex.preview', { instance: selection.occurrence + 1, value: selection.padding })}</p>}
      {shown?.kind === 'ready' && writable ? (
        <form onSubmit={save}>
          <p>{translate('style.stylex.shared')}</p>
          <label>
            {translate('style.stylex.padding')}
            <input type="number" min="0" step="1" value={draft} onChange={(event) => setDraft(event.currentTarget.value)} disabled={saving} />
          </label>
          <button className="primary" type="submit" disabled={saving || parsed === undefined || parsed === shown.snapshot.literal.value}>
            {translate('style.stylex.apply')}
          </button>
        </form>
      ) : (
        <p>
          {shown?.kind === 'saved'
            ? translate('style.stylex.saved')
            : shown === undefined
              ? translate('style.stylex.checking')
              : translate('style.stylex.readOnly')}
        </p>
      )}
      {failure?.selection === selection ? <ErrorToast message={failure.message} /> : undefined}
    </section>
  );
}
