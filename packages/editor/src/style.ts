import { assert } from '@flow-builder/core/assert';

export type StylesheetWriteMode = 'live' | 'commit';

export interface StylesheetWrite {
  readonly filePath: string;
  readonly css: string;
  /** The snapshot that the host compares against the source it owns. */
  readonly base: string;
}

export async function writeStylesheet(write: StylesheetWrite, send: (write: StylesheetWrite) => Promise<unknown>): Promise<void> {
  if (write.base !== write.css) {
    await send(write);
  }
}

type WaitingWrite<Document, Outcome> = {
  readonly document: Document;
  readonly result: Promise<Outcome>;
  mode: StylesheetWriteMode;
};

type WriteLane<Document, Outcome> = {
  readonly schedule: <Result>(task: () => Promise<Result>) => Promise<Result>;
  waiting: WaitingWrite<Document, Outcome> | undefined;
};

/** Start each file write after its predecessor acknowledges the new base. Later edits to the same document
 * share a pending write until it starts. A commit makes the pending write a history step. */
export function createStylesheetWriteQueue<Document extends object, Outcome>(
  flush: (document: Document, filePath: string, mode: StylesheetWriteMode) => Promise<Outcome>,
) {
  const lanes = new Map<string, WriteLane<Document, Outcome>>();

  function laneFor(filePath: string): WriteLane<Document, Outcome> {
    const existing = lanes.get(filePath);
    if (existing !== undefined) {
      return existing;
    }
    // The tail settles after the last scheduled task, even when the task is refused.
    let tail = Promise.resolve();
    const lane: WriteLane<Document, Outcome> = {
      waiting: undefined,
      schedule<Result>(task: () => Promise<Result>): Promise<Result> {
        const result = tail.then(task);
        const settled = result.then(
          () => undefined,
          () => undefined,
        );
        tail = settled;
        void settled.then(() => {
          if (tail === settled) {
            assert(lane.waiting === undefined, 'An idle stylesheet write lane has no pending write');
            lanes.delete(filePath);
          }
        });
        return result;
      },
    };
    lanes.set(filePath, lane);
    return lane;
  }

  return {
    write(document: Document, filePath: string, mode: StylesheetWriteMode): Promise<Outcome> {
      const lane = laneFor(filePath);
      const prior = lane.waiting;
      if (prior?.document === document) {
        if (mode === 'commit') {
          prior.mode = mode;
        }
        return prior.result;
      }

      const result = lane.schedule(() => {
        if (lane.waiting === waiting) {
          lane.waiting = undefined;
        }
        return flush(document, filePath, waiting.mode);
      });
      // The scheduled task starts in a microtask, after its entry is assigned.
      const waiting: WaitingWrite<Document, Outcome> = { document, mode, result };
      lane.waiting = waiting;
      return result;
    },
    afterPending<Result>(filePath: string, task: () => Promise<Result>): Promise<Result> {
      const lane = laneFor(filePath);
      // A later edit must start after this task even if it targets the same document.
      lane.waiting = undefined;
      return lane.schedule(task);
    },
  };
}
