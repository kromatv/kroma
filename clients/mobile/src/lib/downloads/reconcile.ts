import {
  type DownloadTask,
  getExistingDownloadTasks,
} from '@kesha-antonov/react-native-background-downloader';
import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { onceReadable } from '#mobile/lib/once-readable';
import type { QueueBoard } from './queue-board';
import { execute, type QueueRig } from './queue-transfer';
import { readIndex, readPaused, readWanted, sweepOrphans } from './store';
import { adoptTransfer, type HeldTask } from './transfer';
import { transferMetaOf } from './transfer-order';

const ADOPTABLE: ReadonlySet<DownloadTask['state']> = new Set(['DOWNLOADING', 'PAUSED', 'DONE']);

// The system pauses a task too, so only the viewer's own pause is kept.
function settlePaused(task: DownloadTask, viewerPaused: ReadonlySet<string>, board: QueueBoard) {
  if (task.state !== 'PAUSED') {
    return;
  }
  if (viewerPaused.has(task.id)) {
    board.park(task.id);
    return;
  }
  void task.resume().catch(() => undefined);
}

function progressOf({ bytesTotal, bytesDownloaded }: DownloadTask): number {
  return bytesTotal > 0 ? Math.min(0.99, bytesDownloaded / bytesTotal) : -1;
}

function adoptable(task: DownloadTask, stored: ReadonlySet<string>): HeldTask | null {
  const meta = transferMetaOf(task);
  return meta && ADOPTABLE.has(task.state) && !stored.has(meta.item.id) ? { task, meta } : null;
}

interface Reconciliation {
  client: KromaClient;
  rig: QueueRig;
  hasEntry: (itemId: string) => boolean;
  start: (item: MediaItem) => void;
}

async function adoptTasks(
  { client, rig }: Reconciliation,
  stored: ReadonlySet<string>,
): Promise<string[]> {
  const viewerPaused = new Set(await readPaused());
  const tasks = await getExistingDownloadTasks().catch(() => []);
  const live: string[] = [];
  for (const task of tasks) {
    const held = adoptable(task, stored);
    if (!held) {
      void task.stop().catch(() => undefined);
      continue;
    }
    live.push(held.meta.fileUri);
    settlePaused(task, viewerPaused, rig.board);
    execute(rig, {
      item: held.meta.item,
      run: (hooks) => adoptTransfer(client, held, hooks),
      startingProgress: progressOf(task),
    });
  }
  return live;
}

/** Puts the queue back together after a launch: adopts the platform's tasks,
 * THEN sweeps the files nobody claims (a live partial one is claimed) if it
 * could read who claims what, then starts again what was wanted and is neither
 * running nor on the phone. */
export async function reconcileTransfers(launch: Reconciliation): Promise<void> {
  const { rig, hasEntry, start } = launch;
  const entries = await onceReadable(readIndex);
  const stored = new Set(entries?.map(({ itemId }) => itemId));
  const live = await adoptTasks(launch, stored);
  if (entries) {
    await sweepOrphans(entries, live);
  }
  for (const item of await readWanted()) {
    const here = rig.board.running.has(item.id) || stored.has(item.id) || hasEntry(item.id);
    if (!here) {
      start(item);
    }
  }
}
