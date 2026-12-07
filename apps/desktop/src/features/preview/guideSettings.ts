import { useProjectGuideSettings } from './guidePersistence';
import { useEffect, useRef } from 'react';
import { CANVAS_DIRECTORY } from '../../../shared/properties/defaultsCanvas';
import { guideVariableNames, resolveGuide, type GuideMetrics, type GuideSettings, type ResolvedGuide } from './guideModel';
import type { GuideMenuProps } from './GuideMenu';

// What the canvas is editing, as the column guide sees it. The guide lays out a page's columns, so while a component is
// open (in its own canvas, in place on a page, or on its defaults page) it is not drawn, and neither its toolbar button
// nor ⇧G is there to turn it on. The saved preference is not touched: it applies again on the next page.
export type GuideSubject = 'page' | 'component';

/** What Desktop is editing. */
export function desktopGuideSubject(editor: {
  readonly openFile: { readonly kind: string; readonly path?: string | undefined } | undefined;
  readonly componentCanvas: 'idle' | 'opening' | 'open' | undefined;
  readonly defaultsCanvas: 'idle' | 'shown';
}): GuideSubject {
  if (editor.componentCanvas !== undefined && editor.componentCanvas !== 'idle') {
    return 'component';
  }
  if (editor.defaultsCanvas === 'shown') {
    return 'component';
  }
  if (editor.openFile?.kind === 'component') {
    return 'component';
  }
  // A canvas page can stay open for a moment after its canvas has closed, while the way back loads.
  const path = editor.openFile?.path?.replaceAll('\\', '/');
  return path?.includes('/' + CANVAS_DIRECTORY) === true ? 'component' : 'page';
}

/** What Studio is editing, from the open file's project path: an Astro file outside src/pages/ is a component. */
export function studioGuideSubject(file: string): GuideSubject {
  if (!file.endsWith('.astro')) {
    return 'page';
  }
  return file.startsWith('src/pages/') ? 'page' : 'component';
}

export type GuideUpdate = (update: (settings: GuideSettings) => GuideSettings) => void;

/** How a host reaches its preview frame: the desktop canvas and Studio each link their own way. */
export interface GuideFrameLink {
  readonly post: (message: unknown) => void;
  /** Calls the listener each time a frame loads; returns the unsubscribe. */
  readonly subscribeLoad: (listener: () => void) => () => void;
}

/** What the canvas draws: present while the guide is on and the frame has measured. */
export interface ShownGuide {
  readonly guide: ResolvedGuide;
  readonly settings: GuideSettings;
}

/**
 * The column guide of one canvas, as the desktop preview and Studio both use
 * it: the settings saved under `projectKey`, the variables the frame is told
 * to measure, and what the toolbar's menu and the overlay are drawn from.
 * While a component is the subject there is no menu, overlay or shortcut.
 */
export function useColumnGuide(options: {
  readonly projectKey: string | undefined;
  readonly metrics: GuideMetrics | undefined;
  readonly available: boolean;
  readonly frame: GuideFrameLink;
  readonly subject: GuideSubject;
}): { readonly menu: GuideMenuProps | undefined; readonly shown: ShownGuide | undefined } {
  const { settings, update, persistence } = useProjectGuideSettings(options.projectKey);
  useGuideShortcut(update, options.subject);
  useGuideVariables(guideVariableNames(settings), options.frame);
  const metrics = options.metrics;
  const guide = metrics === undefined ? undefined : resolveGuide(metrics, settings);
  // Decided in render, not in an effect, so a component is never drawn with the guide for a frame.
  if (options.subject === 'component') {
    return { menu: undefined, shown: undefined };
  }
  const menu = { settings, update, metrics, guide, persistence, available: options.available };
  if (guide === undefined) {
    return { menu, shown: undefined };
  }
  return { menu, shown: settings.visible ? { guide, settings } : undefined };
}

/** The settings for the open project, and the one way to change them. */
export function useGuideSettings(projectKey: string | undefined): readonly [GuideSettings, GuideUpdate] {
  const { settings, update } = useProjectGuideSettings(projectKey);
  useGuideShortcut(update, 'page');
  return [settings, update] as const;
}

// The frame measures the menu's variables once told their names: whenever they
// change, and on every load, since a new page starts from none. The names are
// compared as one key, and the link is read through a ref, so a host whose
// functions change on every render sends nothing extra.
function useGuideVariables(names: readonly string[], frame: GuideFrameLink): void {
  const key = names.join('\n');
  const link = useRef(frame);
  useEffect(() => {
    link.current = frame;
  });
  useEffect(() => {
    const send = (): void => link.current.post({ type: 'avb:guide-variables', names: key === '' ? [] : key.split('\n') });
    send();
    return link.current.subscribeLoad(send);
  }, [key]);
}

// ⇧G shows or hides the guide, outside fields. The canvas replays it as the
// key "G" with no modifier flags (electron/preload/frameDesign.ts), so the
// capital letter is what says Shift.
function useGuideShortcut(update: GuideUpdate, subject: GuideSubject): void {
  useEffect(() => {
    if (subject === 'component') {
      return undefined;
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (event.key !== 'G') {
        return;
      }
      const target = event.target;
      if (target instanceof HTMLElement) {
        if (target.closest('input, textarea, select, [contenteditable="true"]')) {
          return;
        }
      }
      event.preventDefault();
      update((settings) => ({ ...settings, visible: !settings.visible }));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [update, subject]);
}
