// Element icons shared by the Navigator, canvas labels and insert palette.
import { centralIcon, centralIconSize } from './central/CentralIcon';
import {
  bulletList as centralBulletList,
  code as centralCode,
  headingOne as centralH1,
  headingTwo as centralH2,
  headingThree as centralH3,
  home as centralHome,
  homeRoundDoor as centralHomeRoundDoor,
  image as centralImage,
  input as centralInput,
  info as centralInfo,
  link as centralLink,
  search as centralSearch,
  select as centralSelect,
  slot as centralSlot,
  square as centralSquare,
  video as centralVideo,
  audio as centralAudio,
  block as centralBlock,
  bold as centralBold,
  book as centralBook,
  bookmark as centralBookmark,
  chainLink as centralChainLink,
  caption as centralCaption,
  check as centralCheck,
  chevronDown as centralChevronDown,
  circle as centralCircle,
  clock as centralClock,
  collection as centralCollection,
  cube as centralCube,
  columns as centralColumns,
  comment as centralComment,
  divider as centralDivider,
  document as centralDocument,
  file as centralFile,
  form as centralForm,
  globe as centralGlobe,
  heading as centralHeading,
  highlight as centralHighlight,
  indentRight as centralIndentRight,
  italic as centralItalic,
  keyboard as centralKeyboard,
  layers as centralLayers,
  layout as centralLayout,
  linebreak as centralLinebreak,
  listMenu as centralListMenu,
  mapPin as centralMapPin,
  number as centralNumber,
  numberList as centralNumberList,
  panelRight as centralPanelRight,
  pieChartOne as centralPieChartOne,
  pointerHand as centralPointerHand,
  quote as centralQuote,
  rewrite as centralRewrite,
  sectionRows as centralSectionRows,
  spinner as centralSpinner,
  strike as centralStrike,
  styles as centralStyles,
  subscript as centralSubscript,
  superscript as centralSuperscript,
  terminal as centralTerminal,
  text as centralText,
  textBlock as centralTextBlock,
  textSize as centralTextSize,
  underline as centralUnderline,
  variables as centralVariables,
  vector as centralVector,
} from './central/centralGeometry';

import type { ReactElement } from 'react';
import type { HTML_TAGS } from '../editor/elementSchemas';
import { type IconProps, I } from './IconBase';
import { elementHeading4IconPath1, elementHeading5IconPath1, elementHeading6IconPath1 } from './iconPaths';

// Astro components keep their cube so they stand apart from HTML elements.
export const ElementComponentIcon = /* @__PURE__ */ centralIcon(centralCube);

export const ElementSlotIcon = /* @__PURE__ */ centralIcon(centralSlot);

export const CustomElementIcon = /* @__PURE__ */ centralIcon(centralCode);

export const ElementDivIcon = /* @__PURE__ */ centralIcon(centralSquare);

export const ElementImageIcon = /* @__PURE__ */ centralIcon(centralImage);

export const ElementSectionIcon = /* @__PURE__ */ centralIcon(centralSectionRows);

export const ElementListDefaultIcon = /* @__PURE__ */ centralIcon(centralBulletList);

export const ElementListItemIcon = /* @__PURE__ */ centralIcon(centralBulletList);

export const ElementLinkIcon = /* @__PURE__ */ centralIcon(centralLink);

// A different chain from <a>'s link, so the head's <link> reads apart from anchors.
const ElementStylesheetLinkIcon = /* @__PURE__ */ centralIcon(centralChainLink);
const InfoIcon = /* @__PURE__ */ centralIcon(centralInfo);
const SearchIcon = /* @__PURE__ */ centralIcon(centralSearch);

export const ElementHeading1Icon = /* @__PURE__ */ centralIcon(centralH1);

export const ElementHeading2Icon = /* @__PURE__ */ centralIcon(centralH2);

export const ElementHeading3Icon = /* @__PURE__ */ centralIcon(centralH3);

export const ElementHeading4Icon = (props: IconProps) => (
  <I {...props} filled>
    <path d="M3 4V12H4V9H7V12H8V4H7V8H4V4H3Z" />
    <path d={elementHeading4IconPath1} />
  </I>
);

