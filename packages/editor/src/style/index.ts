import { assert } from '@flow-builder/core/assert';

export type StylesheetWriteMode = 'live' | 'commit';

export interface StylesheetWrite {
  readonly filePath: string;
  readonly css: string;
  /** The snapshot that the host compares against the source it owns. */
  readonly base: string;
}

/** Send changed CSS with its original snapshot so the host can refuse a stale edit. */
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
  /** Settles after the last scheduled task, even when the task is refused. */
  tail: Promise<void>;
  waiting: WaitingWrite<Document, Outcome> | undefined;
};

const ACTIVE_FILES_MAX = 1_000;

/** Start each file write after its predecessor acknowledges the new base. A pending live write for the same
 * document folds in later edits until it starts. A commit upgrades that pending write to a history step. */
export function createStylesheetWriteQueue<Document extends object, Outcome>(
  flush: (document: Document, filePath: string, mode: StylesheetWriteMode) => Promise<Outcome>,
) {
  const lanes = new Map<string, WriteLane<Document, Outcome>>();

  function laneFor(filePath: string): WriteLane<Document, Outcome> {
    const existing = lanes.get(filePath);
    if (existing !== undefined) {
      return existing;
    }
    assert(lanes.size < ACTIVE_FILES_MAX, 'Stylesheet writes have at most one active lane per file');
    const lane: WriteLane<Document, Outcome> = { tail: Promise.resolve(), waiting: undefined };
    lanes.set(filePath, lane);
    return lane;
  }

  function schedule<Result>(filePath: string, task: () => Promise<Result>): Promise<Result> {
    const lane = laneFor(filePath);
    const result = lane.tail.then(task);
    const tail = result.then(
      () => undefined,
      () => undefined,
    );
    lane.tail = tail;
    void tail.then(() => {
      if (lane.tail === tail) {
        assert(lane.waiting === undefined, 'An idle stylesheet write lane has no pending write');
        lanes.delete(filePath);
      }
    });
    return result;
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

      const result = schedule(filePath, () => {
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
      return schedule(filePath, task);
    },
  };
}
