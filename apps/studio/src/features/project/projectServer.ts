import { projectPageFolders } from '../pages/pageFolders';
import { readWorkspaceId } from './projectIdentity';
import { projectPageTitles } from './projectPageTitles';
import { readProjectRenderingFrom } from './projectRendering';
import { ComponentAnalysis } from './componentAnalysis';
import { batchedRead } from '../../shared/batchedRead';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { MAX_SOURCE } from '../../shared/validation';
import { readSource, safePath, supportedPath, walk } from '../../shared/projectFiles';
import { packageComponentFiles, readPackageSource, packageComponentImport } from '../../../vendor/stacki/electron/lib/componentSources';
import { componentSpecifier } from '../../../vendor/stacki/electron/properties/componentImports';
import { packageOf } from '../../../vendor/stacki/electron/lib/installedPackages';
import { readLengthUnit } from '../../../vendor/stacki/electron/project/lengthUnitMarkers';
import { readProjectFolders } from '../../../vendor/stacki/electron/lib/projectFolders';
import { withForwardedTypes } from './componentForwards';
import { componentGroup, configOf, folderHolding, foldersFor, isCustomized } from '../../../vendor/stacki/shared/properties/projectFolders';

export async function scanProject(root: string, analysis = new ComponentAnalysis()) {
  // A name Studio cannot open (`logo@2x.png`, `Card (old).astro`) is left out of the
  // lists: reading one throws, which would stop the whole project from opening.
  const files = [...(await walk(root, 'src')), ...(await walk(root, 'public'))].filter(supportedPath);
  // Component and layout folders are the project's choice (.stacki/folders.json). Until it
  // makes one, Studio lists every .astro file outside src/pages, as it always has.
  const folders = configOf(readProjectFolders(root));
  const layoutFolders = foldersFor('layouts', folders);
  const componentFolders = foldersFor('components', folders);
  const chosen = isCustomized('components', folders) || isCustomized('layouts', folders);
  const ownComponent = (file: string) => (chosen ? folderHolding([...componentFolders, ...layoutFolders], file) !== undefined : !file.startsWith('src/pages/'));
  const componentFiles = [...packageComponentFiles(root), ...files.filter((file) => file.endsWith('.astro') && ownComponent(file))];
  const classes = new Set<string>();
  const scanned = await Promise.all(
    componentFiles.map(async (file) => {
      const source = await readComponentSource(root, file);
      // Reuse the validated component source instead of reading it twice.
      if (!file.startsWith('node_modules/')) {
        for (const name of sourceClasses(file, source)) {
          classes.add(name);
        }
      }
      const importPath = componentSpecifier(root, file);
      const owner = packageOf(file);
      const isLayout = folderHolding(layoutFolders, file) !== undefined;
      return {
        file,
        name: path.basename(file, '.astro'),
        ...(isLayout ? { isLayout: true as const } : {}),
        // The panel's group, as Desktop's scan makes it; without settings the panel derives it from the path.
        ...(chosen && !isLayout && folderHolding(componentFolders, file) !== undefined ? { folder: componentGroup(componentFolders, file) } : {}),
        ...(importPath === undefined ? {} : { importPath }),
        ...(owner === undefined
          ? {}
          : {
              origin: {
                kind: 'package' as const,
                package: owner,
                importPath: packageComponentImport(root, file) ?? '',
              },
            }),
        ...(await analysis.read(file, source, (candidate) => readComponentSource(root, candidate))),
      };
    }),
  );
  // A prop handed straight to another component takes that one's type, as Desktop's scan types it.
  const components = withForwardedTypes(scanned);
  const componentPaths = new Set(componentFiles);
  const styleFiles = files.filter((file) => /\.(css|astro)$/.test(file) && !componentPaths.has(file));
  for (const name of await scanStyleClasses(root, styleFiles)) {
    classes.add(name);
  }
  // How pages are built, from astro.config as Desktop's scan reads it (shared/properties/pageRendering.ts).
  const rendering = await readProjectRenderingFrom(root);
  return {
    workspaceId: await readWorkspaceId(root),
    // i18n-ignore: the sample project's own name (project data, not interface text).
    name: path.basename(root) === 'workspace' ? 'Example site' : path.basename(root),
    pages: files.filter((file) => /^src\/pages\/.+\.(astro|md|mdx)$/.test(file)),
    pageMetadata: await projectPageTitles(root, files, rendering),
    rendering,
    pageFolders: await projectPageFolders(root),
    collections: files.filter((file) => /^src\/(content|data)\/.+\.(json|md|mdx)$/.test(file) && !/\/studio-cms-(schema|deleted)\.json$/.test(file)),
    assets: files.filter((file) => /\.(svg|png|jpe?g|gif|webp|avif|mp4|pdf|woff2?)$/i.test(file)),
    components,
    classes: [...classes].sort(),
    // The same detection Desktop's scan runs, so a Lumos site writes rem in both.
    lengthUnit: readLengthUnit(path.resolve(root)),
  };
}

async function readComponentSource(root: string, file: string): Promise<string> {
  return file.startsWith('node_modules/') ? readPackageSource(root, file) : readSource(root, file);
}

async function scanStyleClasses(root: string, files: readonly string[]) {
  const batches = await batchedRead(files, async (file) => {
    // These names only feed class suggestions, so a stylesheet past the editing limit (a
    // minified vendor file in public/) is skipped rather than failing the project scan.
    const size = (await stat(await safePath(root, file))).size;
    return size > MAX_SOURCE ? [] : sourceClasses(file, await readSource(root, file));
  });
  return new Set(batches.flat());
}

function sourceClasses(file: string, source: string): readonly string[] {
  const styles = file.endsWith('.astro') ? [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((match) => match[1]).join('\n') : source;
  return [...styles.matchAll(/\.([a-zA-Z_][\w-]*)/g)].flatMap((match) => (match[1] ? [match[1]] : []));
}
