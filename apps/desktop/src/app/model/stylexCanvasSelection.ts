import type { StylexPreviewSelection } from '../../../shared/properties/stylexPreview';
import type { StylexCanvasPick } from '../appTypes';

interface Scope {
  readonly project: { readonly path: string };
  readonly editedRel: string | undefined;
  readonly devUrl: string | undefined;
  readonly pageUrlPath: string | undefined;
  readonly refreshKey: number;
}

export function stylexPickScope(scope: Scope): string {
  return JSON.stringify([scope.project.path, scope.editedRel, scope.devUrl, scope.pageUrlPath, scope.refreshKey]);
}

export function currentStylexCanvasPick(pick: StylexCanvasPick | undefined, selectedId: string | undefined, scope: string): StylexPreviewSelection | undefined {
  if (pick?.nodeId === selectedId && pick?.scope === scope) {
    return pick.selection;
  }
  return undefined;
}

// A StyleX source write reloads only the iframe. The selection's scope still
// changes on manual reloads, preview restarts, and navigation.
export function canvasPreviewRefreshKey(refreshKey: number, stylexRefreshKey: number): string {
  return `${refreshKey}:${stylexRefreshKey}`;
}
