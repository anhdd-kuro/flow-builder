export const STYLEX_MARKER_ATTRIBUTE = 'data-flow-builder-stylex';

export interface StylexPadding {
  readonly value: number;
  readonly start: number;
  readonly end: number;
}

export interface StylexSourceSnapshot {
  readonly before: string;
  readonly literal: StylexPadding;
}

export function parseStylexSourceSnapshot(input: unknown): StylexSourceSnapshot | undefined {
  if (typeof input !== 'object' || input === null || !('before' in input) || typeof input.before !== 'string' || !('literal' in input)) {
    return undefined;
  }
  const literal = parseStylexPadding(input.literal);
  if (literal === undefined || literal.end > input.before.length) {
    return undefined;
  }
  return { before: input.before, literal };
}

/** Accept the source span returned by the Desktop resolver. Offsets refer to the source snapshot it was passed. */
export function parseStylexPadding(input: unknown): StylexPadding | undefined {
  if (typeof input !== 'object' || input === null || !('value' in input) || !('start' in input) || !('end' in input)) {
    return undefined;
  }
  const { value, start, end } = input;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return undefined;
  }
  if (typeof start !== 'number' || !Number.isSafeInteger(start) || start < 0) {
    return undefined;
  }
  if (typeof end !== 'number' || !Number.isSafeInteger(end) || end <= start) {
    return undefined;
  }
  return { value, start, end };
}

export interface StylexMarker {
  readonly id: string;
  readonly file: string;
  readonly binding: string;
  readonly variant: string;
}

// The marker comes from the page. Limit the transport and restrict paths to relative TSX files under src.
const MARKER_LENGTH_MAX = 500;
const MARKER = /^(src\/(?:[\w.-]+\/)*[\w.-]+\.tsx)#([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)$/u;

export function parseStylexMarker(value: unknown): StylexMarker | undefined {
  if (typeof value !== 'string' || value.length > MARKER_LENGTH_MAX) {
    return undefined;
  }
  const match = MARKER.exec(value);
  const file = match?.[1];
  const binding = match?.[2];
  const variant = match?.[3];
  if (file === undefined || binding === undefined || variant === undefined) {
    return undefined;
  }
  if (file.split('/').some((part) => part === '.' || part === '..')) {
    return undefined;
  }
  return { id: value, file, binding, variant };
}
