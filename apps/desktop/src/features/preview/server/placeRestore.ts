// Putting the person back where they were after the preview restarts: the same page, scrolled to the same place.
//
// The page is the editor's own (its route and its selection are app state a reload does not touch), so what is
// restored here is the scroll. Each canvas frame reports its page's scroll to the app (PAGE_SCROLL_MESSAGE, the canvas
// scrollbar's channel, shared/properties/canvasScrollbar.ts); the last report per frame is remembered, and after the
// restart each reloaded frame is asked to scroll back (PAGE_SCROLL_TO_MESSAGE) until it is there.
//
// Bounded: at most `attemptsMax` asks over `timeMsMax`, since a page that grows as its images load may need a few.
// It stops the moment the person acts: a press, a key or a wheel in the app, or the page moving away from where it was
// asked to go (a scroll of the person's own inside the frame).
//
// The interface is two calls, `capturePreviewPlace` before a restart and `restorePreviewPlace` after it, so another
// way back to a place (the canvas closing, say) can share the same core, `createPlaceRestore`.
import { assert } from '../../../../shared/core/assert';
import { pageScrollToMessage, parsePageScrollMessage } from '../../../../shared/properties/canvasScrollbar';

export const PLACE_RESTORE_LIMITS = {
  /** How long to wait for a restarted server to serve its first page on a cold Astro build. */
  frameReadyMsMax: 60_000,
  /** Scroll requests per frame before giving up. */
  attemptsMax: 20,
  /** How long a frame is helped back before giving up. */
  timeMsMax: 6_000,
  /** CSS pixels off and still back. */
  tolerancePx: 2,
  /** Canvas frames remembered: the all-breakpoints canvas draws a handful. */
  framesMax: 16,
} as const satisfies Record<string, number>;

/** Where each canvas frame was scrolled, in the order the canvas draws them. */
export interface PreviewPlace {
  readonly frames: readonly { readonly previous: HTMLIFrameElement; readonly topPx: number }[];
}

export type PlaceRestoreEnd = 'restored' | 'interrupted' | 'gave-up';

export interface PlaceRestoreTimers {
  readonly setTimeout: (callback: () => void, delayMs: number) => ReturnType<typeof setTimeout> | number;
  readonly clearTimeout: (timer: ReturnType<typeof setTimeout> | number | undefined) => void;
}

export interface PlaceRestore {
  /** The frame reported where its page is scrolled. */
  readonly heard: (topPx: number) => void;
  /** The person acted: stop at once. */
  readonly interacted: () => void;
  readonly ended: () => PlaceRestoreEnd | undefined;
}

/** One frame brought back to `targetTopPx`: asks after each report until it is there, the person acts or the bound is spent. */
export function createPlaceRestore(input: {
  readonly targetTopPx: number;
  readonly post: (topPx: number) => void;
  readonly onEnd: (end: PlaceRestoreEnd) => void;
  readonly timers?: PlaceRestoreTimers;
}): PlaceRestore {
  assert(Number.isFinite(input.targetTopPx), 'createPlaceRestore: the place is a number');
  assert(input.targetTopPx >= 0, 'createPlaceRestore: the place is not above the page');
  const timers = input.timers ?? {
    setTimeout: (callback, delayMs) => globalThis.setTimeout(callback, delayMs),
    clearTimeout: (timer) => globalThis.clearTimeout(timer),
  };
  let end: PlaceRestoreEnd | undefined;
  let attempts = 0;
  let lastDistancePx: number | undefined;
  const finish = (outcome: PlaceRestoreEnd): void => {
    if (end !== undefined) {
      return;
    }
    end = outcome;
    timers.clearTimeout(timer);
    input.onEnd(outcome);
  };
  const timer = timers.setTimeout(() => finish('gave-up'), PLACE_RESTORE_LIMITS.timeMsMax);
  return {
    heard: (topPx) => {
      if (end !== undefined) {
        return;
      }
      const distancePx = Math.abs(topPx - input.targetTopPx);
      if (distancePx <= PLACE_RESTORE_LIMITS.tolerancePx) {
        finish('restored');
        return;
      }
      // After a request, the page only ever comes closer (or stays, while it is too short): further is the person.
      if (lastDistancePx !== undefined && attempts > 0) {
        if (distancePx > lastDistancePx + PLACE_RESTORE_LIMITS.tolerancePx) {
          finish('interrupted');
          return;
        }
      }
      lastDistancePx = distancePx;
      if (attempts < PLACE_RESTORE_LIMITS.attemptsMax) {
        attempts += 1;
        input.post(input.targetTopPx);
      } else {
        finish('gave-up');
      }
    },
    interacted: () => finish('interrupted'),
    ended: () => end,
  };
}

