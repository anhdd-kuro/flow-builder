import type { StylexPreviewSelection } from '../../../vendor/stacki/shared/properties/stylexPreview';
import type { SharedDocument } from '../collaboration/useDocument';

type SelectionDocument = Pick<SharedDocument, 'revision' | 'selected' | 'selectedOccurrence'>;

export interface StylexPick {
  readonly document: SelectionDocument;
  readonly page: string;
  readonly id: string;
  readonly occurrence: number;
  readonly revision: number;
  readonly stylex: StylexPreviewSelection;
}

export function currentStylexPick(pick: StylexPick | undefined, document: SelectionDocument | undefined, page: string): StylexPreviewSelection | undefined {
  if (pick === undefined || document === undefined || pick.document !== document || pick.page !== page) {
    return undefined;
  }
  if (pick.revision !== document.revision || pick.id !== document.selected || pick.occurrence !== document.selectedOccurrence) {
    return undefined;
  }
  return pick.stylex;
}
