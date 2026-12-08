import {
  GUIDE_DEFAULTS,
  GUIDE_COLUMN_COUNT_DEFAULT,
  GUIDE_LIMITS,
  clampGuideOpacity,
  isGuideColumnPick,
  parseGuideLength,
  parseGuideVariableName,
  type GuideColumnSetting,
  type GuideSettings,
  type GuideSize,
} from './guideModel';

// Earlier records saved the old default 12 as a literal even when never edited.
// Mark new saves so an explicitly entered 12 remains an override after reopening.
const GUIDE_COLUMN_DEFAULTS_VERSION = 1;

/** A stored record as settings; every field it lacks or garbles is the default. */
export function parseGuideSettings(input: unknown): GuideSettings {
  if (typeof input !== 'object' || input === null) {
    return GUIDE_DEFAULTS;
  }
  const value = new Map<string, unknown>(Object.entries(input));
  const visible = value.get('visible');
  const numbers = value.get('numbers');
  return {
    visible: typeof visible === 'boolean' ? visible : GUIDE_DEFAULTS.visible,
    columns: storedColumns(value),
    color: colorOr(value.get('color')),
    opacity: opacityOr(value.get('opacity')),
    numbers: typeof numbers === 'boolean' ? numbers : GUIDE_DEFAULTS.numbers,
    margin: sizeOr(value.get('margin')),
    gutter: sizeOr(value.get('gutter')),
    widthMax: sizeOr(value.get('widthMax')),
  };
}

/** A colour the guide can paint: a literal CSS colour, within the length bound. */
export function parseGuideColor(input: unknown): string | undefined {
  if (typeof input !== 'string') {
    return undefined;
  }
  const value = input.trim();
  if (value.length === 0) {
    return undefined;
  }
  if (value.length > GUIDE_LIMITS.colorCharsMax) {
    return undefined;
  }
  // A variable means nothing in the app's document, where the guide is drawn.
  if (value.includes('var(')) {
    return undefined;
  }
  return CSS.supports('color', value) ? value : undefined;
}

function storedColumns(value: ReadonlyMap<string, unknown>): GuideColumnSetting {
  const columns = columnsOr(value.get('columns'), value.get('columnVariable'));
  if (value.get('columnDefaultsVersion') !== GUIDE_COLUMN_DEFAULTS_VERSION) {
    if (columns.kind === 'count') {
      if (columns.count === GUIDE_COLUMN_COUNT_DEFAULT) {
        return GUIDE_DEFAULTS.columns;
      }
    }
  }
  return columns;
}

// Old versions stored a preset number or "project" with a separate variable.
// Keep deliberate choices while migrating the old automatic default.
function columnsOr(input: unknown, legacyVariable: unknown): GuideColumnSetting {
  if (isGuideColumnPick(input)) {
    return { kind: 'count', count: input };
  }
  if (input === 'project') {
    const name = parseGuideVariableName(legacyVariable);
    return name === undefined ? GUIDE_DEFAULTS.columns : { kind: 'variable', name };
  }
  if (typeof input !== 'object' || input === null) {
    return GUIDE_DEFAULTS.columns;
  }
  const value = new Map<string, unknown>(Object.entries(input));
  switch (value.get('kind')) {
    case 'automatic':
      return GUIDE_DEFAULTS.columns;
    case 'count': {
      const count = value.get('count');
      return isGuideColumnPick(count) ? { kind: 'count', count } : GUIDE_DEFAULTS.columns;
    }
    case 'variable': {
      const name = parseGuideVariableName(value.get('name'));
      return name === undefined ? GUIDE_DEFAULTS.columns : { kind: 'variable', name };
    }
    default:
      return GUIDE_DEFAULTS.columns;
  }
}

function colorOr(input: unknown): string {
  return parseGuideColor(input) ?? GUIDE_DEFAULTS.color;
}

function opacityOr(input: unknown): number {
  if (typeof input === 'number') {
    return Number.isFinite(input) ? clampGuideOpacity(input) : GUIDE_DEFAULTS.opacity;
  }
  return GUIDE_DEFAULTS.opacity;
}

// A menu value is stored as the record it is, and read back through the
// parsers a typed one goes through, so both answer to the same bounds. Absent
// or unreadable, it is unset: the default applies.
function sizeOr(input: unknown): GuideSize | undefined {
  if (typeof input !== 'object' || input === null) {
    return undefined;
  }
  const value = new Map<string, unknown>(Object.entries(input));
  switch (value.get('kind')) {
    case 'length':
      return storedLength(value.get('length'));
    case 'variable': {
      const name = parseGuideVariableName(value.get('name'));
      return name === undefined ? undefined : { kind: 'variable', name };
    }
    default:
      return undefined;
  }
}

function storedLength(input: unknown): GuideSize | undefined {
  if (typeof input !== 'object' || input === null) {
    return undefined;
  }
  const value = new Map<string, unknown>(Object.entries(input));
  const amount = value.get('amount');
  const unit = value.get('unit');
  if (typeof amount !== 'number') {
    return undefined;
  }
  if (unit !== 'px') {
    if (unit !== 'rem') {
      return undefined;
    }
  }
  const length = parseGuideLength(`${amount}${unit}`);
  return length === undefined ? undefined : { kind: 'length', length };
}
