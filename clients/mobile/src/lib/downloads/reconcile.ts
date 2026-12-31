import {
  type DownloadTask,
  getExistingDownloadTasks,
} from '@kesha-antonov/react-native-background-downloader';
import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { onceReadable } from '#mobile/lib/once-readable';
import { filesInLanes, isCut } from './lanes/lane-files';
import { lanesLeft } from './lanes/lanes-left';
import type { QueueBoard } from './queue-board';
import type { DrivenTask } from './drive-task';
import { execute, type QueueRig } from './queue-transfer';
import { readIndex, readPaused, readWanted, sweepOrphans } from './store';
import { adoptTransfer, type HeldTask } from './transfer';
import { transferMetaOf } from './transfer-order';

const ADOPTABLE: ReadonlySet<DownloadTask['state']> = new Set(['DOWNLOADING', 'PAUSED', 'DONE']);

// The system pauses a task too, so only the viewer's own pause is kept.
function settlePaused(task: DrivenTask, viewerPaused: ReadonlySet<string>, board: QueueBoard) {
  if (task.state !== 'PAUSED') {
    return;
  }
  if (viewerPaused.has(task.id)) {
    board.park(task.id);
    return;
  }
  void task.resume().catch(() => undefined);
}

type Counted = DrivenTask & Pick<DownloadTask, 'bytesTotal' | 'bytesDownloaded'>;
type Held = HeldTask & { task: Counted };

function progressOf({ bytesTotal, bytesDownloaded }: Counted): number {
  return bytesTotal > 0 ? Math.min(0.99, bytesDownloaded / bytesTotal) : -1;
}

function adoptable(task: DownloadTask, stored: ReadonlySet<string>): Held | null {
  const meta = transferMetaOf(task);
  return meta && ADOPTABLE.has(task.state) && !stored.has(meta.item.id) ? { task, meta } : null;
}

async function heldTransfers(stored: ReadonlySet<string>): Promise<Held[]> {
  const tasks = await getExistingDownloadTasks().catch(() => []);
  const inLanes = (await lanesLeft(tasks)).filter(({ meta }) => !stored.has(meta.item.id));
  const lanes = new Set(inLanes.flatMap(({ ids }) => ids));
  const held: Held[] = [...inLanes];
  for (const task of tasks.filter(({ id }) => !lanes.has(id))) {
    const found = adoptable(task, stored);
    if (found) {
      held.push(found);
    } else {
      void task.stop().catch(() => undefined);
    }
  }
  return held;
}

const filesOf = ({ meta }: HeldTask) => (isCut(meta) ? filesInLanes(meta) : [meta.fileUri]);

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
  const transfers = await heldTransfers(stored);
  for (const held of transfers) {
    settlePaused(held.task, viewerPaused, rig.board);
    execute(rig, {
      item: held.meta.item,
      run: (hooks) => adoptTransfer(client, held, hooks),
      startingProgress: progressOf(held.task),
    });
  }
  return transfers.flatMap(filesOf);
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