export const ElementHeading5Icon = (props: IconProps) => (
  <I {...props} filled>
    <path d="M3 4V12H4V9H7V12H8V4H7V8H4V4H3Z" />
    <path d={elementHeading5IconPath1} />
  </I>
);

export const ElementHeading6Icon = (props: IconProps) => (
  <I {...props} filled>
    <path d="M3 12V4H4V8H7V4H8V12H7V9H4V12H3Z" />
    <path fillRule="evenodd" clipRule="evenodd" d={elementHeading6IconPath1} />
  </I>
);

export const ElementVideoIcon = /* @__PURE__ */ centralIcon(centralVideo);

export const ElementFormBlockIcon = /* @__PURE__ */ centralIcon(centralForm);

export const ElementInputIcon = /* @__PURE__ */ centralIcon(centralInput);

export const ElementSelectIcon = /* @__PURE__ */ centralIcon(centralSelect);

// The pointing hand says "press me"; the plain pill outline looked like a toggle or a generic shape.
export const ElementButtonIcon = /* @__PURE__ */ centralIcon(centralPointerHand);

export const HomeIcon = /* @__PURE__ */ centralIcon(centralHome);

// Text with edit arrows: a textarea is a field people rewrite text in, apart from static text blocks.
const RewriteIcon = /* @__PURE__ */ centralIcon(centralRewrite);

// A home with a round door: <nav> holds the site's way around.
const NavIcon = /* @__PURE__ */ centralIcon(centralHomeRoundDoor);

const AsideIcon = /* @__PURE__ */ centralIcon(centralPanelRight);
const AudioIcon = /* @__PURE__ */ centralIcon(centralAudio);
const ArticleIcon = /* @__PURE__ */ centralIcon(centralDocument);
const BoldIcon = /* @__PURE__ */ centralIcon(centralBold);
const BookIcon = /* @__PURE__ */ centralIcon(centralBook);
const CaptionIcon = /* @__PURE__ */ centralIcon(centralCaption);
const CellIcon = /* @__PURE__ */ centralIcon(centralSquare);
const CheckIcon = /* @__PURE__ */ centralIcon(centralCheck);
const CircleIcon = /* @__PURE__ */ centralIcon(centralCircle);
const CodeDisabledIcon = /* @__PURE__ */ centralIcon(centralBlock);
const ColumnsIcon = /* @__PURE__ */ centralIcon(centralColumns);
const DataIcon = /* @__PURE__ */ centralIcon(centralNumber);
const DetailsIcon = /* @__PURE__ */ centralIcon(centralChevronDown);
const DialogIcon = /* @__PURE__ */ centralIcon(centralComment);
const DividerIcon = /* @__PURE__ */ centralIcon(centralDivider);
const FileIcon = /* @__PURE__ */ centralIcon(centralFile);
const FooterIcon = (props: IconProps) => (
  <I {...props} size={centralIconSize(props.size ?? 16)} strokeWidth={0.9}>
    <rect x="2.5" y="2.5" width="11" height="11" rx="1.2" />
    <path d="M2.5 10.5h11" />
  </I>
);
const GlobeIcon = /* @__PURE__ */ centralIcon(centralGlobe);
const HeaderIcon = (props: IconProps) => (
  <I {...props} size={centralIconSize(props.size ?? 16)} strokeWidth={0.9}>
    <rect x="2.5" y="2.5" width="11" height="11" rx="1.2" />
    <path d="M2.5 5.5h11" />
  </I>
);
const HeadingGroupIcon = /* @__PURE__ */ centralIcon(centralHeading);
const HighlightIcon = /* @__PURE__ */ centralIcon(centralHighlight);
const ItalicIcon = /* @__PURE__ */ centralIcon(centralItalic);
const KeyboardIcon = /* @__PURE__ */ centralIcon(centralKeyboard);
const LabelIcon = /* @__PURE__ */ centralIcon(centralBookmark);
const LayersIcon = /* @__PURE__ */ centralIcon(centralLayers);
const LineBreakIcon = /* @__PURE__ */ centralIcon(centralLinebreak);
const LocationIcon = /* @__PURE__ */ centralIcon(centralMapPin);
const MenuIcon = /* @__PURE__ */ centralIcon(centralListMenu);
// A filled share of a circle: a meter shows where a value sits in its range. Not the gauge, which is the Audits
// panel's icon in the rail, so the tile does not read as that panel.
const MeterIcon = /* @__PURE__ */ centralIcon(centralPieChartOne);
const NumberedListIcon = /* @__PURE__ */ centralIcon(centralNumberList);
const OutputIcon = /* @__PURE__ */ centralIcon(centralTerminal);
const PictureIcon = /* @__PURE__ */ centralIcon(centralLayers);
// The loader: a progress bar tells how far a task has run.
const ProgressIcon = /* @__PURE__ */ centralIcon(centralSpinner);
const QuoteIcon = /* @__PURE__ */ centralIcon(centralQuote);
const RowIcon = /* @__PURE__ */ centralIcon(centralSectionRows);
const StrikeIcon = /* @__PURE__ */ centralIcon(centralStrike);
const StyleIcon = /* @__PURE__ */ centralIcon(centralStyles);
const SubscriptIcon = /* @__PURE__ */ centralIcon(centralSubscript);
const SuperscriptIcon = /* @__PURE__ */ centralIcon(centralSuperscript);
const TableIcon = /* @__PURE__ */ centralIcon(centralCollection);
const TemplateIcon = /* @__PURE__ */ centralIcon(centralSlot);
const TerminalIcon = /* @__PURE__ */ centralIcon(centralTerminal);
const TextBlockIcon = /* @__PURE__ */ centralIcon(centralTextBlock);
const TextDirectionIcon = /* @__PURE__ */ centralIcon(centralIndentRight);
const TextIcon = /* @__PURE__ */ centralIcon(centralText);
const TextSizeIcon = /* @__PURE__ */ centralIcon(centralTextSize);
const TimeIcon = /* @__PURE__ */ centralIcon(centralClock);
const UnderlineIcon = /* @__PURE__ */ centralIcon(centralUnderline);
const VariableIcon = /* @__PURE__ */ centralIcon(centralVariables);
const VectorIcon = /* @__PURE__ */ centralIcon(centralVector);
const WindowIcon = /* @__PURE__ */ centralIcon(centralLayout);

