import type { MediaItem } from '@kromatv/client/media';
import { messageOf } from '#mobile/lib/message-of';
import type { QueueBoard } from './queue-board';
import type { DownloadEntry } from './store';
import { CANCELLED, type TransferHooks, TransferInterrupted } from './transfer-hooks';
import type { WakeKeeper } from './wake-keeper';

// A season in the queue must not start a remux per episode on the server.
const MAX_CONCURRENT = 1;
const UNKNOWN_PROGRESS = -1;

/** What a transfer of the queue works on. */
export interface QueueRig {
  board: QueueBoard;
  wake: WakeKeeper;
  upsertEntry: (itemId: string, entry: DownloadEntry) => void;
  preparing: (itemId: string) => void;
  prepared: (itemId: string) => void;
  askAhead: (queue: string[], items: Map<string, MediaItem>) => Promise<void> | null;
  arrived: (item: MediaItem) => void;
  failed: (item: MediaItem) => void;
  retry: (attempt: number) => void;
  next: () => void;
}

/** One title and how its file reaches the phone. */
export interface QueuedTransfer {
  item: MediaItem;
  run: (hooks: TransferHooks) => Promise<DownloadEntry>;
  startingProgress: number;
}

type Outcome = 'done' | 'cancelled' | 'interrupted' | 'failed';

function outcomeOf(error: unknown): Outcome {
  if (error instanceof Error && error.message === CANCELLED) {
    return 'cancelled';
  }
  return error instanceof TransferInterrupted ? 'interrupted' : 'failed';
}

function hooksFor({ board, wake, ...rig }: QueueRig, id: string): TransferHooks {
  return {
    onTask: (handle) => board.accept(id, handle),
    onBytes: (carried) => board.carry(id, carried),
    onProgress: (progress) => {
      if (progress > 0) {
        board.attempts.delete(id);
      }
      rig.prepared(id);
      board.track(id, progress);
      const asking = rig.askAhead(board.queue, board.items);
      if (asking) {
        void asking.then(wake.release);
      } else {
        wake.release();
      }
    },
    onEnded: (taskId) => wake.hold(taskId),
    onPreparing: (progress) => {
      rig.preparing(id);
      board.track(id, progress ?? UNKNOWN_PROGRESS);
    },
  };
}

function trace(message: string): void {
  // oxlint-disable-next-line no-console -- the device log is the only place that says why a transfer nobody watched stopped.
  console.log(`[downloads] ${message}`);
}

function report({ board, failed }: QueueRig, item: MediaItem, error: unknown): Outcome {
  const outcome = outcomeOf(error);
  const reason = messageOf(error);
  if (outcome === 'interrupted') {
    board.attempts.set(item.id, board.interruptions(item.id) + 1);
    trace(`interrupted ${item.id}: ${reason}`);
  } else if (outcome === 'failed') {
    trace(`FAILED ${item.id}: ${reason}`);
    failed(item);
  }
  return outcome;
}

function settlePace({ pace }: QueueBoard, id: string, outcome: Outcome): void {
  if (outcome === 'interrupted') {
    pace.lose();
  } else if (outcome !== 'done') {
    pace.drop(id);
  }
}

function giveSlotBack({ board, ...rig }: QueueRig, id: string, outcome: Outcome): void {
  const interrupted = outcome === 'interrupted';
  board.release(id);
  settlePace(board, id, outcome);
  const askedAgain = outcome === 'cancelled' && board.holds(id);
  rig.prepared(id);
  if (interrupted) {
    board.lineUp([id, ...board.queue.filter((queued) => queued !== id)]);
  } else if (!askedAgain) {
    board.forget(id);
  }
  board.keepWanted();
  board.untrack(id);
  if (interrupted) {
    rig.retry(board.interruptions(id));
  } else {
    rig.next();
  }
}

async function follow(rig: QueueRig, { item, run }: QueuedTransfer): Promise<void> {
  let outcome: Outcome = 'done';
  try {
    rig.upsertEntry(item.id, await run(hooksFor(rig, item.id)));
  } catch (error) {
    outcome = report(rig, item, error);
  } finally {
    giveSlotBack(rig, item.id, outcome);
  }
  if (outcome === 'done') {
    rig.arrived(item);
  }
}

/** Runs one title's transfer in the queue's slot, unless it runs already. */
export function execute(rig: QueueRig, transfer: QueuedTransfer): void {
  const { board } = rig;
  const { item, startingProgress } = transfer;
  if (board.running.has(item.id)) {
    return;
  }
  board.running.add(item.id);
  board.remember(item);
  board.keepWanted();
  board.track(item.id, startingProgress);
  void follow(rig, transfer);
}

/** Runs the waiting titles there is room for, each by the transfer `plan` gives
 * it. */
export function fillSlots(rig: QueueRig, plan: (item: MediaItem) => QueuedTransfer): void {
  const { board } = rig;
  while (board.running.size < MAX_CONCURRENT && board.queue.length > 0) {
    const item = board.takeNext();
    if (item) {
      execute(rig, plan(item));
    }
  }
}
