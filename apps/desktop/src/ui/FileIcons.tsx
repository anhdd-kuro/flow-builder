import { centralIcon, centralIconSize } from './central/CentralIcon';
import {
  braces as centralBraces,
  code as centralCode,
  image as centralImage,
  fileText as centralFileText,
  info as centralInfo,
  lock as centralLock,
  video as centralVideo,
  audio as centralAudio,
  file as centralFile,
  terminal as centralTerminal,
  brandBun as centralBun,
  brandGit as centralGit,
  brandJavascript as centralJavascript,
  brandJson as centralJson,
  brandNetlify as centralNetlify,
  brandNpm as centralNpm,
  brandPhp as centralPhp,
  brandPython as centralPython,
  brandReact as centralReact,
  brandSvelte as centralSvelte,
  brandTypescript as centralTypescript,
  brandVercel as centralVercel,
  brandVue as centralVue,
  filePdf as centralFilePdf,
  fileZip as centralFileZip,
  fontStyle as centralFontStyle,
  law as centralLaw,
  markdown as centralMarkdown,
  table as centralTable,
  vectorLogo as centralVectorLogo,
} from './central/centralGeometry';
import { mediaKindOf, type ExplorerEntryKind } from '../../shared/ipc/fileExplorer';
import { assert } from '../../shared/core/assert';
import { AstroIcon, ExternalIcon, FolderIcon, FolderOpenIcon, UnlinkIcon } from './Icons';

// Use the same icon across file lists and pickers. Types without a Central mark use the generic code icon.
const FILE_GLYPHS = {
  bun: /* @__PURE__ */ centralIcon(centralBun),
  git: /* @__PURE__ */ centralIcon(centralGit),
  javascript: /* @__PURE__ */ centralIcon(centralJavascript),
  json: /* @__PURE__ */ centralIcon(centralJson),
  netlify: /* @__PURE__ */ centralIcon(centralNetlify),
  npm: /* @__PURE__ */ centralIcon(centralNpm),
  php: /* @__PURE__ */ centralIcon(centralPhp),
  python: /* @__PURE__ */ centralIcon(centralPython),
  react: /* @__PURE__ */ centralIcon(centralReact),
  svelte: /* @__PURE__ */ centralIcon(centralSvelte),
  typescript: /* @__PURE__ */ centralIcon(centralTypescript),
  vercel: /* @__PURE__ */ centralIcon(centralVercel),
  vue: /* @__PURE__ */ centralIcon(centralVue),
  archive: /* @__PURE__ */ centralIcon(centralFileZip),
  audio: /* @__PURE__ */ centralIcon(centralAudio),
  braces: /* @__PURE__ */ centralIcon(centralBraces),
  code: /* @__PURE__ */ centralIcon(centralCode),
  file: /* @__PURE__ */ centralIcon(centralFile),
  font: /* @__PURE__ */ centralIcon(centralFontStyle),
  image: /* @__PURE__ */ centralIcon(centralImage),
  info: /* @__PURE__ */ centralIcon(centralInfo),
  license: /* @__PURE__ */ centralIcon(centralLaw),
  lock: /* @__PURE__ */ centralIcon(centralLock),
  markdown: /* @__PURE__ */ centralIcon(centralMarkdown),
  pdf: /* @__PURE__ */ centralIcon(centralFilePdf),
  table: /* @__PURE__ */ centralIcon(centralTable),
  terminal: /* @__PURE__ */ centralIcon(centralTerminal),
  text: /* @__PURE__ */ centralIcon(centralFileText),
  vector: /* @__PURE__ */ centralIcon(centralVectorLogo),
  video: /* @__PURE__ */ centralIcon(centralVideo),
} as const;

export type FileGlyph = keyof typeof FILE_GLYPHS | 'astro';
/** The colour a type wears, a theme token each (styles.css, `data-file-hue`). */
export type FileHue = 'astro' | 'blue' | 'cyan' | 'green' | 'grey' | 'orange' | 'purple' | 'red' | 'yellow';

export interface FileLook {
  readonly glyph: FileGlyph;
  /** Absent: the icon takes the colour of the row it is in. */
  readonly hue: FileHue | undefined;
}

type FileRule = readonly [RegExp, FileGlyph, FileHue?];

// The first rule that matches wins, so whole names come before the extensions they end in.
const NAMED_RULES: readonly FileRule[] = [
  // Files that by convention hold secrets: drawn with a lock, so a person sees what they are opening.
  [/^\.env(\..+)?$|\.(pem|key)$/, 'lock', 'yellow'],
  [/^astro\.config\.[cm]?[jt]s$/, 'astro', 'astro'],
  [/^tsconfig(\..+)?\.json$/, 'typescript', 'blue'],
  [/^jsconfig(\..+)?\.json$/, 'javascript', 'yellow'],
  [/^(package(-lock)?\.json|npm-shrinkwrap\.json|\.npmrc|\.npmignore)$/, 'npm', 'red'],
  [/^(bun\.lockb?|bunfig\.toml)$/, 'bun'],
  [/^\.git(ignore|attributes|modules|keep|config)$/, 'git', 'orange'],
  [/^vercel\.json$/, 'vercel'],
  [/^netlify\.toml$/, 'netlify', 'cyan'],
  [/^readme(\.(md|mdx|markdown|txt))?$/, 'info', 'blue'],
  [/^(licen[cs]e|copying)(\.(md|markdown|txt))?$/, 'license', 'yellow'],
];

