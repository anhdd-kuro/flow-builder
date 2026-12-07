import { parseExplorerPath, type ExplorerPath } from '../../../shared/ipc/fileExplorer';
import type { CodeReveal, SourceRange } from '../../features/code/codePanelModel';
import { useCodeIntel } from '../../features/codeIntel/useCodeIntel';
import { FileChangePanelPortal } from '../../features/files/FileChangePanel';
import { useFileChanges } from '../../features/files/useFileChanges';
import { useCodeChips } from '../../features/style/codeChips/CodeChips';
import { useTranslate } from '../../lib/i18n/useTranslate';
import { CodePanel } from '../appPanels';
import type { ShellView } from '../App';
import { addCodeToChat } from './aiAddToChat';
import { useAiAvailable } from './DesktopAi';

/** Both the Code tab and the Files tab edit the canvas's open file through the same writer. */
export function CanvasCodeEditor({ app }: { readonly app: ShellView }) {
  const page = app.currentPage;
  const state = app.pageState;
  const codeChips = useCodeChips('markup');
  const intelligence = useCodeIntel(app.project.path, app.openRel);
  // CodePanel formats the markup as Astro text, so format the committed text the same way before comparing lines.
  const changedFile = projectFileOf(app.openRel);
  const changes = useFileChanges(app.project.path, changedFile, { language: 'astro', indentation: undefined });
  const aiAvailable = useAiAvailable();
  const translate = useTranslate();
  if (!page || page.kind === 'route' || !state) {
    return undefined;
  }
  return (
    <>
      <CodePanel
        source={state.source}
        relativePath={app.openRel ?? page.name}
        model={app.model}
        selectedId={app.selectedId}
        revealRange={revealedCode(app.codeReveal, app.selectedId, state.source)}
        onChange={app.onCodeChange}
        onSelect={app.setSelectedId}
        onOpenComponent={(name, id) => {
          void app.openComponent(name, app.pathFor(id)).catch(app.reportFailure);
        }}
        extensions={[codeChips.extension ?? [], intelligence, changes.extension]}
        overlay={codeChips.overlay}
        onAddToChat={aiAvailable ? (request) => addCodeToChat(app, request, translate) : undefined}
        format={changedFile === undefined ? undefined : { projectPath: app.project.path, path: changedFile, notify: app.showToast }}
      />
      {changedFile === undefined ? undefined : <FileChangePanelPortal bridge={changes} path={changedFile} />}
    </>
  );
}

// The project file for the Git markers. A file outside the project comes back as an absolute path.
function projectFileOf(relative: string | undefined): ExplorerPath | undefined {
  if (relative === undefined || relative === '') {
    return undefined;
  }
  if (relative.startsWith('/') || /^[A-Za-z]:\//.test(relative)) {
    return undefined;
  }
  return parseExplorerPath(relative);
}

// A refusal can expose a code range while the selected element and the text at that range still match.
function revealedCode(reveal: CodeReveal | undefined, selectedId: string | undefined, source: string): SourceRange | undefined {
  if (reveal === undefined || reveal.nodeId !== selectedId) {
    return undefined;
  }
  return source.slice(reveal.from, reveal.to) === reveal.code ? { from: reveal.from, to: reveal.to } : undefined;
}
