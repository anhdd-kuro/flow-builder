import { parseStylexMarker, STYLEX_MARKER_ATTRIBUTE } from '@flow-builder/core/style-source';

export interface StylexPreviewSelection {
  readonly marker: string;
  /** Zero-based occurrence of this source's marker in the rendered document. */
  readonly occurrence: number;
  readonly padding: string;
  /** The dev island names the same original module as the marker. */
  readonly direct: boolean;
}

const SELECTOR = `[${STYLEX_MARKER_ATTRIBUTE}]`;

export function parseStylexPreviewSelection(value: unknown): StylexPreviewSelection | undefined {
  if (typeof value !== 'object' || value === null || !('marker' in value) || !('occurrence' in value) || !('padding' in value) || !('direct' in value)) {
    return undefined;
  }
  const marker = parseStylexMarker(value.marker);
  const { occurrence, padding, direct } = value;
  if (marker === undefined || typeof occurrence !== 'number' || !Number.isSafeInteger(occurrence) || occurrence < 0) {
    return undefined;
  }
  if (typeof padding !== 'string' || padding.length === 0 || typeof direct !== 'boolean') {
    return undefined;
  }
  return { marker: marker.id, occurrence, padding, direct };
}

// eslint-disable-next-line stacki/no-null -- DOM lookups return null, and this structural interface runs in builds without DOM types.
type BrowserLookup<Value> = Value | null;

interface PreviewElement<Element> {
  closest(selector: string): BrowserLookup<Element>;
  getAttribute(name: string): BrowserLookup<string>;
  readonly ownerDocument: {
    readonly defaultView: BrowserLookup<{ getComputedStyle(element: Element): { readonly padding: string } }>;
    querySelectorAll(selector: string): ArrayLike<Element>;
  };
}

/** Keep the descendant pick separate from the Astro node selection. Repeated instances may share every StyleX class. */
export function stylexSelectionAt<Element extends PreviewElement<Element>>(target: Element | undefined): StylexPreviewSelection | undefined {
  const element = target?.closest(SELECTOR);
  if (element === undefined || element === null) {
    return undefined;
  }
  const island = element.closest('astro-island');
  if (island === null) {
    return undefined;
  }
  const marker = parseStylexMarker(element.getAttribute(STYLEX_MARKER_ATTRIBUTE));
  if (marker === undefined) {
    return undefined;
  }
  const document = element.ownerDocument;
  const occurrence = Array.from(document.querySelectorAll(SELECTOR))
    .filter((candidate) => candidate.getAttribute(STYLEX_MARKER_ATTRIBUTE) === marker.id)
    .indexOf(element);
  return parseStylexPreviewSelection({
    marker: marker.id,
    occurrence,
    padding: document.defaultView?.getComputedStyle(element).padding,
    direct: island.getAttribute('component-url') === `/${marker.file}`,
  });
}