const EXTENSION_RULES: readonly FileRule[] = [
  [/\.astro$/, 'astro', 'astro'],
  [/\.[cm]?ts$/, 'typescript', 'blue'],
  [/\.[jt]sx$/, 'react', 'cyan'],
  [/\.[cm]?js$/, 'javascript', 'yellow'],
  [/\.(json|jsonc|json5)$/, 'json', 'yellow'],
  [/\.(md|markdown)$/, 'markdown', 'blue'],
  [/\.mdx$/, 'markdown', 'yellow'],
  [/\.vue$/, 'vue', 'green'],
  [/\.svelte$/, 'svelte', 'orange'],
  [/\.py$/, 'python', 'blue'],
  [/\.php$/, 'php', 'purple'],
  [/\.(sh|zsh|bash|fish)$/, 'terminal', 'green'],
  [/\.svg$/, 'vector', 'orange'],
  [/\.(woff2?|ttf|otf|eot)$/, 'font', 'red'],
  [/\.pdf$/, 'pdf', 'red'],
  [/\.(zip|tar|gz|tgz|bz2|xz|rar|7z)$/, 'archive', 'grey'],
  [/\.(csv|tsv)$/, 'table', 'green'],
];

// Asked after pictures, video and audio: the types that keep a plain icon.
const PLAIN_RULES: readonly FileRule[] = [
  [/\.lock$/, 'braces'],
  [/\.(css|scss|sass|less|html?|toml|ya?ml|xml)$/, 'code'],
  [/\.(txt|log)$/, 'text'],
];

const MEDIA_LOOKS = {
  image: { glyph: 'image', hue: 'purple' },
  video: { glyph: 'video', hue: 'orange' },
  audio: { glyph: 'audio', hue: 'purple' },
} as const satisfies Record<string, FileLook>;

/** Longer names are read from their end, where the extension is. */
const FILE_NAME_LENGTH_MAX = 255;

/** What a file looks like, by its name or its path (only the last segment counts). */
export function fileLookOf(path: string): FileLook {
  const name = path
    .slice(path.lastIndexOf('/') + 1)
    .slice(-FILE_NAME_LENGTH_MAX)
    .toLowerCase();
  const named = matchingRule(NAMED_RULES, name) ?? matchingRule(EXTENSION_RULES, name);
  if (named !== undefined) {
    return named;
  }
  const media = mediaKindOf(name);
  if (media !== undefined) {
    return MEDIA_LOOKS[media];
  }
  return matchingRule(PLAIN_RULES, name) ?? { glyph: 'file', hue: undefined };
}

function matchingRule(rules: readonly FileRule[], name: string): FileLook | undefined {
  const rule = rules.find(([pattern]) => pattern.test(name));
  return rule === undefined ? undefined : { glyph: rule[1], hue: rule[2] };
}

/** Astro's mark runs to the edges of its drawing, so it is drawn at this share of the box to look the others' size. */
const ASTRO_BOX_SHARE = 0.75;

/** A file's icon in a square box of the Central size at or above `size`, in its type's colour. */
export function FileTypeIcon(props: { readonly name: string; readonly size?: number; readonly className?: string | undefined }) {
  const box = centralIconSize(props.size ?? 14);
  const look = fileLookOf(props.name);
  assert(look.glyph === 'astro' || look.glyph in FILE_GLYPHS, 'FileTypeIcon: every look has a drawing');
  return (
    <span
      className={props.className === undefined ? 'file-type-icon' : `file-type-icon ${props.className}`}
      style={{ width: box, height: box }}
      data-file-type={look.glyph}
      data-file-hue={look.hue}
    >
      <FileGlyphDrawing glyph={look.glyph} box={box} />
    </span>
  );
}

/**
 * A content collection's mark: Astro's logo in the colour an `.astro` file wears, so a collection reads the same in the CMS
 * list, its header, the connect dialog and the data pickers. It reuses the file-type drawing; nothing new is drawn.
 */
export function ContentCollectionIcon(props: { readonly size?: number; readonly className?: string | undefined }) {
  return <FileTypeIcon name="content-collection.astro" size={props.size ?? 14} className={props.className} />;
}

function FileGlyphDrawing({ glyph, box }: { readonly glyph: FileGlyph; readonly box: number }) {
  if (glyph === 'astro') {
    return <AstroIcon size={Math.round(box * ASTRO_BOX_SHARE)} />;
  }
  const Icon = FILE_GLYPHS[glyph];
  return <Icon size={box} />;
}

export function FileEntryIcon(props: { readonly name: string; readonly kind: ExplorerEntryKind; readonly open: boolean | undefined }) {
  switch (props.kind) {
    case 'directory':
    case 'link-directory':
      return props.open === true ? <FolderOpenIcon size={14} /> : <FolderIcon size={14} />;
    case 'link-outside':
      return <ExternalIcon size={14} />;
    case 'link-broken':
      return <UnlinkIcon size={14} />;
    case 'file':
    case 'link-file':
    case 'other':
      return <FileTypeIcon name={props.name} />;
    default: {
      const exhaustive: never = props.kind;
      return exhaustive;
    }
  }
}