// The last scroll each frame reported. Weakly held: a frame that goes takes its entry with it.
const reported = new WeakMap<HTMLIFrameElement, number>();
let listening = false;

/** Starts remembering canvas frames' scroll reports. Idempotent; the app calls it once. */
export function rememberPreviewScroll(): void {
  if (listening) {
    return;
  }
  listening = true;
  window.addEventListener('message', (event: MessageEvent<unknown>) => {
    const message = parsePageScrollMessage(event.data);
    if (message === undefined) {
      return;
    }
    const frame = canvasFrames().find((each) => each.contentWindow !== null && each.contentWindow === event.source);
    if (frame !== undefined) {
      reported.set(frame, message.topPx);
    }
  });
}

/** The canvas frames on show, in drawing order; a page being replaced (aria-hidden) is not one. */
export function canvasFrames(): readonly HTMLIFrameElement[] {
  const frames = [...document.querySelectorAll<HTMLIFrameElement>('.preview-frame-wrap iframe:not([aria-hidden="true"])')];
  return frames.slice(0, PLACE_RESTORE_LIMITS.framesMax);
}

export function capturePreviewPlace(frames: readonly HTMLIFrameElement[] = canvasFrames()): PreviewPlace {
  assert(frames.length <= PLACE_RESTORE_LIMITS.framesMax, 'capturePreviewPlace: the frames are bounded');
  return {
    frames: frames.map((previous) => ({ previous, topPx: reported.get(previous) ?? 0 })),
  };
}

/**
 * Brings each reloaded frame back to its place. Returns a function that stops it all; it also stops by itself when
 * every frame is back, the person acts, or the bound is spent.
 */
export function restorePreviewPlace(place: PreviewPlace, frames: () => readonly HTMLIFrameElement[] = canvasFrames): () => void {
  const pending = new Map([...place.frames.entries()].filter(([, saved]) => saved.topPx > PLACE_RESTORE_LIMITS.tolerancePx));
  if (pending.size === 0) {
    return () => undefined;
  }
  const restores = new Map<number, PlaceRestore>();
  const stop = (): void => {
    globalThis.clearTimeout(readinessTimer);
    pending.clear();
    window.removeEventListener('message', heard);
    for (const name of INTERACTIONS) {
      window.removeEventListener(name, stop, true);
    }
    for (const restore of restores.values()) {
      restore.interacted();
    }
    restores.clear();
  };
  const restoreFrame = (frame: HTMLIFrameElement, index: number, topPx: number): void => {
    const saved = pending.get(index);
    // The retained page can still report its old scroll between the server's done notice and the frame swap.
    if (saved === undefined || saved.previous === frame) {
      return;
    }
    let restore = restores.get(index);
    if (restore === undefined) {
      restore = createPlaceRestore({
        targetTopPx: saved.topPx,
        post: (top) => frame.contentWindow?.postMessage(pageScrollToMessage(top), originOf(frame)),
        onEnd: () => {
          if (pending.delete(index) && pending.size === 0) {
            stop();
          }
        },
      });
      restores.set(index, restore);
    }
    restore.heard(topPx);
  };
  const heard = (event: MessageEvent<unknown>): void => {
    const message = parsePageScrollMessage(event.data);
    if (message === undefined) {
      return;
    }
    const shown = frames();
    const index = shown.findIndex((frame) => frame.contentWindow !== null && frame.contentWindow === event.source);
    const frame = shown[index];
    if (frame !== undefined) {
      restoreFrame(frame, index, message.topPx);
    }
  };
  const readinessTimer = globalThis.setTimeout(() => {
    for (const index of pending.keys()) {
      if (!restores.has(index)) {
        pending.delete(index);
      }
    }
    if (pending.size === 0) {
      stop();
    }
  }, PLACE_RESTORE_LIMITS.frameReadyMsMax);
  window.addEventListener('message', heard);
  for (const name of INTERACTIONS) {
    window.addEventListener(name, stop, true);
  }
  // The new document may have reported already. A slow document gets the same restore budget once it reports.
  frames().forEach((frame, index) => {
    const topPx = reported.get(frame);
    if (topPx !== undefined) {
      restoreFrame(frame, index, topPx);
    }
  });
  return stop;
}

const INTERACTIONS = ['pointerdown', 'keydown', 'wheel'] as const;

// The page's origin, so a message reaches that page only (CanvasScrollbar.tsx does the same).
function originOf(frame: HTMLIFrameElement): string {
  try {
    const origin = new URL(frame.src, window.location.href).origin;
    return origin === 'null' ? '*' : origin;
  } catch {
    return '*';
  }
}