type ElementIcon = (props: IconProps) => ReactElement;

// Each insertable tag has an icon, including when new tags are added to the palette.
const HTML_ICONS: Readonly<Record<string, ElementIcon>> = {
  a: ElementLinkIcon,
  abbr: TextIcon,
  address: LocationIcon,
  article: ArticleIcon,
  aside: AsideIcon,
  audio: AudioIcon,
  b: BoldIcon,
  bdi: TextIcon,
  bdo: TextDirectionIcon,
  blockquote: QuoteIcon,
  br: LineBreakIcon,
  button: ElementButtonIcon,
  canvas: VectorIcon,
  caption: CaptionIcon,
  cite: QuoteIcon,
  code: CustomElementIcon,
  col: ColumnsIcon,
  colgroup: ColumnsIcon,
  data: DataIcon,
  datalist: ElementListDefaultIcon,
  dd: TextBlockIcon,
  del: StrikeIcon,
  details: DetailsIcon,
  dfn: BookIcon,
  dialog: DialogIcon,
  div: ElementDivIcon,
  dl: ElementListDefaultIcon,
  dt: TextIcon,
  em: ItalicIcon,
  embed: WindowIcon,
  fieldset: ElementFormBlockIcon,
  figcaption: CaptionIcon,
  figure: ElementImageIcon,
  footer: FooterIcon,
  form: ElementFormBlockIcon,
  h1: ElementHeading1Icon,
  h2: ElementHeading2Icon,
  h3: ElementHeading3Icon,
  h4: ElementHeading4Icon,
  h5: ElementHeading5Icon,
  h6: ElementHeading6Icon,
  header: HeaderIcon,
  hgroup: HeadingGroupIcon,
  hr: DividerIcon,
  i: ItalicIcon,
  iframe: WindowIcon,
  img: ElementImageIcon,
  input: ElementInputIcon,
  ins: UnderlineIcon,
  kbd: KeyboardIcon,
  label: LabelIcon,
  legend: LabelIcon,
  li: ElementListItemIcon,
  main: WindowIcon,
  mark: HighlightIcon,
  menu: MenuIcon,
  meter: MeterIcon,
  nav: NavIcon,
  noscript: CodeDisabledIcon,
  object: WindowIcon,
  ol: NumberedListIcon,
  optgroup: ElementListDefaultIcon,
  option: CheckIcon,
  output: OutputIcon,
  p: TextIcon,
  picture: PictureIcon,
  pre: TextBlockIcon,
  progress: ProgressIcon,
  q: QuoteIcon,
  ruby: TextSizeIcon,
  s: StrikeIcon,
  samp: TerminalIcon,
  section: ElementSectionIcon,
  select: ElementSelectIcon,
  small: TextSizeIcon,
  source: FileIcon,
  span: TextIcon,
  strong: BoldIcon,
  sub: SubscriptIcon,
  summary: DetailsIcon,
  sup: SuperscriptIcon,
  table: TableIcon,
  tbody: TableIcon,
  td: CellIcon,
  template: TemplateIcon,
  textarea: RewriteIcon,
  tfoot: FooterIcon,
  th: BoldIcon,
  thead: HeaderIcon,
  time: TimeIcon,
  tr: RowIcon,
  track: CaptionIcon,
  u: UnderlineIcon,
  ul: ElementListDefaultIcon,
  var: VariableIcon,
  video: ElementVideoIcon,
  wbr: LineBreakIcon,
  area: CellIcon,
  base: ElementLinkIcon,
  body: WindowIcon,
  head: HeaderIcon,
  html: GlobeIcon,
  meta: InfoIcon,
  script: CustomElementIcon,
  style: StyleIcon,
  title: TextIcon,
  link: ElementStylesheetLinkIcon,
  map: LocationIcon,
  rp: TextSizeIcon,
  rt: TextSizeIcon,
  search: SearchIcon,
} satisfies Readonly<Record<(typeof HTML_TAGS)[number], ElementIcon>>;

