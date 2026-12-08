import { AppOverlayLayer } from '../../../vendor/stacki/src/features/apps/AppOverlayLayer';
import { useAppsRuntime, useRefTargetLookup } from '../../../vendor/stacki/src/features/apps/appsRuntime';
import { overlayAnchorPaths, type MeasuredRects } from '../../../vendor/stacki/src/features/apps/overlayPlacement';
import { useMeasureRequests } from '../../../vendor/stacki/src/features/apps/overlayMeasure';
import { canvasPath } from '../../shared/canvasPath';

/** App overlay anchors for the canvas to measure, beside collaborators' selections. */
export function useStudioAppAnchors(file: string): readonly string[] {
  const runtime = useAppsRuntime();
  const measuring = useMeasureRequests();
  const refTarget = useRefTargetLookup();
  return overlayAnchorPaths(runtime.overlays, measuring, refTarget, (nodeId) => canvasPath(file, nodeId));
}

export function StudioAppOverlays({ rects, scale, file }: { readonly rects: MeasuredRects; readonly scale: number; readonly file: string }) {
  return <AppOverlayLayer rects={rects} scale={scale} pathFor={(nodeId) => canvasPath(file, nodeId)} />;
}
