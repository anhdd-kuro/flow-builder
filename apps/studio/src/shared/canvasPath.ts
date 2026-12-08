import { isCanvasPage } from '../../vendor/stacki/shared/properties/defaultsCanvas';

export function pathFor(id: string): string {
  return id === 'layout' ? '0' : id.replace(/^n/, '');
}

/** Pages and component defaults canvases render at the root. A component's markers carry its file. */
export function canvasScope(file: string): string {
  return isCanvasPage(file) ? '' : file + '|';
}

export function canvasPath(file: string, id: string): string {
  return canvasScope(file) + pathFor(id);
}