// Existing pages also contain document-level and inline SVG elements.
const EXTRA_ICONS: Readonly<Record<string, ElementIcon>> = {
  content: ArticleIcon,
  fragment: CodeDisabledIcon,
  circle: CircleIcon,
  defs: TemplateIcon,
  ellipse: CircleIcon,
  g: LayersIcon,
  line: DividerIcon,
  math: DataIcon,
  param: ElementInputIcon,
  path: VectorIcon,
  polygon: VectorIcon,
  polyline: VectorIcon,
  rect: ElementDivIcon,
  slot: ElementSlotIcon,
  svg: VectorIcon,
  symbol: TemplateIcon,
  text: TextIcon,
  tspan: TextIcon,
  use: ElementLinkIcon,
};

// A lookup over the two tables, not a Map built when the module loads: building one is a call a bundler must keep,
// and with it every icon in both tables, in bundles that draw none of them (the app UI kit, docs/engineering-plan.md).
function tagIcon(tag: string): ElementIcon | undefined {
  if (Object.hasOwn(HTML_ICONS, tag)) {
    return HTML_ICONS[tag];
  }
  if (Object.hasOwn(EXTRA_ICONS, tag)) {
    return EXTRA_ICONS[tag];
  }
  return undefined;
}
const TAG_NAME_LENGTH_MAX = 32;

/** Whether `tag` has an icon of its own rather than the generic custom-element one (the Add elements catalog's test asks). */
export function hasElementIcon(tag: string): boolean {
  return tagIcon(tag.toLowerCase()) !== undefined;
}

export function elementIcon(tag: unknown, size = 12, className?: string) {
  const name = typeof tag === 'string' ? tag.slice(0, TAG_NAME_LENGTH_MAX + 1).toLowerCase() : '';
  const Icon = tagIcon(name) ?? CustomElementIcon;
  return <Icon size={size} className={className} />;
}
